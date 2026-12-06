"""Small in-process cache for read-heavy routes, invalidated by any write.

Every SQL write that goes through the app's engine (ORM flush, bulk
``query.update``, raw ``text()``) bumps a global generation counter, at
execution and again at commit. A cached entry is only served while the
generation it was computed under is still current, so a write made by this
process is visible on the very next read. A TTL bounds staleness for what the
counter cannot see: clock-based fields (freshness in days) and writes made by
another process on the same SQLite file.
"""
from __future__ import annotations

import os
import threading
import time
from typing import Any, Callable, Hashable

from sqlalchemy import event
from sqlalchemy.engine import Engine

_WRITE_PREFIXES = ("INSERT", "UPDATE", "DELETE", "REPLACE", "ALTER", "CREATE", "DROP")

_lock = threading.Lock()
_generation = 0


def generation() -> int:
    return _generation


def bump() -> None:
    global _generation
    with _lock:
        _generation += 1


def install_write_listeners(engine: Engine) -> None:
    @event.listens_for(engine, "before_cursor_execute")
    def _on_execute(conn, cursor, statement, parameters, context, executemany):  # noqa: ANN001
        if statement.lstrip()[:7].upper().startswith(_WRITE_PREFIXES):
            conn.info["apply_cache_wrote"] = True
            bump()

    def _on_end(conn) -> None:  # noqa: ANN001
        # A reader may have started between the write and its commit and
        # cached pre-commit data under the new generation: bump again.
        if conn.info.pop("apply_cache_wrote", False):
            bump()

    event.listen(engine, "commit", _on_end)
    event.listen(engine, "rollback", _on_end)


class ResponseCache:
    def __init__(self, ttl_seconds: float, max_entries: int = 64) -> None:
        self.ttl = ttl_seconds
        self.max_entries = max_entries
        self._data: dict[Hashable, tuple[int, float, Any]] = {}
        self._lock = threading.Lock()

    def get_or_compute(self, key: Hashable, compute: Callable[[], Any]) -> Any:
        if os.environ.get("APPLY_TRACKER_NO_RESPONSE_CACHE"):  # benchmarks of the compute path
            return compute()
        now = time.monotonic()
        gen = _generation
        with self._lock:
            hit = self._data.get(key)
        if hit is not None and hit[0] == gen and now - hit[1] < self.ttl:
            return hit[2]
        value = compute()
        with self._lock:
            if len(self._data) >= self.max_entries:
                self._data.clear()
            # Stored under the generation read *before* computing: if the
            # computation (or anyone else) wrote meanwhile, the entry is stale.
            self._data[key] = (gen, now, value)
        return value

    def clear(self) -> None:
        with self._lock:
            self._data.clear()
