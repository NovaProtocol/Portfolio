from __future__ import annotations

from fastapi import APIRouter, Request
from fastapi.responses import HTMLResponse

from apps.data import PROJECTS
from apps.templating import templates

router = APIRouter()

# Discipline sections shown on the home page after the hero. Each section has
# its own layout and its own project set: a project is listed under the
# discipline it fits best, and only Water Billing System appears twice because
# the NFC meter reader is both a hardware integration and a mobile app. Skills
# come from the resume skill groups; tags and highlights are selected from each
# project's own data in apps/data.py.
DISCIPLINES: list[dict] = [
    {
        "slug": "electronics",
        "title": "Electronics",
        "scene": "electronics",
        "layout": "focus",
        "summary": (
            "Sensors, microcontrollers and hardware integration, from NFC meter "
            "tags to offline field readers."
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
                "tags": ["NFC (NTAG215)", "SQLite"],
                "highlights": [
                    "Offline-first React Native meter reading app with tamper-proof "
                    "NFC meter tags",
                ],
            },
        ],
    },
    {
        "slug": "web",
        "title": "Web Development",
        "scene": "web",
        "layout": "index",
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
                "slug": "portfolio",
                "tags": ["Jinja2", "Caddy", "Cloudflare Tunnel"],
            },
            {
                "slug": "novaprotocol",
                "tags": ["svgwrite", "FastAPI"],
            },
            {
                "slug": "factorio-server",
                "tags": ["React", "Go"],
            },
        ],
    },
    {
        "slug": "backend",
        "title": "Backend & Infrastructure",
        "scene": "backend",
        "layout": "grid",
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
                "slug": "gatekeeper",
                "tags": ["FastAPI", "SQLAlchemy", "Caddy"],
            },
            {
                "slug": "practiceforge",
                "tags": ["Flask", "MySQL 8.4", "Bubblewrap"],
            },
            {
                "slug": "host-dashboard",
                "tags": ["FastAPI", "Docker", "Cloudflare Tunnel"],
            },
        ],
    },
    {
        "slug": "mechanical",
        "title": "Mechanical Engineering",
        "scene": "mechanical",
        "layout": "spec",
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
                "highlights": [
                    "Two LiFePO4 packs: the array charges the station pack, and the "
                    "station pack charges the machine when it is home",
                    "Load built from the motors actually commanded on, so the pack "
                    "drains by exactly what is drawing on it",
                    "Runs in real time, so a machine moving at 1 m/s covers 1 m per "
                    "second on the map",
                ],
            },
        ],
    },
    {
        "slug": "ml",
        "title": "Machine Learning",
        "scene": "ml",
        "layout": "banner",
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
                "highlights": [
                    "Build the network as a graph: convolution, pooling, dense and "
                    "activation blocks, connected on a canvas",
                    "Write the loss as a reward program: typed blocks for eating, "
                    "dying, open space and distance, with a live value range",
                    "Training runs in your browser on jax-js, spread across a pool "
                    "of workers, one lane per CPU core",
                ],
            },
        ],
    },
    {
        "slug": "mobile",
        "title": "Mobile",
        "scene": "mobile",
        "layout": "split",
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
                "highlights": [
                    "Offline-first React Native meter reading app with tamper-proof "
                    "NFC meter tags",
                    "Role-scoped API: each portal and app only reaches the "
                    "endpoints its users need",
                ],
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
                "highlights": item.get("highlights", []),
            })
        index = offset + 2
        disciplines.append({
            **discipline,
            "index": f"{index:02d}",
            "projects": projects,
            "project_count": f"{len(projects):02d}",
            "skill_count": f"{len(discipline['skills']):02d}",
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
