"""POST /api/chat: bounded, stateless proxy to the configured chat provider."""

from __future__ import annotations

import importlib.util
import logging

from fastapi import APIRouter, Request
from fastapi.responses import JSONResponse

from apps.chat import (
    MAX_REQUEST_BYTES,
    ChatError,
    ChatUpstreamError,
    build_chat_config,
    call_provider,
    parse_messages,
)
from apps.config import get_config

router = APIRouter()

_HAS_STRUCTLOG = importlib.util.find_spec("structlog") is not None
_NO_STORE = {"Cache-Control": "no-store"}


def _log(level: str, event: str, request: Request, **fields: object) -> None:
    """Log safe request metadata only: no messages, URL, key or system prompt."""
    rid = getattr(request.state, "request_id", None) or ""
    payload = {
        "request_id": rid,
        "path": request.url.path,
        "method": request.method,
        **fields,
    }
    if _HAS_STRUCTLOG:
        import structlog

        getattr(structlog.get_logger("portfolio"), level)(event, **payload)
        return
    logging.getLogger("portfolio").log(
        getattr(logging, level.upper(), logging.INFO), "%s %s", event, payload
    )


def _error(status_code: int, code: str, message: str) -> JSONResponse:
    return JSONResponse(
        {"ok": False, "error": {"code": code, "message": message}},
        status_code=status_code,
        headers=_NO_STORE,
    )


async def _read_limited_body(request: Request, limit: int) -> bytes:
    """Read the request body, rejecting anything over ``limit`` bytes."""
    content_length = request.headers.get("content-length")
    if content_length:
        try:
            if int(content_length) > limit:
                raise ChatError(413, "REQUEST_TOO_LARGE", "Request is too large.")
        except ValueError:
            pass
    chunks: list[bytes] = []
    size = 0
    async for chunk in request.stream():
        size += len(chunk)
        if size > limit:
            raise ChatError(413, "REQUEST_TOO_LARGE", "Request is too large.")
        chunks.append(chunk)
    return b"".join(chunks)


@router.post("/api/chat")
async def chat(request: Request):
    config = build_chat_config(get_config())
    if config is None:
        _log("warning", "chat_unconfigured", request)
        return _error(503, "CHATBOT_UNAVAILABLE", "Chat is currently unavailable.")

    try:
        raw_body = await _read_limited_body(request, MAX_REQUEST_BYTES)
        messages = parse_messages(raw_body)
        reply = await call_provider(config, messages)
    except ChatError as exc:
        _log(
            "warning" if exc.status_code < 500 else "error",
            "chat_request_failed",
            request,
            status_code=exc.status_code,
            error_code=exc.code,
        )
        return _error(exc.status_code, exc.code, exc.message)
    except ChatUpstreamError as exc:
        _log(
            "error",
            "chat_upstream_failed",
            request,
            status_code=504 if exc.reason == "timeout" else 502,
            error_code="CHATBOT_TIMEOUT" if exc.reason == "timeout" else "CHATBOT_UPSTREAM_ERROR",
            reason=exc.reason,
            upstream_status=exc.upstream_status,
        )
        if exc.reason == "timeout":
            return _error(504, "CHATBOT_TIMEOUT", "The assistant took too long to answer.")
        return _error(502, "CHATBOT_UPSTREAM_ERROR", "The assistant could not answer right now.")

    _log("info", "chat_reply", request, status_code=200)
    return JSONResponse({"ok": True, "reply": reply}, headers=_NO_STORE)
