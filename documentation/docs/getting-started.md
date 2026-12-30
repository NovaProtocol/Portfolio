# Getting Started

## Prerequisites

| Tool | Version | Purpose |
| --- | --- | --- |
| Python | 3.14 in the image, 3.12 or newer locally | Application and tests |
| Docker and Compose | Current | Container deployment |
| Node.js and npm | Current | Rebuilding Tailwind CSS |
| MkDocs dependencies | From `documentation/requirements.txt` | Documentation build |

## Environment

The app reads configuration from environment variables. Compose interpolation
supplies them; there is no `.env` file in the image.

| Variable | Required | Default | Meaning |
| --- | --- | --- | --- |
| `DEPLOYMENT_TYPE` | Yes in Compose | `debug` in Settings | `DEBUG` enables debug mode; `PRODUCTION` enables production cache headers |
| `SECRET_KEY` | No | unset | Reserved; the app validates the field but does not use it |
| `CONTACT_EMAIL` | No | address in `apps/config.py` | Contact address shown in the header and home page |
| `CHATBOT_API_URL` | No | empty | OpenAI-compatible base URL for `/api/chat`; required with the key to enable chat |
| `CHATBOT_API_KEY` | No | empty | Provider key; server-side only |
| `CHATBOT_MODEL` | No | `default` | Model id sent to the provider |
| `CHATBOT_SYSTEM_PROMPT` | No | built-in prompt | Server-side system prompt prepended to chat requests |

`.env.example` lists the deployment variables. Export them in the shell instead
of copying the file into place.

```bash
export DEPLOYMENT_TYPE=DEBUG
```

Compose fails early when a required variable is missing:

```bash
docker compose config > /dev/null
```

## Run Locally

```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt -r requirements-dev.txt
export DEPLOYMENT_TYPE=DEBUG
python run.py
```

`run.py` serves `apps:create_app` with Uvicorn on `127.0.0.1:8000` and enables
reload in debug mode.

| URL | Response |
| --- | --- |
| `http://127.0.0.1:8000/` | Home page |
| `http://127.0.0.1:8000/health` | `{"status":"ok"}` |
| `http://127.0.0.1:8000/projects/` | Project catalog |
| `http://127.0.0.1:8000/projects/status` | Cached online status JSON for projects with URLs |
| `http://127.0.0.1:8000/projects/info/snake/` | Project detail example |
| `http://127.0.0.1:8000/resume/` | Resume hub |
| `http://127.0.0.1:8000/api/chat` | `POST` chat backend; 503 `CHATBOT_UNAVAILABLE` when unconfigured |

## Run with Docker

```bash
export DEPLOYMENT_TYPE=PRODUCTION
docker compose up -d --build
docker compose ps
```

Caddy listens on `127.0.0.1:7011`. The app health endpoint is available through
Caddy at `http://127.0.0.1:7011/health`. The `gatekeeper` network must exist
before Compose starts.

## Documentation

```bash
pip install -r documentation/requirements.txt
mkdocs serve --config-file documentation/mkdocs.yml
mkdocs build --strict --config-file documentation/mkdocs.yml
```

The build writes `documentation/site/`. GitHub Actions publishes the same build
to GitHub Pages. The site is not served by the application container.

## Checks

```bash
pytest
ruff check .
mypy .
npm run build
mkdocs build --strict --config-file documentation/mkdocs.yml
```

`npm run build` compiles `static/src/input.css` into `static/css/tailwind.css`.
The compiled file is committed, so the container build does not need Node.js.

## Adding a Project

Add an entry to `PROJECTS` in `apps/data.py`. Set `active` to `True`, add the
categories, and list the technology tags. Add light and dark 960x600 (16:10)
preview images under `static/assets/images/projects/` and set `image`,
`image_alt`, `image_dark` and `image_dark_alt`; every active project card shows
both, with CSS choosing one from the page theme, and the detail page falls back
to them when no live URL is set. Add the slug to `PROJECT_PRIORITY` when the
default ordering is not right. Active projects with a `url` automatically appear
in `/projects/status` and get a live status indicator on the card and detail
page.

```bash
DEPLOYMENT_TYPE=DEBUG python run.py
# Check /projects/ and /projects/info/<slug>/
```
