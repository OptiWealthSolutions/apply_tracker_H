"""Reproducible in-process API benchmark for Apply Tracker.

Runs the FastAPI app against a *copy* of the SQLite base (never the served one),
times the hot routes and can dump their JSON for non-regression checks.

Usage (from backend/):
    ../venv/bin/python -m bench.bench_api                       # timings
    ../venv/bin/python -m bench.bench_api --snapshot out.json   # + JSON dump
    ../venv/bin/python -m bench.bench_api --profile /api/digest # cProfile one route

Source base: data/market_finance_tracker.db (or --db PATH).
"""
from __future__ import annotations

import argparse
import cProfile
import hashlib
import json
import os
import pstats
import shutil
import sqlite3
import statistics
import sys
import tempfile
import time
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parents[1]

ROUTES = [
    "/api/digest",
    "/api/offers?limit=500",
    "/api/offers",
    "/api/offers?query=trading",
    "/api/offers?programme_type=summer_spring",
    "/api/suggestions",
    "/api/analytics",
    "/api/applications",
    "/api/profile",
    "/api/health",
]

# Fields that legitimately change between two calls (clock-based).
VOLATILE_KEYS = {"generated_at", "timestamp"}
VOLATILE_ROUTES = {"/api/digest", "/api/health"}


def _strip_volatile(obj):
    if isinstance(obj, dict):
        return {k: _strip_volatile(v) for k, v in obj.items() if k not in VOLATILE_KEYS}
    if isinstance(obj, list):
        return [_strip_volatile(v) for v in obj]
    return obj


def copy_db(src: Path) -> Path:
    tmpdir = Path(tempfile.mkdtemp(prefix="apply_bench_"))
    dst = tmpdir / "bench.db"
    # sqlite backup API: consistent copy even if the source is being written.
    with sqlite3.connect(str(src)) as s, sqlite3.connect(str(dst)) as d:
        s.backup(d)
    return dst


def make_client(db_path: Path):
    os.environ["APPLY_TRACKER_DB_PATH"] = str(db_path)
    sys.path.insert(0, str(BACKEND_DIR))
    from fastapi.testclient import TestClient
    from app.main import app

    return TestClient(app)


def time_route(client, route: str, n: int) -> dict:
    t0 = time.perf_counter()
    r = client.get(route)
    cold = (time.perf_counter() - t0) * 1000
    if r.status_code == 404:
        return {"route": route, "status": 404}
    samples = []
    for _ in range(n):
        t0 = time.perf_counter()
        r = client.get(route)
        samples.append((time.perf_counter() - t0) * 1000)
    samples.sort()
    return {
        "route": route,
        "status": r.status_code,
        "bytes": len(r.content),
        "first_ms": round(cold, 1),
        "median_ms": round(statistics.median(samples), 2),
        "p95_ms": round(samples[max(0, int(len(samples) * 0.95) - 1)], 2),
    }


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--db", default=str(BACKEND_DIR / "data" / "market_finance_tracker.db"))
    ap.add_argument("-n", type=int, default=15)
    ap.add_argument("--snapshot", help="write JSON of every route to this file")
    ap.add_argument("--profile", help="cProfile this route (20 calls)")
    ap.add_argument("--json", help="write timings to this file")
    ap.add_argument("--no-cache", action="store_true", help="bypass the response cache (compute path)")
    args = ap.parse_args()

    if args.no_cache:
        os.environ["APPLY_TRACKER_NO_RESPONSE_CACHE"] = "1"
    db_copy = copy_db(Path(args.db))
    try:
        with make_client(db_copy) as client:
            if args.profile:
                client.get(args.profile)
                pr = cProfile.Profile()
                pr.enable()
                for _ in range(20):
                    client.get(args.profile)
                pr.disable()
                pstats.Stats(pr).sort_stats("cumulative").print_stats(35)
                return

            if args.snapshot:
                # Two passes: the first may persist scores; compare the steady state.
                for route in ROUTES:
                    client.get(route)
                snap = {}
                for route in ROUTES:
                    r = client.get(route)
                    snap[route] = {
                        "status": r.status_code,
                        "content_type": r.headers.get("content-type"),
                        "body": _strip_volatile(r.json()),
                        # Raw bytes too: key order / float formatting must not change either.
                        "sha256": hashlib.sha256(r.content).hexdigest() if route not in VOLATILE_ROUTES else None,
                    }
                Path(args.snapshot).write_text(json.dumps(snap, ensure_ascii=False, indent=1, sort_keys=True))
                print(f"snapshot -> {args.snapshot}")

            results = [time_route(client, r, args.n) for r in ROUTES]
            print(f"{'route':45} {'status':>6} {'first':>8} {'median':>8} {'p95':>8} {'bytes':>9}")
            for r in results:
                if r.get("status") == 404:
                    print(f"{r['route']:45} {'404':>6}")
                    continue
                print(
                    f"{r['route']:45} {r['status']:>6} {r['first_ms']:>8} {r['median_ms']:>8} "
                    f"{r['p95_ms']:>8} {r['bytes']:>9}"
                )
            if args.json:
                Path(args.json).write_text(json.dumps(results, indent=1))
    finally:
        shutil.rmtree(db_copy.parent, ignore_errors=True)


if __name__ == "__main__":
    main()
