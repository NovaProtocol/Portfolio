from __future__ import annotations

import re

from fastapi import APIRouter, Request
from fastapi.responses import HTMLResponse

from apps.data import PROJECT_CATEGORIES, PROJECT_PRIORITY, PROJECTS
from apps.routes.resume import load_resume
from apps.templating import templates

router = APIRouter()

_PERCENT_RE = re.compile(r"\d+(?:\.\d+)?%")


def _active_projects() -> list[tuple[str, dict]]:
    active = [(slug, p) for slug, p in PROJECTS.items() if p.get("active")]
    return sorted(active, key=lambda sp: PROJECT_PRIORITY.get(sp[0], 0), reverse=True)


def _tech_names(project: dict) -> list[str]:
    names: list[str] = []
    for group in (project.get("tech") or {}).values():
        for name in group:
            if name not in names:
                names.append(name)
    return names


def _resume_facts() -> dict:
    resume = load_resume()
    awards: list[str] = []
    for entry in resume.get("education") or []:
        for award in entry.get("awards") or []:
            if award not in awards:
                awards.append(award)
    certifications = []
    for cert in resume.get("certifications") or []:
        title = cert.get("title")
        if not title:
            continue
        certifications.append({
            "title": title,
            "year": cert.get("year") or "",
        })
    accuracy = None
    for role in resume.get("experience") or []:
        for line in role.get("responsibilities") or []:
            match = _PERCENT_RE.search(line)
            if match:
                accuracy = match.group(0)
                break
        if accuracy:
            break
    return {
        "awards": awards,
        "certifications": certifications,
        "accuracy": accuracy,
        "highlight_skills": list(resume.get("highlight_skills") or []),
    }


def _showcase_context() -> dict:
    active = _active_projects()
    featured = active[:4]
    more = active[4:]
    tech_names = sorted({name for _, p in active for name in _tech_names(p)})
    feature_count = sum(len(p.get("features") or []) for _, p in active)
    live_count = sum(1 for _, p in active if p.get("url"))
    operational = sum(1 for _, p in active if p.get("status") == "operational")
    categories = []
    for key, label in PROJECT_CATEGORIES.items():
        items = [(slug, p) for slug, p in active if key in (p.get("categories") or [])]
        categories.append({"key": key, "label": label, "projects": items})
    stats = [
        {"value": str(len(active)), "label": "Active projects"},
        {"value": str(operational), "label": "Live and operational"},
        {"value": str(live_count), "label": "Public sites"},
        {"value": str(len(tech_names)), "label": "Technologies used"},
        {"value": str(feature_count), "label": "Documented features"},
        {"value": str(len(PROJECT_CATEGORIES)), "label": "Engineering categories"},
    ]
    return {
        "featured_projects": featured,
        "more_projects": more,
        "project_count": len(active),
        "stats": stats,
        "categories": categories,
        "resume_facts": _resume_facts(),
    }


@router.get("/", response_class=HTMLResponse)
async def index(request: Request):
    return templates.TemplateResponse(request, "home/index.html", _showcase_context())


@router.get("/health")
async def health():
    return {"status": "ok"}
