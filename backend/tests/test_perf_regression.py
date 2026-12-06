"""Non-regression tests for the performance work (caches, memoisation, N+1 fix).

Runs against a copy of data/market_finance_tracker.db, never the served base.
    cd backend && ../venv/bin/python -m unittest discover -s tests -v
"""
from __future__ import annotations

import os
import shutil
import sqlite3
import sys
import tempfile
import unittest
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parents[1]
SRC_DB = Path(os.environ.get("APPLY_TRACKER_TEST_SOURCE_DB", BACKEND_DIR / "data" / "market_finance_tracker.db"))

_TMP = Path(tempfile.mkdtemp(prefix="apply_test_"))
_DB = _TMP / "test.db"
if SRC_DB.exists():
    with sqlite3.connect(str(SRC_DB)) as s, sqlite3.connect(str(_DB)) as d:
        s.backup(d)
os.environ["APPLY_TRACKER_DB_PATH"] = str(_DB)
os.environ.pop("APPLY_TRACKER_NO_RESPONSE_CACHE", None)
sys.path.insert(0, str(BACKEND_DIR))

from fastapi.testclient import TestClient  # noqa: E402
from sqlalchemy import event  # noqa: E402

from app import response_cache  # noqa: E402
from app.database import engine  # noqa: E402
from app.deep_page_validator import detect_hard_constraints  # noqa: E402
from app.main import app  # noqa: E402


class _SqlCounter:
    def __init__(self) -> None:
        self.selects = 0
        self.writes = 0

    def __enter__(self):
        event.listen(engine, "before_cursor_execute", self._on)
        return self

    def __exit__(self, *exc):
        event.remove(engine, "before_cursor_execute", self._on)

    def _on(self, conn, cursor, statement, *args):  # noqa: ANN001
        head = statement.lstrip()[:6].upper()
        if head == "SELECT":
            self.selects += 1
        elif head in ("INSERT", "UPDATE", "DELETE"):
            self.writes += 1


@unittest.skipUnless(SRC_DB.exists(), "no source database to copy")
class PerfRegressionTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        cls.client = TestClient(app).__enter__()

    @classmethod
    def tearDownClass(cls) -> None:
        cls.client.__exit__(None, None, None)
        shutil.rmtree(_TMP, ignore_errors=True)

    def _uncached(self, route: str):
        os.environ["APPLY_TRACKER_NO_RESPONSE_CACHE"] = "1"
        try:
            return self.client.get(route)
        finally:
            os.environ.pop("APPLY_TRACKER_NO_RESPONSE_CACHE", None)

    def test_cached_offers_bytes_match_uncached(self) -> None:
        for route in ("/api/offers", "/api/offers?limit=500", "/api/offers?query=trading",
                      "/api/offers?programme_type=summer_spring"):
            self.client.get(route)  # warm the cache
            cached = self.client.get(route)
            fresh = self._uncached(route)
            self.assertEqual(cached.status_code, 200)
            self.assertEqual(cached.headers["content-type"], fresh.headers["content-type"])
            self.assertEqual(cached.content, fresh.content, route)

    def test_cached_digest_matches_uncached(self) -> None:
        self.client.get("/api/digest")
        cached = self.client.get("/api/digest").json()
        fresh = self._uncached("/api/digest").json()
        cached.pop("generated_at")
        fresh.pop("generated_at")
        self.assertEqual(cached, fresh)

    def test_digest_get_does_not_rewrite_scores_nor_reload_rows(self) -> None:
        self._uncached("/api/digest")  # first pass may persist new scores
        with _SqlCounter() as c:
            self._uncached("/api/digest")
        self.assertEqual(c.writes, 0, "steady-state digest GET must not write")
        # Was ~370 (one SELECT per offer after the commit expired every row).
        self.assertLess(c.selects, 20)

    def test_write_invalidates_offers_and_digest(self) -> None:
        offers = self.client.get("/api/offers").json()
        self.assertTrue(offers)
        target = offers[0]
        self.client.get("/api/digest")
        gen = response_cache.generation()

        r = self.client.post(f"/api/offers/{target['id']}/toggle-favorite")
        self.assertEqual(r.status_code, 200)
        self.assertGreater(response_cache.generation(), gen)
        after = {o["id"]: o for o in self.client.get("/api/offers").json()}
        self.assertEqual(after[target["id"]]["is_favorite"], not target["is_favorite"])
        self.client.post(f"/api/offers/{target['id']}/toggle-favorite")  # restore

        r = self.client.post(f"/api/offers/{target['id']}/dismiss")
        self.assertEqual(r.status_code, 200)
        ids = {o["id"] for o in self.client.get("/api/offers").json()}
        self.assertNotIn(target["id"], ids)
        digest = self.client.get("/api/digest").json()
        digest_ids = {i["offer"]["id"] for k in ("latest_offers", "top_qwen_picks", "serendipity_gems") for i in digest[k]}
        self.assertNotIn(target["id"], digest_ids)
        self.client.post(f"/api/offers/{target['id']}/restore")
        self.assertIn(target["id"], {o["id"] for o in self.client.get("/api/offers").json()})

    def test_reads_do_not_bump_generation(self) -> None:
        self.client.get("/api/digest")  # may persist scores once
        gen = response_cache.generation()
        for route in ("/api/offers", "/api/applications", "/api/analytics", "/api/digest", "/api/suggestions"):
            self.client.get(route)
        self.assertEqual(response_cache.generation(), gen)


class MemoisationTests(unittest.TestCase):
    def test_hard_constraints_returns_fresh_list(self) -> None:
        a = detect_hard_constraints("Senior trader", "10 years experience PhD required")
        a.append("mutated")
        b = detect_hard_constraints("Senior trader", "10 years experience PhD required")
        self.assertNotIn("mutated", b)
        self.assertIn("PhD requis", b)


if __name__ == "__main__":
    unittest.main()
