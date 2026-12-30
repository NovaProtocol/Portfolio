"""The About Me page and the showcase home split.

The resume-like content moved from the home page to ``/about/``: About Me bio,
Skills, Education, Experience, Awards and Contact, each with the same scroll
section, accent scene and solid separator treatment as the rest of the site.
The home page keeps the hero code window and chat and fills the rest with
project data from ``apps/data.py`` and facts from the resume data.
"""

from __future__ import annotations

import html
import os
import re
from pathlib import Path

os.environ.setdefault("DEPLOYMENT_TYPE", "debug")

import pytest
from fastapi.testclient import TestClient

from apps import create_app
from apps.data import PROJECT_CATEGORIES, PROJECT_PRIORITY, PROJECTS
from apps.routes.resume import load_resume

ROOT = Path(__file__).resolve().parent.parent


@pytest.fixture()
def client():
    with TestClient(create_app()) as client:
        yield client


@pytest.fixture()
def home(client) -> str:
    resp = client.get("/")
    assert resp.status_code == 200
    return resp.text


@pytest.fixture()
def about(client) -> str:
    resp = client.get("/about/")
    assert resp.status_code == 200
    return resp.text


def escaped(value: str) -> str:
    return html.escape(value, quote=True).replace("&#x27;", "&#39;")


def active_projects() -> list[tuple[str, dict]]:
    active = [(slug, p) for slug, p in PROJECTS.items() if p.get("active")]
    return sorted(active, key=lambda sp: PROJECT_PRIORITY.get(sp[0], 0), reverse=True)


def test_about_route_renders_and_redirects_the_bare_path(client) -> None:
    resp = client.get("/about/")
    assert resp.status_code == 200
    assert "text/html" in resp.headers["content-type"]
    assert "<title>About Me | Nova</title>" in resp.text

    bare = client.get("/about", follow_redirects=False)
    assert bare.status_code in (307, 308)
    assert bare.headers["location"].endswith("/about/")


def test_about_page_has_every_moved_resume_section(about: str) -> None:
    sections = [
        ("about", "about", "01", "About"),
        ("skills", "skills", "02", "Skills"),
        ("education", "education", "03", "Education"),
        ("experience", "experience", "04", "Experience"),
        ("awards", "awards", "05", "Awards"),
        ("contact", "contact", "06", "Contact"),
    ]
    for section_id, scene, index, label in sections:
        assert f'id="{section_id}"' in about
        assert (
            f'class="scroll-section" data-scene="{scene}" '
            f'data-scene-index="{index}" data-scene-label="{label}"'
        ) in about
    for heading in (
        "About Me",
        "A bit about who I am",
        "Skills",
        "Education",
        "Experience",
        "Awards &amp; Certifications",
        "Contact",
        "Get in touch",
    ):
        assert heading in about


def test_about_page_keeps_separators_backdrop_theme_and_reduced_motion_hooks(about: str) -> None:
    assert about.count('class="section-separator"') == 5
    separators = (
        ("skills", "02"),
        ("education", "03"),
        ("experience", "04"),
        ("awards", "05"),
        ("contact", "06"),
    )
    for name, index in separators:
        assert f'data-separator="{name}" data-separator-index="{index}"' in about
    for hook in (
        'id="scroll-bg"',
        'id="scroll-fore"',
        "js/scroll-background.js",
        "vendor/theme.js",
        "ui-theme-toggle",
        "scroll-progress__bar",
        "scroll-rail__dot",
        "js/contact.js",
        "js/error.js",
    ):
        assert hook in about
    assert "prefers-reduced-motion" in (ROOT / "static" / "css" / "tailwind.css").read_text()


def test_about_page_content_uses_real_resume_data(about: str, client) -> None:
    resume = load_resume()
    email = "khyles.gibrian.ramos19@gmail.com"
    assert f'href="mailto:{email}"' in about
    assert f'data-copy-value="{email}"' in about
    assert "data-contact-copy" in about
    assert "BS Mechanical Engineering" in about
    assert "Southern Luzon State University" in about
    assert "STEM Strand" in about
    assert "Sacred Heart College Lucena" in about
    assert "Physical Plant Facilities Department" in about
    assert "Freelance Software Developer" in about
    assert "DOST Scholar" in about
    assert "Safety Officer 2" in about
    assert "Dean's Lister" in about
    groups = (
        "Mechanical Design",
        "Programming Languages",
        "Backend Development",
        "Machine Learning",
        "Mobile",
    )
    for group in groups:
        assert group in about
    for skill in ("AutoCAD", "Python", "FastAPI", "PyTorch", "React Native", "Docker"):
        assert skill in about
    # Every contact link from the resume is present in the contact section.
    assert "https://github.com/NovaProtocol" in about
    assert "https://www.linkedin.com/in/khyles-gibrian-ramos/" in about
    assert resume["education"][0]["degree"] == "Bachelor of Science in Mechanical Engineering"


def test_nav_has_about_link_and_marks_the_active_page(client) -> None:
    cases = [
        ("/", "Home", "/about/"),
        ("/about/", "About", "/"),
        ("/projects/", "Projects", "/about/"),
        ("/resume/", "Resume", "/about/"),
    ]
    for path, active_label, other_href in cases:
        page = client.get(path).text
        assert 'href="/about/"' in page
        assert ">About</a>" in page
        pattern = (
            r'<a class="ui-navbar__link is-active" href="([^"]+)" '
            r'aria-current="page">([^<]+)</a>'
        )
        match = re.search(pattern, page)
        assert match, f"no active nav link on {path}"
        assert match.group(2) == active_label
        if path == "/":
            assert match.group(1) == "/"
        elif path == "/about/":
            assert match.group(1) == "/about/"
        assert 'aria-current="page"' in page
        assert other_href in page


def test_home_has_showcase_sections_and_no_resume_sections(home: str) -> None:
    for section_id, scene, index in (
        ("hero", "hero", "01"),
        ("work", "showcase", "02"),
        ("numbers", "metrics", "03"),
        ("highlights", "highlights", "04"),
        ("next", "cta", "05"),
    ):
        assert f'id="{section_id}"' in home
        assert f'data-scene="{scene}" data-scene-index="{index}"' in home
    assert home.count('class="section-separator"') == 4
    removed_ids = (
        'id="bio"',
        'id="skills"',
        'id="education"',
        'id="experience"',
        'id="awards"',
        'id="contact"',
    )
    for removed in removed_ids:
        assert removed not in home
    for heading in ("About Me", "Skills", "Education", "Experience", "Awards"):
        assert f'>{heading}</h2>' not in home


def test_home_featured_projects_use_real_catalog_data(home: str, client) -> None:
    active = active_projects()
    featured = active[:4]
    more = active[4:]

    for slug, project in featured:
        assert project["title"] in home
        assert project["subtitle"] in home
        assert f'href="/projects/info/{slug}/"' in home
        assert f'href="{html.escape(project["url"], quote=True)}"' in home
        assert f'data-slug="{slug}"' in home
        assert project["image"] in home
        assert project["image_dark"] in home
        assert project["image_alt"] in home
        assert project["image_dark_alt"] in home
        assert f'data-category="{slug}"' not in home
        asset = client.get(f"/static/{project['image']}")
        assert asset.status_code == 200
    for slug, project in more:
        assert project["title"] in home
        assert f'href="/projects/info/{slug}/"' in home

    assert home.count('class="showcase-card"') == len(featured)
    assert home.count('class="showcase-mini"') == len(more)
    assert home.count('class="status-indicator"') == sum(1 for _, p in featured if p.get("url"))
    assert "/static/js/status.js" in home
    assert "/static/js/showcase.js" in home


def test_home_numbers_match_catalog_and_resume_facts(home: str) -> None:
    active = active_projects()
    tech_names = {
        name
        for _, project in active
        for group in (project.get("tech") or {}).values()
        for name in group
    }
    feature_count = sum(len(p.get("features") or []) for _, p in active)
    live_count = sum(1 for _, p in active if p.get("url"))
    operational = sum(1 for _, p in active if p.get("status") == "operational")
    expected_stats = {
        str(len(active)): "Active projects",
        str(operational): "Live and operational",
        str(live_count): "Public sites",
        str(len(tech_names)): "Technologies used",
        str(feature_count): "Documented features",
        str(len(PROJECT_CATEGORIES)): "Engineering categories",
    }
    for value, label in expected_stats.items():
        assert f'<span class="showcase-stat__value">{value}</span>' in home
        assert f'<span class="showcase-stat__label">{label}</span>' in home

    resume = load_resume()
    for award in resume["education"][0]["awards"]:
        assert escaped(award) in home
    for cert in resume["certifications"]:
        assert escaped(cert["title"]) in home
    assert "86.96%" in home
    assert "Validation accuracy" in home


def test_home_highlight_tabs_cover_every_category(home: str) -> None:
    for key, label in PROJECT_CATEGORIES.items():
        assert f'id="showcase-tab-{key}"' in home
        assert f'aria-controls="showcase-panel-{key}"' in home
        assert f'id="showcase-panel-{key}"' in home
        assert label in home
    assert home.count('role="tab"') == len(PROJECT_CATEGORIES)
    assert home.count('role="tabpanel"') == len(PROJECT_CATEGORIES)
    assert home.count('aria-selected="true"') == 1
    for skill in load_resume()["highlight_skills"]:
        assert escaped(skill) in home


def test_home_closing_cta_links_to_about_projects_and_contact(home: str) -> None:
    next_section = home.split('id="next"', 1)[1]
    assert 'href="/about/"' in next_section
    assert 'href="/projects/"' in next_section
    assert 'href="/about/#contact"' in next_section
    assert "About Me" in next_section
    assert "Projects" in next_section
    assert "Contact" in next_section


def test_both_pages_keep_the_self_only_content_security_policy(client) -> None:
    for path in ("/", "/about/"):
        resp = client.get(path)
        csp = resp.headers["Content-Security-Policy"]
        assert "default-src 'self'" in csp
        assert "script-src 'self' 'unsafe-inline'" in csp
        assert "style-src 'self' 'unsafe-inline'" in csp
        assert "font-src 'self'" in csp
        assert "img-src 'self' data:" in csp
        assert "connect-src 'self'" in csp
