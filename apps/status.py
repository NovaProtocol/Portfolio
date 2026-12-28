"""Live online status for the projects that have a public URL.

One snapshot probes every active project that has a ``url`` concurrently, with a
short timeout, and caches the result for a short TTL so a page load does not fan
out a new set of requests on every visitor. Any HTTP response (including 4xx and
5xx) means the site answered, so it is online; a network error or timeout means
offline.
"""

from __future__ import annotations

import asyncio
import time
from datetime import UTC, datetime
from typing import Any

import httpx

from apps.data import PROJECT_PRIORITY, PROJECTS

PROBE_TIMEOUT_SECONDS = 4.0
STATUS_CACHE_TTL_SECONDS = 25.0

_cache: list[dict[str, Any]] | None = None
_cache_expires_at = 0.0
_lock: asyncio.Lock | None = None
_lock_loop: asyncio.AbstractEventLoop | None = None


def _clock() -> float:
    return time.monotonic()


def _utc_timestamp() -> str:
    return datetime.now(UTC).isoformat()


def clear_status_cache() -> None:
    """Drop the cached snapshot (used between tests and after a config change)."""
    global _cache, _cache_expires_at
    _cache = None
    _cache_expires_at = 0.0


def status_targets() -> list[tuple[str, str]]:
    """(slug, url) for every active project with a URL, priority order first."""
    active = [(slug, project) for slug, project in PROJECTS.items() if project.get("active")]
    active.sort(key=lambda sp: PROJECT_PRIORITY.get(sp[0], 0), reverse=True)
    return [(slug, project["url"]) for slug, project in active if project.get("url")]


async def probe_status(
    slug: str, url: str, timeout: float = PROBE_TIMEOUT_SECONDS
) -> dict[str, Any]:
    """Probe one project URL. Any HTTP response is online; errors are offline."""
    started = time.perf_counter()
    online = False
    status_code: int | None = None
    try:
        async with httpx.AsyncClient(timeout=timeout, follow_redirects=False) as client:
            response = await client.get(url)
        online = True
        status_code = response.status_code
    except Exception:
        # Timeouts, DNS/TLS/connect errors and malformed URLs all mean the site
        # did not answer. One failure must not fail the rest of the snapshot.
        online = False
    latency_ms = round((time.perf_counter() - started) * 1000)
    return {
        "slug": slug,
        "online": online,
        "status_code": status_code,
        "latency_ms": latency_ms,
    }


async def _refresh() -> list[dict[str, Any]]:
    targets = status_targets()
    results = await asyncio.gather(*(probe_status(slug, url) for slug, url in targets))
    checked_at = _utc_timestamp()
    return [
        {
            "slug": result["slug"],
            "online": bool(result["online"]),
            "status_code": result.get("status_code"),
            "latency_ms": int(result.get("latency_ms", 0)),
            "checked_at": result.get("checked_at", checked_at),
        }
        for result in results
    ]


def _get_lock() -> asyncio.Lock:
    """One lock per running event loop, so fresh test loops do not reuse one."""
    global _lock, _lock_loop
    loop = asyncio.get_running_loop()
    if _lock is None or _lock_loop is not loop:
        _lock = asyncio.Lock()
        _lock_loop = loop
    return _lock


async def get_project_statuses() -> list[dict[str, Any]]:
    """Return the cached snapshot, refreshing it concurrently once it expires."""
    global _cache, _cache_expires_at
    if _cache is not None and _clock() < _cache_expires_at:
        return [dict(entry) for entry in _cache]
    async with _get_lock():
        if _cache is not None and _clock() < _cache_expires_at:
            return [dict(entry) for entry in _cache]
        snapshot = await _refresh()
        _cache = snapshot
        _cache_expires_at = _clock() + STATUS_CACHE_TTL_SECONDS
        return [dict(entry) for entry in snapshot]
