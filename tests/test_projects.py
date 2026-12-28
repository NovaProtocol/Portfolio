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


def test_every_active_project_has_light_and_dark_preview_images_and_alt_text() -> None:
    projects = active_projects()
    assert projects, "no active projects to render"

    for slug, project in projects:
        for image_key, alt_key in (("image", "image_alt"), ("image_dark", "image_dark_alt")):
            image = project.get(image_key)
            assert image, f"{slug} has no {image_key}"
            assert project.get(alt_key), f"{slug} has no {alt_key}"
            path = ROOT / "static" / image
            assert path.is_file(), f"{slug} {image_key} asset is missing: {path}"
            assert path.stat().st_size > 0, f"{slug} {image_key} asset is empty: {path}"
        assert project["image_dark"] != project["image"], f"{slug} dark preview reuses light asset"


def test_every_preview_is_rendered_on_the_projects_page_and_served(client) -> None:
    response = client.get("/projects/")
    assert response.status_code == 200
    page = response.text
    projects = active_projects()

    assert page.count('class="project-card-preview"') == len(projects)
    assert "aspect-ratio: 16 / 10" in page
    assert page.count('class="project-preview__img project-preview__img--light"') == len(projects)
    assert page.count('class="project-preview__img project-preview__img--dark"') == len(projects)
    assert 'html[data-theme="dark"] .project-preview__img--light { display: none; }' in page
    assert 'html[data-theme="dark"] .project-preview__img--dark { display: block; }' in page

    for slug, project in projects:
        for image_key, alt_key in (("image", "image_alt"), ("image_dark", "image_dark_alt")):
            src = f"/static/{project[image_key]}"
            alt = html.escape(project[alt_key], quote=True)
            assert f'src="{src}"' in page, f"{slug} {image_key} is not on the page"
            assert f'alt="{alt}"' in page, f"{slug} {alt_key} is not on the page"

            asset = client.get(src)
            assert asset.status_code == 200, f"{slug} preview is not served: {src}"
            assert asset.headers["content-type"].startswith("image/")
            assert asset.content, f"{slug} preview response is empty: {src}"


def test_detail_fallback_contains_both_theme_previews(client) -> None:
    slug = "factorio-server"
    project = PROJECTS[slug]
    assert not project.get("url"), "detail fallback test needs a project with no live embed"

    response = client.get(f"/projects/info/{slug}/")
    assert response.status_code == 200
    page = response.text

    assert page.count('class="project-preview__img project-preview__img--light"') == 1
    assert page.count('class="project-preview__img project-preview__img--dark"') == 1
    for image_key, alt_key in (("image", "image_alt"), ("image_dark", "image_dark_alt")):
        src = f"/static/{project[image_key]}"
        alt = html.escape(project[alt_key], quote=True)
        assert f'src="{src}"' in page
        assert f'alt="{alt}"' in page
        assert 'width="960" height="600" loading="lazy" decoding="async"' in page
