# Docker and Deployment

## Services

| Service | Build | Container | Port | Notes |
| --- | --- | --- | --- | --- |
| `app` | `Dockerfile` | `portfolio_main` | 8000 | Granian, healthcheck on `/health` |
| `caddy` | `caddy/Dockerfile` | `portfolio_caddy` | 7011 | Loopback publish `127.0.0.1:7011:7011` |

Both services use `restart: unless-stopped`. The app and Caddy share the default
network; Caddy also joins the external `gatekeeper` network.

```yaml
services:
  app:
    build: {context: ., dockerfile: Dockerfile}
    container_name: portfolio_main
    restart: unless-stopped
    environment:
      DEPLOYMENT_TYPE: ${DEPLOYMENT_TYPE:?DEPLOYMENT_TYPE is required}
      CHATBOT_API_URL: ${CHATBOT_API_URL:-}
      CHATBOT_API_KEY: ${CHATBOT_API_KEY:-}
      CHATBOT_MODEL: ${CHATBOT_MODEL:-}
      CHATBOT_SYSTEM_PROMPT: ${CHATBOT_SYSTEM_PROMPT:-}
    healthcheck:
      test: ["CMD", "python", "-c", "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8000/health')"]
      interval: 30s
      timeout: 5s
      retries: 3
      start_period: 10s
    networks: [default]

  caddy:
    build: {context: ./caddy, dockerfile: Dockerfile}
    container_name: portfolio_caddy
    restart: unless-stopped
    ports: ["127.0.0.1:7011:7011"]
    networks: [default, gatekeeper]

networks:
  default:
  gatekeeper:
    external: true
    name: gatekeeper
```

Documentation is not a Compose service. GitHub Actions builds the MkDocs site and
publishes it to GitHub Pages.

## App Image

```dockerfile
FROM python:3.14-slim
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY . .
RUN python3 -m compileall -q /app 2>/dev/null || true
RUN rm -f .env
RUN useradd --create-home --uid 10001 appuser && chown -R appuser:appuser /app
EXPOSE 8000
USER appuser
HEALTHCHECK CMD python -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8000/health')"
CMD ["granian", "--interface", "asgi", "--host", "0.0.0.0", "--port", "8000", "--workers", "1", "wsgi:app"]
```

- `requirements.txt` is copied before application code so dependency layers cache.
- `pip install --no-cache-dir` keeps the image smaller.
- `compileall` catches syntax errors during the build.
- `.env` is removed from the image; configuration comes from the environment.
- The app runs as uid 10001.

## Caddy

```caddyfile
:7011 {
    header {
        -Server
        X-Content-Type-Options nosniff
        Referrer-Policy strict-origin-when-cross-origin
        X-Frame-Options SAMEORIGIN
        X-Robots-Tag "noindex, nofollow"
    }
    handle /health {
        reverse_proxy portfolio_main:8000
    }
    handle {
        reverse_proxy portfolio_main:8000
    }
}
```

Caddy listens on `:7011` and proxies to the container name
`portfolio_main:8000`. The gateway is external to this stack; the local Caddyfile
contains no `forward_auth` rule. `X-Forwarded-*` headers pass through unchanged.

## Health

```bash
docker compose ps
docker inspect --format='{{.State.Health.Status}}' portfolio_main
curl -i http://127.0.0.1:7011/health
```

The Compose healthcheck calls `/health` inside the app container.

## Environment

| Variable | Required | Where | Meaning |
| --- | --- | --- | --- |
| `DEPLOYMENT_TYPE` | Yes | `app` environment | `DEBUG` or `PRODUCTION`; Compose requires it |
| `SECRET_KEY` | No | app environment | Reserved and unused |
| `CONTACT_EMAIL` | No | app environment | Contact address rendered by templates |
| `CHATBOT_API_URL` | No | app environment | OpenAI-compatible base URL passed via Compose `${CHATBOT_API_URL:-}`; chat is off when empty or the key is empty |
| `CHATBOT_API_KEY` | No | app environment | Chat provider key passed via `${CHATBOT_API_KEY:-}`; never committed or served |
| `CHATBOT_MODEL` | No | app environment | Chat model id passed via `${CHATBOT_MODEL:-}`; defaults to `default` in code |
| `CHATBOT_SYSTEM_PROMPT` | No | app environment | Server-side system prompt passed via `${CHATBOT_SYSTEM_PROMPT:-}`; editable and applied on restart |

## Operations

Compose interpolates the `CHATBOT_*` variables from the shell; keep secrets
out of the repository and export them before `docker compose up`. The image
removes `.env`, so configuration reaches the app only through the container
environment.

```bash
export DEPLOYMENT_TYPE=PRODUCTION
docker compose up -d --build
docker compose ps
docker compose logs -f app
docker compose logs --tail=100 caddy
docker compose up -d --build --no-deps app
docker compose exec app sh
docker compose down
```
