# Portfolio

Portfolio is a FastAPI application built with Jinja2 and served by Granian. It
presents a project catalog, a detail page for each project, and a printable
resume built from JSON data.

## Services

| Service | Container | Port | Role |
| --- | --- | --- | --- |
| App | `portfolio_main` | 8000 | FastAPI and Granian |
| Caddy | `portfolio_caddy` | 7011 | Loopback reverse proxy |

Caddy publishes `127.0.0.1:7011` and proxies every request to
`portfolio_main:8000`. It joins the external `gatekeeper` network, where the
wildcard gateway applies access rules before a request reaches Caddy. The app
contains no authentication code.

## Request Flow

```text
client -> gateway -> Caddy :7011 -> portfolio_main:8000
```

Caddy sets security headers and forwards requests to the app. Inside the app,
middleware adds a request id and a Content-Security-Policy header, then
`CacheControlMiddleware` sets `Cache-Control` when the route did not.

## Documentation

The MkDocs sources live in `documentation/` and the repository is
[github.com/NovaProtocol/Portfolio](https://github.com/NovaProtocol/Portfolio). GitHub Actions builds the site with
`mkdocs build --strict` and deploys it through GitHub Pages when the repository
is public. The application container does not serve documentation.

The deployment workflow is `.github/workflows/docs.yml`. It runs on pushes to
`main`, on the `public` event, and by manual dispatch. The job condition skips
work while the repository is private.

## Quick Links

| Page | Contents |
| --- | --- |
| [Getting Started](getting-started.md) | Prerequisites, environment, local run, checks |
| [Architecture](architecture.md) | App factory, middleware, routes, data |
| [Home Blueprint](blueprints/home.md) | `/`, discipline sections and `/health` |
| [About Blueprint](blueprints/about.md) | `/about/` and the moved resume-like content |
| [Projects Blueprint](blueprints/projects.md) | `/projects/` and project data |
| [Resume Blueprint](blueprints/resume.md) | Resume routes, data, redaction |
| [Templates and Static](templates-static.md) | Templates, static files, local assets |
| [Docker and Deployment](docker.md) | Compose, Dockerfile, Caddy |
| [Caching](caching.md) | Cache-Control policy |
| [Chatbot](chatbot.md) | `/api/chat` backend, env config, limits and errors |

## Project Map

```text
Portfolio/
|-- run.py                 # development entry point
|-- wsgi.py                # ASGI target wsgi:app
|-- apps/
|   |-- __init__.py        # create_app() factory
|   |-- chat.py            # chat validation and provider call
|   |-- config.py          # Settings and get_config()
|   |-- data.py            # project catalog entries
|   |-- errors.py          # JSON and HTML error responses
|   |-- middleware.py      # request id and security headers
|   |-- tags.py            # technology tag links
|   |-- templating.py      # Jinja2 environment and filters
|   |-- routes/            # home, about, projects, resume and chat routers
|   `-- templates/         # shared shell and per-app templates
|-- cache_policy.py        # Cache-Control middleware
|-- static/                # compiled CSS, JavaScript, images, vendored assets
|-- data/                  # default_resume.json and overwrite_resume.json
|-- documentation/         # MkDocs sources and configuration
|-- caddy/                 # Caddyfile and image
|-- tests/                 # pytest suite
|-- compose.yaml           # app and caddy services
`-- Dockerfile             # Python 3.14 image on Granian
```
