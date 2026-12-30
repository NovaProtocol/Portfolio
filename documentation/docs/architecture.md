# Architecture

## Stack

| Layer | Choice |
| --- | --- |
| Runtime | Python 3.14 slim image, Granian with one worker; Uvicorn with reload in development |
| Framework | FastAPI application factory in `apps/__init__.py` with routers in `apps/routes/` |
| Config | `pydantic-settings` `Settings` in `apps/config.py`, cached by `get_config()` |
| Templates | Jinja2 through `apps/templating.py`, shared shell in `apps/templates/_shell/base.html` |
| Static | `static/` mounted at `/static` by `StaticFiles` |
| Data | `apps/data.py` project catalog, `data/default_resume.json`, `data/overwrite_resume.json` |
| Status | `apps/status.py` concurrent project URL probes with a short in-memory cache |
| Chat | `apps/chat.py` validation and bounded history window, `POST /api/chat` proxy |
| Proxy | Caddy on `:7011`, loopback publish, reverse proxy to `portfolio_main:8000` |
| Docs | MkDocs Material sources in `documentation/`, deployed by GitHub Pages Actions |

## Layout

```text
apps/
|-- __init__.py       # create_app() and logging setup
|-- chat.py           # chat validation, bounded window, upstream call
|-- config.py         # Settings, Contact email, chat env, get_config()
|-- data.py           # PROJECTS, categories, priority
|-- errors.py         # HTTP, validation and unexpected error handlers
|-- middleware.py     # RequestIDMiddleware and SecurityHeadersMiddleware
|-- status.py         # concurrent project URL probes and TTL cache
|-- tags.py           # technology tag link table
|-- templating.py     # Jinja2 environment, filters and globals
|-- routes/
|   |-- about.py      # /about/
|   |-- chat.py       # POST /api/chat
|   |-- home.py       # /, showcase data and /health
|   |-- projects.py   # /projects/, /projects/status and /projects/info/{slug}/
|   `-- resume.py     # /resume/ and /resume/view
`-- templates/        # shared shell, error page, per-app templates
```

`apps/__init__.py` creates the FastAPI app, adds middleware, mounts `/static`,
includes the aggregated router, and installs the error handlers. The `resume`,
`home`, `about` and `projects` routers are separate modules with their own
template folders. `apps/routes/home.py` builds the showcase context from
`PROJECTS`, `PROJECT_PRIORITY`, `PROJECT_CATEGORIES` and `load_resume()`.

## App Factory

```python
def create_app() -> FastAPI:
    _configure_logging()
    config = get_config()
    app = FastAPI(title="Portfolio", description="Personal portfolio site", debug=config.DEBUG)
    app.add_middleware(RequestIDMiddleware)
    app.add_middleware(SecurityHeadersMiddleware)
    app.add_middleware(CacheControlMiddleware, is_debug=config.DEBUG)
    app.mount("/static", StaticFiles(directory=str(static_dir)), name="static")
    app.include_router(router)
    install_error_handlers(app, templates)
    return app
```

The factory reads configuration through `get_config()` only. `wsgi.py` exposes
`app = create_app()` for Granian. `run.py` runs the same factory with Uvicorn for
local development.

## Middleware

`RequestIDMiddleware` accepts `X-Request-ID` or creates one. It sets the header
on the response, exposes it through `Access-Control-Expose-Headers`, and binds
it to structlog context variables when structlog is installed.

`SecurityHeadersMiddleware` sets a Content-Security-Policy on every response.
Scripts, styles, fonts, images and connections use `'self'`; images also allow
`data:`. `object-src` is `'none'` and `base-uri` is `'self'`. `frame-src` and
`frame-ancestors` allow this origin and the hostnames used for project live
embeds.

All app assets are served from this origin.

`CacheControlMiddleware` in `cache_policy.py` sets `Cache-Control` when needed.
See [Caching](caching.md) for the rules.

## Errors

`apps/errors.py` installs handlers for HTTP errors, validation errors and
unexpected exceptions. HTML requests receive `errors/error.html`; JSON requests
receive an envelope:

```json
{"error": {"code": "NOT_FOUND", "message": "The page you're looking for doesn't exist.", "request_id": "..."}}
```

Every error response carries `X-Request-ID`. Logs use structlog JSON when
structlog is installed and standard logging otherwise.

## Data

`apps/data.py` holds `PROJECTS`, `PROJECT_CATEGORIES`, `DEFAULT_CATEGORIES` and
`PROJECT_PRIORITY`. `ordered_projects()` returns active entries sorted by
priority, highest first. Priority is not rendered.

The resume data is loaded once at import in `apps/routes/resume.py`. It merges
`data/overwrite_resume.json` entries over `data/default_resume.json` and falls
back to an empty resume if a file is missing or malformed. See
[Resume Blueprint](blueprints/resume.md).

`apps/status.py` builds the live project status snapshot. It probes active
projects with a URL concurrently through `httpx` with a 4 second timeout and
caches the result in memory for 25 seconds. There is no database, volume or
migration. The application is one container.

`apps/chat.py` serves `POST /api/chat`. It validates and sanitizes the browser
messages, keeps only the newest 12 messages and 6000 characters of content,
prepends the server-side system prompt, and calls the OpenAI-compatible
endpoint from `CHATBOT_API_URL` and `CHATBOT_API_KEY` with `CHATBOT_MODEL` and
`CHATBOT_SYSTEM_PROMPT`. The request body is capped at 65536 bytes, upstream
`max_tokens` at 512 and the call timeout at 25 seconds. History is never stored
server-side. Unconfigured means an empty or invalid URL or key and answers 503
`CHATBOT_UNAVAILABLE`. See [Chatbot](chatbot.md).

## Security

The wildcard gateway controls access before a request reaches Caddy. Caddy sets
`X-Content-Type-Options: nosniff`, `Referrer-Policy`,
`X-Frame-Options: SAMEORIGIN`, `X-Robots-Tag: noindex, nofollow` and removes the
`Server` header. The application adds CSP and request id headers.

`SECRET_KEY` is reserved and currently unused. The app has no accounts or
session logic. Chat provider settings stay in the `app` container environment:
they are not rendered into templates or static files, and chat errors and logs
omit the URL, key, system prompt, message text and upstream body.

## Formatting

- Modules start with `from __future__ import annotations`.
- `ruff` uses line length 100, double quotes, and `apps` as the first-party package.
- `mypy` checks the application code and excludes `documentation/`.
- Requirements use lower bounds such as `fastapi>=0.115,<1`.
