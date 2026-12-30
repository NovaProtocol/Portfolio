# Chatbot Backend

`POST /api/chat` is a stateless backend proxy to an OpenAI-compatible chat
completion endpoint. The route lives in `apps/routes/chat.py`; message
validation, trimming and the upstream call live in `apps/chat.py`. Settings are
read from the environment through `apps/config.py`.

The browser never receives the endpoint URL, API key, model id or system
prompt. The server prepends the system prompt and calls the provider.

## Configuration

| Variable | Required | Default | Meaning |
| --- | --- | --- | --- |
| `CHATBOT_API_URL` | To enable chat | empty | Base URL of the OpenAI-compatible API, for example `http://main-server.local/v1`. `/chat/completions` is appended unless the URL already ends with it. Must be `http` or `https`. |
| `CHATBOT_API_KEY` | To enable chat | empty | Bearer token for the provider. |
| `CHATBOT_MODEL` | No | `default` | Model id sent to the provider. |
| `CHATBOT_SYSTEM_PROMPT` | No | built-in prompt in `apps/config.py` with Nova's project and skill overview | Server-side system prompt prepended to every request. Set it in the shell and restart to change it. |

Chat is configured only when `CHATBOT_API_URL` and `CHATBOT_API_KEY` are both
non-empty and the URL has an `http` or `https` scheme. An empty or invalid URL,
or an empty key, leaves chat unconfigured. Compose passes all four variables
from the shell with defaults (`${CHATBOT_API_URL:-}`, and so on). There is no
committed `.env`; export values in the shell or your deployment environment.
Switching self-hosted to an external provider means changing the URL, key and
model in the environment and restarting the app; no code changes are needed.

```bash
export DEPLOYMENT_TYPE=PRODUCTION
export CHATBOT_API_URL=http://main-server.local/v1
export CHATBOT_API_KEY=your-key
export CHATBOT_MODEL=your-model-id
export CHATBOT_SYSTEM_PROMPT="You are the assistant on this portfolio site."
docker compose up -d --build app
```

Caddy's catch-all `handle` block reverse-proxies `/api/chat` to
`portfolio_main:8000`; no separate Caddy route or path is reachable.

## Request

```json
{
  "messages": [
    {"role": "user", "content": "What projects has Khyles built?"},
    {"role": "assistant", "content": "..."},
    {"role": "user", "content": "Tell me more about the mower."}
  ]
}
```

- `messages` must be a non-empty JSON array of objects with `role` `user` or
  `assistant` and string `content`. `system` and `tool` roles are rejected, so a
  client cannot replace the server prompt.
- Each message is whitespace-trimmed and control characters other than newline
  and tab are removed. Empty messages and messages over 4000 characters are
  rejected.
- At most 100 input messages are accepted; the history window below is applied
  before calling upstream.
- The whole request body is capped at 65536 bytes, checked against
  `Content-Length` and while streaming. Larger requests are rejected with 413
  before parsing.

No history is persisted. Nothing is written to disk, a session or a database;
each request carries its own messages and the server keeps no copy.

## Bounded history window

After validation, the server keeps only the newest messages: at most 12
messages and 6000 characters of message content in total. Messages are counted
from newest to oldest and the oldest messages are dropped first until both
limits fit. The server then prepends one `system` message, so the upstream
payload has at most 13 messages. This bounds memory per request regardless of
how long the browser conversation has been.

## Upstream call

The server sends one non-streaming request:

```json
{
  "model": "from CHATBOT_MODEL",
  "messages": [{"role": "system", "content": "server prompt"}, "..."],
  "max_tokens": 512,
  "stream": false
}
```

It uses `Authorization: Bearer <CHATBOT_API_KEY>`, a 25 second total timeout
(5 second connect timeout), and does not follow redirects. The reply is read
from `choices[0].message.content` (a string, or text parts joined), trimmed,
stripped of control characters and capped at 8000 characters.

## Responses

| Status | Body | When |
| --- | --- | --- |
| 200 | `{"ok": true, "reply": "..."}` | Upstream answered. |
| 400 | `{"ok": false, "error": {"code": "INVALID_REQUEST", "message": "..."}}` | Malformed JSON, missing/invalid messages, too many messages, oversized or empty message. |
| 413 | `{"ok": false, "error": {"code": "REQUEST_TOO_LARGE", "message": "..."}}` | Body exceeds 65536 bytes. |
| 502 | `{"ok": false, "error": {"code": "CHATBOT_UPSTREAM_ERROR", "message": "..."}}` | Upstream returned an error or invalid response, or the connection failed. |
| 503 | `{"ok": false, "error": {"code": "CHATBOT_UNAVAILABLE", "message": "..."}}` | Chat is unconfigured or misconfigured. |
| 504 | `{"ok": false, "error": {"code": "CHATBOT_TIMEOUT", "message": "..."}}` | Upstream timed out. |

Every chat response carries `Cache-Control: no-store`. Responses never include
the endpoint URL, API key, system prompt, upstream body or upstream error
details. Logs record only safe metadata (`request_id`, path, method, status,
error code, reason and upstream status); they never record the key, URL,
system prompt, message text or upstream body.

## Frontend contract

The widget calls the same-origin endpoint with `fetch`:

```js
const response = await fetch("/api/chat", {
  method: "POST",
  headers: {"Content-Type": "application/json"},
  body: JSON.stringify({messages}),
});
const data = await response.json().catch(() => null);
```

The home page hero uses this route through `static/js/mage-chat.js`. The
browser keeps at most 12 turns (24 messages) of history and sends that array as
`messages`; assistant replies are rendered as safe Markdown (bold, italic,
inline/fenced code, lists, headings, blockquotes, pipe tables, horizontal
rules and sanitized links) by building DOM text nodes and elements, never by
assigning HTML, so raw HTML stays visible text except `<br>` line breaks. The panel header matches the
code box header, and the thread and composer use the messenger-style bubbles
and controls described in [Static and Template Contract](templates-static.md). Treat HTTP `503` or `404` as
unavailable: keep the chat panel open, disable its input and send button, and
show the note pointing to the contact links. Other request or malformed-reply
failures restore the message and show a retry note. Any POST to `/api/chat`
answers 503 when unconfigured, including a probe with `{"messages":[]}`; when
configured, that probe answers 400 `INVALID_REQUEST` without calling the
provider. The server configuration is never placed in the HTML or static
files, and `connect-src 'self'` in the CSP already permits the same-origin
fetch.
