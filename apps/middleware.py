from __future__ import annotations

import importlib.util
import uuid
from contextlib import suppress

from starlette.middleware.base import BaseHTTPMiddleware, RequestResponseEndpoint
from starlette.requests import Request
from starlette.responses import Response

from cache_policy import CacheControlMiddleware  # noqa: F401  re-exported for apps/__init__

_HAS_STRUCTLOG = importlib.util.find_spec("structlog") is not None


class RequestIDMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request: Request, call_next: RequestResponseEndpoint) -> Response:
        request_id = request.headers.get("X-Request-ID") or uuid.uuid4().hex
        request.state.request_id = request_id
        if _HAS_STRUCTLOG:
            import structlog.contextvars as _ctx

            with suppress(Exception):
                _ctx.bind_contextvars(request_id=request_id)
        try:
            response = await call_next(request)
            response.headers["X-Request-ID"] = request_id
            existing = response.headers.get("Access-Control-Expose-Headers", "")
            expose = "X-Request-ID"
            if existing:
                parts = {part.strip() for part in existing.split(",") if part.strip()}
                parts.add(expose)
                response.headers["Access-Control-Expose-Headers"] = ", ".join(sorted(parts))
            else:
                response.headers["Access-Control-Expose-Headers"] = expose
            return response
        finally:
            if _HAS_STRUCTLOG:
                import structlog.contextvars as _ctx

                with suppress(Exception):
                    _ctx.unbind_contextvars("request_id")


_CSP = "; ".join(
    (
        "default-src 'self'",
        "script-src 'self' 'unsafe-inline' https://cdnjs.cloudflare.com https://cdn.projectnova.download",
        "style-src 'self' 'unsafe-inline' https://cdn.projectnova.download "
        "https://fonts.googleapis.com https://cdnjs.cloudflare.com",
        "font-src 'self' https://fonts.gstatic.com https://cdnjs.cloudflare.com "
        "https://cdn.projectnova.download",
        "img-src 'self' data: https://cdn.projectnova.download",
        "connect-src 'self'",
        "frame-src 'self' https://*.projectnova.download",
        "frame-ancestors 'self' https://*.projectnova.download",
    )
)


class SecurityHeadersMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request: Request, call_next: RequestResponseEndpoint) -> Response:
        response = await call_next(request)
        response.headers["Content-Security-Policy"] = _CSP
        return response
