"""Project online status endpoint and indicator wiring.

The endpoint probes every active project with a URL in parallel, treats any HTTP
response as online and network failure/timeout as offline, and caches the
snapshot briefly. Tests replace the probe with a fake so nothing here touches the
network, and check the templates load the status script with a slug on each
indicator.
"""

from __future__ import annotations

import asyncio
import os
from datetime import datetime

os.environ.setdefault("DEPLOYMENT_TYPE", "debug")

import httpx
import pytest
from fastapi.testclient import TestClient

from apps import create_app
from apps import status as status_module
from apps.data import PROJECT_PRIORITY, PROJECTS


def expected_targets() -> list[tuple[str, str]]:
    active = [(slug, project) for slug, project in PROJECTS.items() if project.get("active")]
    active.sort(key=lambda sp: PROJECT_PRIORITY.get(sp[0], 0), reverse=True)
    return [(slug, project["url"]) for slug, project in active if project.get("url")]


@pytest.fixture(autouse=True)
def _clean_status_cache():
    status_module.clear_status_cache()
    yield
    status_module.clear_status_cache()


@pytest.fixture()
def client():
    with TestClient(create_app()) as test_client:
        yield test_client


def ok_entry(slug: str, latency_ms: int = 100, status_code: int = 200) -> dict:
    return {
        "slug": slug,
        "online": True,
        "status_code": status_code,
        "latency_ms": latency_ms,
    }


def test_status_endpoint_reports_each_active_url_with_online_state_and_latency(
    client, monkeypatch
) -> None:
    targets = expected_targets()
    online_slug, offline_slug = targets[0][0], targets[1][0]
    expected_urls = dict(targets)

    async def fake_probe(slug: str, url: str, timeout: float = 4.0) -> dict:
        assert expected_urls[slug] == url
        if slug == online_slug:
            # Any HTTP response is online, including a 5xx.
            return {"slug": slug, "online": True, "status_code": 503, "latency_ms": 142}
        if slug == offline_slug:
            return {"slug": slug, "online": False, "status_code": None, "latency_ms": 4001}
        return ok_entry(slug, latency_ms=87)

    monkeypatch.setattr(status_module, "probe_status", fake_probe)
    response = client.get("/projects/status")

    assert response.status_code == 200
    assert response.headers["content-type"].startswith("application/json")
    assert response.headers["cache-control"] == "no-store"

    entries = response.json()
    assert isinstance(entries, list)
    assert [entry["slug"] for entry in entries] == [slug for slug, _ in targets]
    assert "factorio-server" not in [entry["slug"] for entry in entries]
    assert all(
        set(entry) == {"slug", "online", "status_code", "latency_ms", "checked_at"}
        for entry in entries
    )

    by_slug = {entry["slug"]: entry for entry in entries}
    online = by_slug[online_slug]
    assert online["online"] is True
    assert online["status_code"] == 503
    assert online["latency_ms"] == 142
    offline = by_slug[offline_slug]
    assert offline["online"] is False
    assert offline["status_code"] is None
    assert offline["latency_ms"] == 4001

    for entry in entries:
        assert isinstance(entry["latency_ms"], int)
        assert entry["latency_ms"] >= 0
        checked = datetime.fromisoformat(entry["checked_at"])
        assert checked.tzinfo is not None


def test_status_targets_only_include_active_projects_with_a_url(monkeypatch) -> None:
    fake_projects = {
        "second": {"active": True, "url": "https://second.example/"},
        "first": {"active": True, "url": "https://first.example/"},
        "inactive": {"active": False, "url": "https://inactive.example/"},
        "no-url": {"active": True},
    }
    monkeypatch.setattr(status_module, "PROJECTS", fake_projects)
    monkeypatch.setattr(status_module, "PROJECT_PRIORITY", {"first": 10, "second": 5})

    assert status_module.status_targets() == [
        ("first", "https://first.example/"),
        ("second", "https://second.example/"),
    ]


def test_status_endpoint_ignores_an_arbitrary_url_parameter(client, monkeypatch) -> None:
    seen_urls: list[str] = []

    async def fake_probe(slug: str, url: str, timeout: float = 4.0) -> dict:
        seen_urls.append(url)
        return ok_entry(slug)

    monkeypatch.setattr(status_module, "probe_status", fake_probe)
    response = client.get("/projects/status", params={"url": "http://127.0.0.1:9/secret"})

    assert response.status_code == 200
    assert "http://127.0.0.1:9/secret" not in seen_urls
    assert seen_urls == [url for _, url in expected_targets()]


def test_status_snapshot_is_cached_within_ttl_and_refreshed_when_expired(
    client, monkeypatch
) -> None:
    clock = {"now": 1000.0}
    monkeypatch.setattr(status_module, "_clock", lambda: clock["now"])
    calls: list[str] = []
    latency = {"value": 100}
    targets = expected_targets()

    async def fake_probe(slug: str, url: str, timeout: float = 4.0) -> dict:
        calls.append(slug)
        latency["value"] += 1
        return ok_entry(slug, latency_ms=latency["value"])

    monkeypatch.setattr(status_module, "probe_status", fake_probe)

    first = client.get("/projects/status").json()
    assert len(calls) == len(targets)

    clock["now"] += status_module.STATUS_CACHE_TTL_SECONDS - 0.1
    second = client.get("/projects/status").json()
    assert len(calls) == len(targets)
    assert second == first

    clock["now"] += 0.2
    third = client.get("/projects/status").json()
    assert len(calls) == len(targets) * 2
    assert [entry["latency_ms"] for entry in third] != [entry["latency_ms"] for entry in first]


def test_status_probes_run_concurrently(client, monkeypatch) -> None:
    targets = expected_targets()
    state = {"active": 0, "max_active": 0}

    async def fake_probe(slug: str, url: str, timeout: float = 4.0) -> dict:
        state["active"] += 1
        state["max_active"] = max(state["max_active"], state["active"])
        await asyncio.sleep(0.03)
        state["active"] -= 1
        return ok_entry(slug)

    monkeypatch.setattr(status_module, "probe_status", fake_probe)
    response = client.get("/projects/status")

    assert response.status_code == 200
    assert state["max_active"] == len(targets)


def test_probe_treats_any_http_response_as_online(monkeypatch) -> None:
    captured: dict = {}

    class FakeResponse:
        status_code = 500

    class FakeClient:
        def __init__(self, **kwargs) -> None:
            captured.update(kwargs)

        async def __aenter__(self):
            return self

        async def __aexit__(self, *exc_info) -> bool:
            return False

        async def get(self, url: str) -> FakeResponse:
            captured["url"] = url
            return FakeResponse()

    monkeypatch.setattr(status_module.httpx, "AsyncClient", FakeClient)
    result = asyncio.run(status_module.probe_status("demo", "https://demo.example/"))

    assert result == {
        "slug": "demo",
        "online": True,
        "status_code": 500,
        "latency_ms": result["latency_ms"],
    }
    assert isinstance(result["latency_ms"], int)
    assert result["latency_ms"] >= 0
    assert captured["url"] == "https://demo.example/"
    assert captured["timeout"] == status_module.PROBE_TIMEOUT_SECONDS
    assert captured["timeout"] == 4.0
    assert captured["follow_redirects"] is False


def test_probe_treats_network_failure_or_timeout_as_offline(monkeypatch) -> None:
    class FailingClient:
        def __init__(self, **kwargs) -> None:
            pass

        async def __aenter__(self):
            return self

        async def __aexit__(self, *exc_info) -> bool:
            return False

        async def get(self, url: str):
            raise httpx.ConnectTimeout("timed out")

    monkeypatch.setattr(status_module.httpx, "AsyncClient", FailingClient)
    result = asyncio.run(status_module.probe_status("demo", "https://demo.example/"))

    assert result["slug"] == "demo"
    assert result["online"] is False
    assert result["status_code"] is None
    assert isinstance(result["latency_ms"], int)
    assert result["latency_ms"] >= 0


def test_projects_page_renders_status_slugs_and_loads_the_script(client) -> None:
    page = client.get("/projects/").text
    targets = expected_targets()

    assert "/static/js/status.js?v=1" in page
    assert page.count('class="status-indicator"') == len(targets)
    for slug, url in targets:
        assert f'data-slug="{slug}"' in page
        assert f'data-url="{url}"' in page
    assert page.count('class="status-dot"') == len(targets)
    assert page.count('class="status-text">...</span>') == len(targets)
    assert 'title="Checking status"' in page
    assert 'aria-label="Checking status"' in page


def test_detail_page_renders_status_slug_and_loads_the_script(client) -> None:
    slug = "portfolio"
    page = client.get(f"/projects/info/{slug}/").text

    assert "/static/js/status.js?v=1" in page
    assert f'data-slug="{slug}"' in page
    assert page.count('class="status-indicator tag"') == 1
    assert 'class="status-dot"' in page
    assert 'class="status-text">...</span>' in page

    no_url_page = client.get("/projects/info/factorio-server/").text
    assert "/static/js/status.js?v=1" in no_url_page
    assert 'class="status-indicator tag"' not in no_url_page


def test_status_script_is_served_and_wires_the_endpoint(client) -> None:
    response = client.get("/static/js/status.js")

    assert response.status_code == 200
    assert "javascript" in response.headers["content-type"]
    script = response.text
    assert "/projects/status" in script
    assert "30000" in script
    assert "setInterval" in script
    assert ".status-indicator[data-slug]" in script
    assert "Offline" in script
    assert " ms" in script
    assert "aria-label" in script
