# Caching

`CacheControlMiddleware` in `cache_policy.py` sets `Cache-Control` for the app.
Compose builds one image from this repository, so one middleware covers the
application. There is no cache rule in `caddy/Caddyfile` and no rule at the edge
that overrides the origin.

## Rules

A response may be `public`-cacheable only when its path is ungated and the route
chose that header itself. The middleware does not know whether a path passed the
gate, so it keeps an explicit upstream header and leaves demotion to the
gateway.

The middleware decides in this order:

1. In debug mode, a response without `private` or `no-store` gets `no-store`.
   A header that already forbids storage is kept.
2. In production, a response that already has `Cache-Control` keeps it.
3. In production, a response without `Cache-Control` gets the value for its
   path class.

Debug mode disables caching. All lifespans below apply only in production.

## Values

| Class | Paths | Debug | Production |
| --- | --- | --- | --- |
| Static | `/static/` | `no-store` | `public, max-age=86400` |
| API | `/api/` | `no-store` | `private, no-store` |
| Health | `/health` | `no-store` | `public, max-age=3600` |
| HTML | everything else | `no-store` | `private, max-age=300` |

The middleware checks path classes in that order, so an `/api/` path wins over
the other classes. `/api/chat` is the API route and receives `private,
no-store`; the route also sends `Cache-Control: no-store` itself.

The lifespans are constants at the top of `cache_policy.py`:

```python
_STATIC_MAX_AGE = 86400
_HTML_MAX_AGE = 300
_MISC_MAX_AGE = 3600
```

They are not environment variables. Change one in code and redeploy.

## Gate Interaction

The gateway demotes a shared-cacheable header on a response it decided or
produced. That prevents a gated page from being stored by a shared cache. An
ungated asset response can remain cacheable at the edge when its route asked for
`public`.

`CacheControlMiddleware` is not the gate and does not perform this demotion.

## Checking a Response

Read the header from the running service:

```bash
curl -sI http://127.0.0.1:7011/static/js/error.js | grep -i cache-control
```

A production static asset returns `Cache-Control: public, max-age=86400`. One
header line is correct. Two header lines mean another layer added a value
instead of replacing it.

Run the rule tests with:

```bash
pytest tests/test_cache_headers.py
```
