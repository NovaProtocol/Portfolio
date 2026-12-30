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
from apps.data import PROJECTS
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


def section_html(page: str, section_id: str) -> str:
    match = re.search(
        rf'<section id="{re.escape(section_id)}".*?</section>', page, re.DOTALL
    )
    assert match, f"missing section {section_id}"
    return match.group(0)


def test_home_has_discipline_sections_and_no_resume_sections(home: str) -> None:
    from apps.routes.home import DISCIPLINES

    expected = [("hero", "hero", "01")]
    for offset, discipline in enumerate(DISCIPLINES):
        expected.append(
            (discipline["slug"], discipline["scene"], f"{offset + 2:02d}")
        )
    expected.append(("next", "cta", f"{len(DISCIPLINES) + 2:02d}"))
    for section_id, scene, index in expected:
        assert f'id="{section_id}"' in home
        assert f'data-scene="{scene}" data-scene-index="{index}"' in home
    assert home.count('class="section-separator"') == len(DISCIPLINES) + 1
    for discipline in DISCIPLINES:
        index = f"{DISCIPLINES.index(discipline) + 2:02d}"
        assert (
            f'data-separator="{discipline["slug"]}" '
            f'data-separator-index="{index}" '
            f'data-separator-label="{html.escape(discipline["title"], quote=True)}"'
        ) in home
    assert f'data-separator="next" data-separator-index="{len(DISCIPLINES) + 2:02d}"' in home

    old_ids = (
        "work", "numbers", "highlights", "bio", "skills",
        "education", "experience", "awards", "contact",
    )
    for old_id in old_ids:
        assert f'id="{old_id}"' not in home
    for heading in ("About Me", "Skills", "Education", "Experience", "Awards"):
        assert f'>{heading}</h2>' not in home


LAYOUT_SIGNATURES = {
    "toolkit": ("disc-head--toolkit", "disc-bench__grid", "disc-bench__cell"),
    "index": ("disc-head--split", "disc-aside__skills", "disc-index"),
    "grid": ("disc-head--grid", "disc-stat", "disc-grid"),
    "spec": ("disc-head--spec", "disc-tooling", "disc-spec__list"),
    "banner": ("disc-head--center", "disc-center-skills", "disc-banner__points"),
    "split": ("disc-head--bar", "disc-platforms__list", "disc-split__list"),
}


def test_home_discipline_sections_have_distinct_layouts(home: str) -> None:
    from apps.routes.home import DISCIPLINES

    layouts = [discipline["layout"] for discipline in DISCIPLINES]
    assert len(set(layouts)) == len(layouts) == 6
    assert set(layouts) == set(LAYOUT_SIGNATURES)

    for discipline in DISCIPLINES:
        layout = discipline["layout"]
        section = section_html(home, discipline["slug"])
        assert f'discipline--{layout}"' in section
        assert f'data-layout="{layout}"' in section
        header, detail, block = LAYOUT_SIGNATURES[layout]
        assert header in section
        assert detail in section
        assert block in section
        for other, (other_header, other_detail, other_block) in LAYOUT_SIGNATURES.items():
            if other == layout:
                continue
            for marker in (other_header, other_detail, other_block):
                assert marker not in section, f"{marker} leaked into {discipline['slug']}"

    # Web lists projects as rows without screenshots; Electronics has no project
    # and renders the bench skill grid instead.
    assert "<img" not in section_html(home, "web")
    assert "<img" not in section_html(home, "electronics")
    assert "/projects/info/" not in section_html(home, "electronics")
    for slug in ("backend", "mechanical", "ml", "mobile"):
        assert "<img" in section_html(home, slug)
    # Web has three rows, Backend four cards, Electronics six bench cells.
    assert section_html(home, "web").count('class="disc-row"') == 3
    assert section_html(home, "backend").count('class="disc-card"') == 4
    assert section_html(home, "electronics").count('class="disc-bench__cell"') == 6
    assert section_html(home, "ml").count('class="disc-banner"') == 1


def test_home_discipline_sections_list_skills_and_projects(home: str, client) -> None:
    from apps.routes.home import DISCIPLINES

    for discipline in DISCIPLINES:
        section = section_html(home, discipline["slug"])
        assert f'<h2 class="section-title">{html.escape(discipline["title"])}</h2>' in section
        assert html.escape(discipline["summary"]) in section
        for skill in discipline["skills"]:
            assert html.escape(skill) in section
        for item in discipline["projects"]:
            project = PROJECTS[item["slug"]]
            assert project["title"] in section
            assert html.escape(project["subtitle"]) in section
            assert f'href="/projects/info/{item["slug"]}/"' in section
            for tag in item["tags"]:
                assert html.escape(tag) in section
            for line in item.get("highlights", []):
                assert html.escape(line) in section
            assert client.get(f"/projects/info/{item['slug']}/").status_code == 200

    assert section_html(home, "electronics").count('class="disc-bench__cell"') == 6
    assert section_html(home, "mechanical").count('class="disc-spec"') == 1
    assert section_html(home, "mobile").count('class="disc-split"') == 1
    assert 'class="disc-stat"' in section_html(home, "backend")
    assert 'class="disc-row" href="/projects/info/' in section_html(home, "web")
    assert 'class="disc-toolkit-note"' in section_html(home, "electronics")
    assert "/static/js/showcase.js" not in home
    assert "/static/js/status.js" not in home
    assert 'class="showcase-mini"' not in home
    assert 'class="showcase-more"' not in home


def test_home_projects_sit_under_one_main_discipline(home: str) -> None:
    from apps.routes.home import DISCIPLINES

    active = {slug for slug, project in PROJECTS.items() if project.get("active")}
    counts: dict[str, int] = {}
    for discipline in DISCIPLINES:
        for item in discipline["projects"]:
            counts[item["slug"]] = counts.get(item["slug"], 0) + 1
    assert set(counts) == active
    repeated = sorted(slug for slug, count in counts.items() if count > 1)
    assert repeated == []
    assert sum(counts.values()) == len(active)
    assert all(count == 1 for count in counts.values())

    by_slug = {
        discipline["slug"]: {item["slug"] for item in discipline["projects"]}
        for discipline in DISCIPLINES
    }
    assert by_slug["electronics"] == set()
    assert by_slug["web"] == {"mle-review", "portfolio", "factorio-server"}
    assert by_slug["backend"] == {
        "gatekeeper", "practiceforge", "host-dashboard", "novaprotocol",
    }
    assert by_slug["mechanical"] == {"lawn-mower-control-panel"}
    assert by_slug["ml"] == {"snake"}
    assert by_slug["mobile"] == {"water-billing-system"}
    assert "water-billing-system" not in section_html(home, "electronics")
    assert "Water Billing System" not in section_html(home, "electronics")


DISCIPLINE_CATEGORY = {"mechanical": "mechanical-engineering"}


def test_featured_projects_match_their_discipline_data(home: str) -> None:
    from apps.routes.home import DISCIPLINES

    featured_sections = {}
    for discipline in DISCIPLINES:
        section = section_html(home, discipline["slug"])
        featured = [item for item in discipline["projects"] if item.get("featured")]
        featured_sections[discipline["slug"]] = {item["slug"] for item in featured}
        assert section.count("Featured build") == len(featured)
        if not featured:
            assert "Featured build" not in section
        for item in featured:
            project = PROJECTS[item["slug"]]
            skills = {skill.lower() for skill in discipline["skills"]}
            tech = {
                name.lower()
                for group in (project.get("tech") or {}).values()
                for name in group
            }
            hits = skills & tech
            category_match = DISCIPLINE_CATEGORY.get(discipline["slug"]) in (
                project.get("categories") or []
            )
            assert category_match or len(hits) >= 2, (
                f"{item['slug']} does not strongly match {discipline['slug']}: "
                f"hits={sorted(hits)}"
            )

    assert featured_sections == {
        "electronics": set(),
        "web": set(),
        "backend": set(),
        "mechanical": {"lawn-mower-control-panel"},
        "ml": {"snake"},
        "mobile": {"water-billing-system"},
    }


def test_every_discipline_assignment_has_real_project_evidence(home: str) -> None:
    from apps.routes.home import DISCIPLINES

    for discipline in DISCIPLINES:
        skills = {skill.lower() for skill in discipline["skills"]}
        for item in discipline["projects"]:
            project = PROJECTS[item["slug"]]
            tech = {
                name.lower()
                for group in (project.get("tech") or {}).values()
                for name in group
            }
            category_match = DISCIPLINE_CATEGORY.get(discipline["slug"]) in (
                project.get("categories") or []
            )
            assert category_match or skills & tech, (
                f"{item['slug']} has no category, tech or skill match for "
                f"{discipline['slug']}"
            )


def test_home_discipline_skills_and_tags_come_from_real_data(home: str) -> None:
    from apps.routes.home import DISCIPLINES

    resume = load_resume()
    known_skills: set[str] = {"UltiMaker Cura"}
    for group in resume["skills"]:
        for skill in group["value"].split(","):
            known_skills.add(skill.strip())
    for project in PROJECTS.values():
        for group in (project.get("tech") or {}).values():
            known_skills.update(group)

    for discipline in DISCIPLINES:
        for skill in discipline["skills"]:
            assert skill in known_skills, f"{skill} is not a recorded skill"
        for item in discipline["projects"]:
            project = PROJECTS[item["slug"]]
            assert project.get("active"), f"{item['slug']} is not active"
            tech = [name for group in (project.get("tech") or {}).values() for name in group]
            for tag in item["tags"]:
                assert tag in tech, f"{tag} is not in {item['slug']} tech data"
            features = project.get("features") or []
            for line in item.get("highlights", []):
                assert line in features, f"{line!r} is not a feature of {item['slug']}"

    assert "React Native" in home
    assert "NFC (NTAG215)" in home
    assert "ResNet-18" in home
    assert "AutoCAD" in home
    assert "FastAPI" in home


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
