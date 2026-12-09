from __future__ import annotations

import importlib.util
import logging
import uuid
from typing import cast

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException
from starlette.templating import Jinja2Templates
from starlette.types import ExceptionHandler

_HAS_STRUCTLOG = importlib.util.find_spec("structlog") is not None


def _request_id(request: Request) -> str:
    return (
        getattr(request.state, "request_id", None)
        or request.headers.get("X-Request-ID")
        or uuid.uuid4().hex
    )


def _log(level: str, event: str, request: Request, **kw: object) -> str:
    rid = _request_id(request)
    extra = {"request_id": rid, "path": request.url.path, "method": request.method, **kw}
    if _HAS_STRUCTLOG:
        import structlog

        getattr(structlog.get_logger("portfolio"), level)(event, **extra)
        return rid
    logging.getLogger("portfolio").log(
        getattr(logging, level.upper(), logging.INFO), "%s %s", event, extra
    )
    return rid


def _envelope(
    code: str, message: str, request_id: str, details: object | None = None
) -> dict[str, object]:
    error: dict[str, object] = {"code": code, "message": message, "request_id": request_id}
    if details is not None:
        error["details"] = details
    return {"error": error}


_TITLES = {
    400: "Bad Request",
    401: "Unauthorized",
    403: "Forbidden",
    404: "Not Found",
    405: "Method Not Allowed",
    408: "Request Timeout",
    429: "Too Many Requests",
    500: "Internal Server Error",
    502: "Bad Gateway",
    503: "Service Unavailable",
    504: "Gateway Timeout",
}


def _error_response(
    request: Request,
    templates: Jinja2Templates,
    code: int,
    title: str,
    msg: str,
    rid: str,
):
    accept = request.headers.get("accept", "")
    headers = {"X-Request-ID": rid}
    if "application/json" in accept and "text/html" not in accept:
        body_code = title.replace(" ", "_").upper() if code < 500 else "INTERNAL_ERROR"
        return JSONResponse(_envelope(body_code, msg, rid), status_code=code, headers=headers)
    return templates.TemplateResponse(
        request,
        "errors/error.html",
        {"code": code, "title": title, "message": msg},
        status_code=code,
        headers=headers,
    )


def install_error_handlers(app: FastAPI, templates: Jinja2Templates) -> None:
    async def _http(request: Request, exc: StarletteHTTPException):
        rid = _request_id(request)
        code = exc.status_code if exc.status_code in _TITLES else 500
        title = _TITLES.get(code, "Error")
        msg = str(exc.detail) if code != 404 else "The page you're looking for doesn't exist."
        _log(
            "error" if code >= 500 else "warning",
            "http_exception" if code >= 500 else "http_error",
            request,
            status_code=code,
            error_code=title,
        )
        return _error_response(request, templates, code, title, msg, rid)

    async def _val(request: Request, exc: RequestValidationError):
        rid = _request_id(request)
        _log("warning", "validation_error", request, status_code=400, error_code="VALIDATION_ERROR")
        details = [
            {"loc": e.get("loc"), "msg": e.get("msg"), "type": e.get("type")} for e in exc.errors()
        ]
        return JSONResponse(
            _envelope("VALIDATION_ERROR", "Validation failed", rid, details=details),
            status_code=400,
            headers={"X-Request-ID": rid},
        )

    async def _gen(request: Request, exc: Exception):
        rid = _request_id(request)
        _log("error", "unhandled_exception", request, status_code=500, error_code="INTERNAL_ERROR")
        accept = request.headers.get("accept", "")
        if "application/json" in accept and "text/html" not in accept:
            return JSONResponse(
                _envelope("INTERNAL_ERROR", "Internal server error", rid),
                status_code=500,
                headers={"X-Request-ID": rid},
            )
        return templates.TemplateResponse(
            request,
            "errors/error.html",
            {"code": 500, "title": "Internal Server Error", "message": "Something went wrong."},
            status_code=500,
            headers={"X-Request-ID": rid},
        )

    app.add_exception_handler(StarletteHTTPException, cast(ExceptionHandler, _http))
    app.add_exception_handler(RequestValidationError, cast(ExceptionHandler, _val))
    app.add_exception_handler(Exception, cast(ExceptionHandler, _gen))
