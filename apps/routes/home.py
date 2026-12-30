from __future__ import annotations

from fastapi import APIRouter, Request
from fastapi.responses import HTMLResponse

from apps.data import PROJECTS
from apps.templating import templates

router = APIRouter()

# Discipline sections shown on the home page after the hero. Skills come from the
# resume skill groups; project tags are picked from each project's own tech data
# in apps/data.py so the same project can appear under each discipline it fits.
DISCIPLINES: list[dict] = [
    {
        "slug": "electronics",
        "title": "Electronics",
        "scene": "electronics",
        "summary": (
            "Sensors, microcontrollers and hardware integration, from NFC tags "
            "to machine telemetry."
        ),
        "skills": [
            "Arduino",
            "ESP32",
            "Raspberry Pi",
            "NFC (NTAG215)",
            "PLC",
            "Ladder Logic",
        ],
        "projects": [
            {
                "slug": "water-billing-system",
                "tags": ["NFC (NTAG215)", "React Native", "SQLite"],
            },
            {
                "slug": "host-dashboard",
                "tags": ["/proc", "/sys", "hwmon"],
            },
            {
                "slug": "lawn-mower-control-panel",
                "tags": ["LiFePO4 energy modelling", "Six-wheel independent steering"],
            },
        ],
    },
    {
        "slug": "web",
        "title": "Web Development",
        "scene": "web",
        "summary": "Interfaces, dashboards and SVG asset endpoints served from self-hosted stacks.",
        "skills": [
            "JavaScript",
            "TypeScript",
            "React",
            "Jinja2",
            "Leaflet",
            "MathQuill",
            "math.js",
        ],
        "projects": [
            {
                "slug": "mle-review",
                "tags": ["MathQuill", "math.js", "Caddy"],
            },
            {
                "slug": "factorio-server",
                "tags": ["React", "Go"],
            },
            {
                "slug": "snake",
                "tags": ["React", "TypeScript", "Web Workers"],
            },
            {
                "slug": "portfolio",
                "tags": ["Jinja2", "Caddy", "Cloudflare Tunnel"],
            },
            {
                "slug": "novaprotocol",
                "tags": ["svgwrite", "FastAPI"],
            },
        ],
    },
    {
        "slug": "backend",
        "title": "Backend & Infrastructure",
        "scene": "backend",
        "summary": "APIs, databases, containers and the proxy layer in front of them.",
        "skills": [
            "FastAPI",
            "Flask",
            "SQLAlchemy",
            "MySQL",
            "SQLite",
            "Docker",
            "Caddy",
            "Cloudflare Tunnel",
            "Linux",
            "Granian",
            "Gunicorn",
        ],
        "projects": [
            {
                "slug": "water-billing-system",
                "tags": ["FastAPI", "MySQL 8.4", "Docker"],
            },
            {
                "slug": "gatekeeper",
                "tags": ["FastAPI", "SQLAlchemy", "Caddy"],
            },
            {
                "slug": "host-dashboard",
                "tags": ["FastAPI", "Docker", "Cloudflare Tunnel"],
            },
            {
                "slug": "practiceforge",
                "tags": ["Flask", "MySQL 8.4", "Bubblewrap"],
            },
            {
                "slug": "portfolio",
                "tags": ["FastAPI", "Granian", "Jinja2"],
            },
            {
                "slug": "novaprotocol",
                "tags": ["FastAPI", "Caddy", "Docker"],
            },
        ],
    },
    {
        "slug": "mechanical",
        "title": "Mechanical Engineering",
        "scene": "mechanical",
        "summary": "Machine design, fabrication and analysis.",
        "skills": [
            "AutoCAD",
            "Fusion 360",
            "OnShape",
            "UltiMaker Cura",
            "3D Printing",
            "SMAW",
        ],
        "projects": [
            {
                "slug": "lawn-mower-control-panel",
                "tags": [
                    "Coverage path planning",
                    "Rocker-bogie suspension",
                    "LiFePO4 energy modelling",
                ],
            },
            {
                "slug": "mle-review",
                "tags": ["MathQuill", "math.js"],
            },
        ],
    },
    {
        "slug": "ml",
        "title": "Machine Learning",
        "scene": "ml",
        "summary": "Models trained and run in the browser.",
        "skills": [
            "PyTorch",
            "ONNX Runtime",
            "jax-js",
            "ResNet-18",
            "Triplet Loss",
            "Reinforcement Learning",
        ],
        "projects": [
            {
                "slug": "snake",
                "tags": ["jax-js", "Reinforcement learning", "ONNX Runtime"],
            },
        ],
    },
    {
        "slug": "mobile",
        "title": "Mobile",
        "scene": "mobile",
        "summary": "Offline-first field apps for phones and tablets.",
        "skills": [
            "React Native",
            "Expo",
            "TypeScript",
            "SQLite",
            "NFC (NTAG215)",
        ],
        "projects": [
            {
                "slug": "water-billing-system",
                "tags": ["React Native", "Expo", "NFC (NTAG215)"],
            },
        ],
    },
]


def _active_projects() -> list[tuple[str, dict]]:
    return [(slug, p) for slug, p in PROJECTS.items() if p.get("active")]


def _discipline_context() -> dict:
    disciplines = []
    for offset, discipline in enumerate(DISCIPLINES):
        projects = []
        for item in discipline["projects"]:
            project = PROJECTS[item["slug"]]
            if not project.get("active"):
                continue
            projects.append({
                "slug": item["slug"],
                "project": project,
                "tags": item["tags"],
            })
        index = offset + 2
        disciplines.append({
            **discipline,
            "index": f"{index:02d}",
            "projects": projects,
        })
    return {
        "disciplines": disciplines,
        "next_index": f"{len(DISCIPLINES) + 2:02d}",
        "project_count": len(_active_projects()),
    }


@router.get("/", response_class=HTMLResponse)
async def index(request: Request):
    return templates.TemplateResponse(request, "home/index.html", _discipline_context())


@router.get("/health")
async def health():
    return {"status": "ok"}
