# Home Blueprint

`apps/routes/home.py` serves the landing page and the health probe.

## Routes

| Route | Handler | Response |
| --- | --- | --- |
| `GET /` | `apps.routes.home.index` | `home/index.html` |
| `GET /health` | `apps.routes.home.health` | `{"status":"ok"}` |

```python
router = APIRouter()

@router.get("/", response_class=HTMLResponse)
async def index(request: Request):
    return templates.TemplateResponse(request, "home/index.html", {})

@router.get("/health")
async def health():
    return {"status": "ok"}
```

The home template extends `apps/templates/base.html`, which extends the shared
shell. It renders the introduction, tech tag groups, education and experience
sections, and the contact section. Tech tags use `tech_tag()` and the link table
in `apps/tags.py`.

The home page loads the local highlight.js copy and the demo scripts in
`static/js/code-demo/` to animate the code window. There are no external script
or stylesheet requests.

## Health and Caddy

Caddy forwards `/health` to `portfolio_main:8000`:

```caddyfile
:7011 {
    handle /health {
        reverse_proxy portfolio_main:8000
    }
    handle {
        reverse_proxy portfolio_main:8000
    }
}
```

Compose probes the container directly:

```yaml
healthcheck:
  test: ["CMD", "python", "-c", "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8000/health')"]
```

Manual checks:

```bash
curl http://127.0.0.1:8000/health
curl -i http://127.0.0.1:7011/health
```
