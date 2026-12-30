"""Chat backend: validate a bounded message window and call an OpenAI-compatible API.

Conversation history is never stored on the server. The browser sends a short
list of recent messages, the server validates and sanitizes them, keeps only a
bounded window (newest messages first, oldest dropped), prepends its own system
prompt, and forwards one non-streaming request upstream. The endpoint, key,
model and system prompt come from the environment and never reach the browser.
"""

from __future__ import annotations

import json
import re
from dataclasses import dataclass, field
from urllib.parse import urlsplit

import httpx

from apps.config import DEFAULT_CHATBOT_SYSTEM_PROMPT, Settings

#: Hard limit on the POST body, checked before JSON parsing. Bounds the memory
#: one request can allocate; larger requests are rejected with 413.
MAX_REQUEST_BYTES = 64 * 1024
#: Most input messages accepted in a request before validation; the history
#: window below keeps fewer.
MAX_INPUT_MESSAGES = 100
#: History window sent upstream: at most 12 messages and 6000 characters total,
#: dropping the oldest messages first.
MAX_HISTORY_MESSAGES = 12
MAX_HISTORY_CHARS = 6000
#: Per-message character cap after trimming whitespace.
MAX_MESSAGE_CHARS = 4000
#: Cap on max_tokens requested from the provider and on the returned reply.
MAX_TOKENS = 512
MAX_REPLY_CHARS = 8000
#: Upstream call timeout (seconds): total read cap, shorter connect cap.
REQUEST_TIMEOUT_SECONDS = 25.0
CONNECT_TIMEOUT_SECONDS = 5.0

DEFAULT_MODEL = "default"

#: Control characters stripped from message text; newline and tab are kept.
_CONTROL_RE = re.compile(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]")


class ChatError(Exception):
    """A rejected client request with a stable HTTP status and error code."""

    def __init__(self, status_code: int, code: str, message: str) -> None:
        super().__init__(message)
        self.status_code = status_code
        self.code = code
        self.message = message


class ChatUpstreamError(Exception):
    """An upstream failure with a safe reason label (never the URL or body)."""

    def __init__(self, reason: str, upstream_status: int | None = None) -> None:
        super().__init__(reason)
        self.reason = reason
        self.upstream_status = upstream_status


@dataclass(frozen=True)
class ChatConfig:
    endpoint: str = field(repr=False)
    api_key: str = field(repr=False)
    model: str
    system_prompt: str = field(repr=False)


def build_chat_config(settings: Settings) -> ChatConfig | None:
    """Return the provider config, or None when the URL or key is missing/invalid."""
    url = (settings.CHATBOT_API_URL or "").strip()
    key = (settings.CHATBOT_API_KEY or "").strip()
    if not url or not key:
        return None
    parsed = urlsplit(url)
    if parsed.scheme not in ("http", "https") or not parsed.netloc:
        return None
    endpoint = url.rstrip("/")
    if not endpoint.endswith("/chat/completions"):
        endpoint = f"{endpoint}/chat/completions"
    model = (settings.CHATBOT_MODEL or "").strip() or DEFAULT_MODEL
    prompt = (settings.CHATBOT_SYSTEM_PROMPT or "").strip() or DEFAULT_CHATBOT_SYSTEM_PROMPT
    return ChatConfig(endpoint=endpoint, api_key=key, model=model, system_prompt=prompt)


def _sanitize_text(value: str) -> str:
    return _CONTROL_RE.sub("", value).strip()


def trim_history(messages: list[dict[str, str]]) -> list[dict[str, str]]:
    """Keep the newest messages within both the count and character budgets.

    Oldest messages are dropped first; order is preserved.
    """
    kept: list[dict[str, str]] = []
    total = 0
    for message in reversed(messages):
        if len(kept) >= MAX_HISTORY_MESSAGES:
            break
        length = len(message["content"])
        if total + length > MAX_HISTORY_CHARS:
            break
        kept.append(message)
        total += length
    kept.reverse()
    return kept


def parse_messages(raw_body: bytes) -> list[dict[str, str]]:
    """Parse, validate, sanitize and trim the conversation from the browser."""
    if not raw_body:
        raise ChatError(400, "INVALID_REQUEST", "Request body is required.")
    try:
        data = json.loads(raw_body.decode("utf-8"))
    except (UnicodeDecodeError, json.JSONDecodeError):
        raise ChatError(400, "INVALID_REQUEST", "Request body must be valid JSON.") from None
    if not isinstance(data, dict):
        raise ChatError(400, "INVALID_REQUEST", "Request body must be a JSON object.")

    raw_messages = data.get("messages")
    if not isinstance(raw_messages, list) or not raw_messages:
        raise ChatError(400, "INVALID_REQUEST", "Request must include a messages list.")
    if len(raw_messages) > MAX_INPUT_MESSAGES:
        raise ChatError(400, "INVALID_REQUEST", "Too many messages in the request.")

    cleaned: list[dict[str, str]] = []
    for item in raw_messages:
        if not isinstance(item, dict):
            raise ChatError(400, "INVALID_REQUEST", "Each message must be an object.")
        role = item.get("role")
        if role not in ("user", "assistant"):
            raise ChatError(400, "INVALID_REQUEST", "Message role must be user or assistant.")
        content = item.get("content")
        if not isinstance(content, str):
            raise ChatError(400, "INVALID_REQUEST", "Message content must be a string.")
        content = _sanitize_text(content)
        if not content:
            raise ChatError(400, "INVALID_REQUEST", "Message content must not be empty.")
        if len(content) > MAX_MESSAGE_CHARS:
            raise ChatError(400, "INVALID_REQUEST", "Message is too long.")
        cleaned.append({"role": role, "content": content})

    return trim_history(cleaned)


def build_upstream_payload(config: ChatConfig, messages: list[dict[str, str]]) -> dict[str, object]:
    """Prepend the server-side system prompt and cap generation parameters."""
    return {
        "model": config.model,
        "messages": [
            {"role": "system", "content": config.system_prompt},
            *messages,
        ],
        "max_tokens": MAX_TOKENS,
        "stream": False,
    }


def _extract_reply(data: object) -> str | None:
    if not isinstance(data, dict):
        return None
    choices = data.get("choices")
    if not isinstance(choices, list) or not choices:
        return None
    first = choices[0]
    if not isinstance(first, dict):
        return None
    message = first.get("message")
    if not isinstance(message, dict):
        return None
    content = message.get("content")
    if isinstance(content, list):
        parts = [
            part.get("text", "")
            for part in content
            if isinstance(part, dict) and isinstance(part.get("text"), str)
        ]
        content = "".join(parts)
    if not isinstance(content, str):
        return None
    reply = _sanitize_text(content)
    if not reply:
        return None
    return reply[:MAX_REPLY_CHARS]


async def call_provider(config: ChatConfig, messages: list[dict[str, str]]) -> str:
    """Call the configured OpenAI-compatible endpoint once, without streaming."""
    payload = build_upstream_payload(config, messages)
    timeout = httpx.Timeout(REQUEST_TIMEOUT_SECONDS, connect=CONNECT_TIMEOUT_SECONDS)
    headers = {
        "Authorization": f"Bearer {config.api_key}",
        "Content-Type": "application/json",
    }
    try:
        async with httpx.AsyncClient(timeout=timeout, follow_redirects=False) as client:
            response = await client.post(config.endpoint, headers=headers, json=payload)
    except httpx.TimeoutException:
        raise ChatUpstreamError("timeout") from None
    except httpx.HTTPError:
        raise ChatUpstreamError("request_error") from None

    if response.status_code >= 400:
        raise ChatUpstreamError("http_status", upstream_status=response.status_code)
    try:
        data = response.json()
    except ValueError:
        raise ChatUpstreamError("invalid_json") from None
    reply = _extract_reply(data)
    if reply is None:
        raise ChatUpstreamError("bad_shape")
    return reply
