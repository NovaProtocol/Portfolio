"""Project card previews.

Every active project card opens with its preview image, so a missing path, a
missing alt text or an asset that is not served would leave a broken card on the
main projects page.
"""

from __future__ import annotations

import html
import os
from pathlib import Path

os.environ.setdefault("DEPLOYMENT_TYPE", "debug")

import pytest
from fastapi.testclient import TestClient

from apps import create_app
from apps.data import PROJECTS

ROOT = Path(__file__).resolve().parent.parent


def active_projects() -> list[tuple[str, dict]]:
    return [(slug, project) for slug, project in PROJECTS.items() if project.get("active")]


@pytest.fixture()
def client():
    with TestClient(create_app()) as test_client:
        yield test_client


def test_every_active_project_has_a_preview_image_and_alt_text() -> None:
    projects = active_projects()
    assert projects, "no active projects to render"

    for slug, project in projects:
        image = project.get("image")
        assert image, f"{slug} has no preview image"
        assert project.get("image_alt"), f"{slug} has no preview alt text"
        path = ROOT / "static" / image
        assert path.is_file(), f"{slug} preview asset is missing: {path}"
        assert path.stat().st_size > 0, f"{slug} preview asset is empty: {path}"


def test_every_preview_is_rendered_on_the_projects_page_and_served(client) -> None:
    response = client.get("/projects/")
    assert response.status_code == 200
    page = response.text
    projects = active_projects()

    assert page.count('class="project-card-preview"') == len(projects)
    assert "aspect-ratio: 16 / 10" in page

    for slug, project in projects:
        src = f"/static/{project['image']}"
        alt = html.escape(project["image_alt"], quote=True)
        assert f'src="{src}"' in page, f"{slug} preview image is not on the page"
        assert f'alt="{alt}"' in page, f"{slug} preview alt text is not on the page"

        asset = client.get(src)
        assert asset.status_code == 200, f"{slug} preview is not served: {src}"
        assert asset.headers["content-type"].startswith("image/")
        assert asset.content, f"{slug} preview response is empty: {src}"
