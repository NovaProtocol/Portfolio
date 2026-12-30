"""The hero code box, docked Nova character and chat panel.

What a server test can see: the original typing code box and its highlight.js /
code-demo assets are back in the hero, the chibi Nova character sits at the
bottom of that box, the Talk button and inline SVG are on the page, the chat
panel starts closed and carries its accessibility labels/live regions, and the
script only talks to the relative /api/chat route and inserts replies as text.
The interaction itself is driven in a real browser (headless screenshots).
"""

import os
from pathlib import Path

os.environ.setdefault("DEPLOYMENT_TYPE", "debug")

import pytest
from fastapi.testclient import TestClient

from apps import create_app

ROOT = Path(__file__).resolve().parent.parent
JS = (ROOT / "static" / "js" / "mage-chat.js").read_text()
CSS = (ROOT / "static" / "css" / "mage-chat.css").read_text()
INPUT_CSS = (ROOT / "static" / "src" / "input.css").read_text()
ENGINE_JS = (ROOT / "static" / "js" / "code-demo" / "engine.js").read_text()


@pytest.fixture()
def client():
    with TestClient(create_app()) as client:
        yield client


@pytest.fixture()
def home(client) -> str:
    resp = client.get("/")
    assert resp.status_code == 200
    return resp.text


def test_original_typing_code_box_is_restored(home: str) -> None:
    for element_id in (
        "code-window",
        "file-name",
        "code-lines",
        "code-content",
        "typed-code",
        "terminal-output",
        "output-lines",
        "output-cursor",
    ):
        assert f'id="{element_id}"' in home
    assert (
        'id="code-window" style="border: 1px solid var(--border); border-radius: 12px; '
        'overflow: hidden; background: var(--bg-secondary);"'
    ) in home
    assert "/static/vendor/highlight/11.11.1/atom-one-dark.min.css" in home
    assert '@keyframes blink { 50% { opacity: 0; } }' in home
    assert ".hljs { background: transparent !important; padding: 0 !important; }" in home
    assert "#code-window {" not in INPUT_CSS
    assert "#code-window" not in (ROOT / "static" / "css" / "tailwind.css").read_text()
    assert "#terminal-output {" in INPUT_CSS
    assert "height: calc(5 * 0.78rem * 1.5 + 1.5rem + 1px);" in INPUT_CSS


def test_original_code_demo_assets_load_in_order(home: str) -> None:
    assets = (
        "/static/vendor/highlight/11.11.1/highlight.min.js",
        "js/code-demo/engine.js",
        "js/code-demo/registrar.js",
        "js/code-demo/demos/flask.js",
        "js/code-demo/demos/docker.js",
        "js/code-demo/demos/caddy.js",
        "js/code-demo/demos/cloudflare.js",
        "js/code-demo/demos/gunicorn.js",
        "js/code-demo/demos/git.js",
        "js/code-demo/demos/react-native.js",
        "js/code-demo/demos.js",
    )
    positions = [home.index(asset) for asset in assets]
    assert positions == sorted(positions)


def test_v1_code_demo_keeps_five_line_rolling_output() -> None:
    assert "var MAX_VISIBLE = 20;" in ENGINE_JS
    assert "var MAX_OUTPUT_LINES = 5;" in ENGINE_JS
    assert "outputLines.removeChild(outputLines.firstElementChild)" in ENGINE_JS
    assert "while (outputLines.children.length > MAX_OUTPUT_LINES)" in ENGINE_JS


def test_no_thought_cloud_or_prompt(home: str) -> None:
    for needle in (
        "mage-prompt",
        "mage-thought",
        "mage-caret",
        "I'm thinking about coding",
        "ask me about Nova",
        "&gt;_",
    ):
        assert needle not in home
    assert "mage-prompt" not in CSS and "mage-thought" not in CSS
    assert "mage-caret" not in CSS
    assert "mage-prompt" not in JS and "mage-thought" not in JS


def test_talk_button_sits_beside_contact_me(home: str) -> None:
    assert "Contact me" in home
    assert 'id="talk-to-this-guy"' in home
    assert "Talk to this guy" in home
    assert 'aria-controls="mage-chat-panel"' in home
    assert 'aria-expanded="false"' in home
    # Both live in the hero action row.
    actions = home.split('style="gap: 0.75rem;"', 1)[1].split("</div>", 1)[0]
    assert "Contact me" in actions
    assert "Talk to this guy" in actions


def test_inline_svg_character_is_on_the_page(home: str) -> None:
    assert 'class="mage-svg"' in home
    assert 'viewBox="0 0 220 240"' in home
    assert 'id="mage-hero"' in home
    assert 'class="mage mage--hero nova" id="mage-hero" data-s="typing"' in home
    # Chibi Nova parts: hair, brown eyes, calm/mad brows, smile/pout/yap,
    # typing/crossed/rant arms, desk, keyboard flashes, annoyed vein and bubble.
    for marker in (
        'class="head"',
        'class="calm"',
        'class="mad"',
        'class="eyes"',
        'class="smile"',
        'class="pout"',
        'class="yap"',
        'class="type"',
        'class="cross"',
        'class="rant"',
        'class="desk"',
        'class="keys"',
        'class="vein"',
        'class="bubble"',
        "#8c1f32",
        "#f2c4a0",
    ):
        assert marker in home
    assert home.count('<svg class="mage-svg"') == 1


def test_arrow_is_inline_and_aria_hidden(home: str) -> None:
    assert 'id="hero-arrow"' in home
    assert 'id="hero-arrow-path"' in home
    assert 'id="hero-arrow-head"' in home
    assert 'id="hero-arrow-rough"' in home
    assert "<feTurbulence" in home and "<feDisplacementMap" in home
    assert "marker-end" not in home
    assert '<svg class="hero-arrow" id="hero-arrow" aria-hidden="true"' in home


def test_chat_panel_starts_closed_and_is_accessible(home: str) -> None:
    assert 'id="mage-chat-panel" aria-label="Chat with Nova" hidden' in home
    assert 'id="mage-chat-messages" role="log" aria-live="polite"' in home
    assert 'for="mage-chat-input"' in home
    assert 'id="mage-chat-input"' in home
    assert 'id="mage-chat-form"' in home
    assert 'type="submit"' in home
    assert 'id="mage-chat-status" role="status" aria-live="polite"' in home
    assert 'id="mage-chat-note" role="status" aria-live="polite"' in home
    assert "Ask the mage" not in home and "mage-avatar" not in home


def test_chat_header_matches_code_header_and_body_is_messenger_style(home: str) -> None:
    header_style = (
        'style="display: flex; align-items: center; padding: 0.65rem 1rem; '
        'border-bottom: 1px solid var(--border);"'
    )
    assert home.count(header_style) == 2
    dots = 'style="width: 10px; height: 10px; border-radius: 50%; background: #ff5f56;"'
    assert home.count(dots) == 2
    title = (
        'style="color: var(--text-secondary); font-size: 0.78rem; '
        "font-family: 'JetBrains Mono', monospace;"
    )
    assert home.count(title) == 2
    assert 'id="mage-chat-title"' in home
    assert 'getElementById("mage-chat-title")' in JS
    assert "chatTitle.textContent = fileName.textContent" in JS
    assert 'placeholder="Message Nova..."' in home
    assert 'class="fas fa-paper-plane"' in home
    assert 'aria-label="Send message"' in home
    assert '.mage-msg--user { align-self: flex-end; border-bottom-right-radius: 5px;' in CSS
    assert 'background: var(--ui-primary); color: var(--ui-on-primary);' in CSS
    assert '.mage-msg { max-width: 78%;' in CSS
    assert '.mage-chat__input { flex: 1 1 auto; min-width: 0; height: 40px; padding: 0 1rem;' in CSS
    assert 'border-radius: 999px; background: var(--ui-surface-variant);' in CSS
    assert '.mage-chat__send { flex: 0 0 auto; display: inline-flex; align-items: center; justify-content: center;' in CSS
    assert 'width: 40px; height: 40px; padding: 0; border-radius: 50%;' in CSS
    assert ".mage-chat__head { padding: .45rem .7rem; }" not in CSS
    assert ".mage-chat__head { flex: 0 0 auto; background: transparent; }" in CSS


def test_frontend_assets_are_linked(home: str) -> None:
    assert "/static/css/mage-chat.css?v=" in home
    assert "/static/js/mage-chat.js?v=" in home


def test_mage_is_docked_inside_the_code_box_and_chat_matches_it() -> None:
    assert ".hero-stage { position: relative; width: 100%; min-width: 0; isolation: isolate; }" in CSS
    assert "height: 606px" not in CSS
    assert ".hero-stage #code-window" not in CSS
    assert ".mage-scene { position: absolute; inset: 0; z-index: 5; pointer-events: none; }" in CSS
    assert ".mage--hero { position: absolute; right: -48px; bottom: -82px;" in CSS
    assert "right: -70px; bottom: -82px;" in CSS
    assert "right: -32px; bottom: -82px;" in CSS
    assert "right: -14px; bottom: -82px;" in CSS
    assert "right: -16px; bottom: -76px;" in CSS
    assert ".mage-chat__form { padding-right: 5.5rem; }" in CSS
    assert ".mage-chat__note { padding-right: 5.5rem; }" in CSS
    assert ".hero-talk-btn { white-space: nowrap; min-width: 14rem; justify-content: center; }" in CSS
    assert ".hero-actions .hero-talk-btn { min-width: 10.25rem; }" in CSS
    assert ".mage-chat { position: absolute; inset: 0;" in CSS
    assert ".hero-stage.is-chat #code-window { visibility: hidden; height: 100%; overflow: hidden; }" in CSS
    assert ".hero-stage.is-chat .mage-scene" not in CSS
    assert ".hero-grid.is-chat .hero-arrow" not in CSS
    assert "stage.style.height = codeWindow.getBoundingClientRect().height" in JS


def test_nova_and_arrow_stay_visible_and_arrow_routes_outside_box() -> None:
    assert "var c = codeWindow.getBoundingClientRect();" in JS
    assert "grid.classList.contains(\"is-chat\")" not in JS
    assert "box.left - br.right > 24" in JS
    assert "var cornerX = box.left - 10;" in JS
    assert "var c3x = box.left + 72;" in JS
    assert "var c3y = box.bottom + 135;" in JS
    assert "var edgeX = box.right + 18;" in JS
    assert "var hugY = box.top + (ey - box.top) * 0.75;" in JS
    assert "function sketchCurve(segments, amplitude)" in JS
    assert "function sketchArrowHead(tip, tangent, amplitude)" in JS
    assert '" C"' in JS and '" L"' not in JS
    assert "arrowHead.setAttribute(\"d\"" in JS
    assert "arrow.classList.add(\"is-ready\")" in JS


def test_script_only_uses_relative_chat_route_and_safe_dom() -> None:
    assert '"/api/chat"' in JS
    assert "http://" not in JS and "https://" not in JS
    assert "innerHTML" not in JS and "insertAdjacentHTML" not in JS
    assert "textContent" in JS
    assert "createTextNode" in JS and "createElement" in JS
    assert "function appendInline(parent, text)" in JS
    assert "function renderMarkdown(parent, text)" in JS
    assert "function splitTableRow(line)" in JS
    assert "function isTableSeparator(line)" in JS
    assert "function tableAlignments(line)" in JS
    assert 'document.createElement("hr")' in JS
    assert 'document.createElement("strong")' in JS
    assert 'document.createElement("em")' in JS
    assert 'document.createElement("a")' in JS
    assert 'document.createElement("table")' in JS
    assert 'document.createElement("thead")' in JS
    assert 'document.createElement("tbody")' in JS
    assert 'document.createElement("th")' in JS
    assert 'document.createElement("td")' in JS
    assert 'document.createElement("br")' in JS
    assert "|<br\\s*\\/?>/gi" in JS
    assert 'link.target = "_blank"' in JS
    assert 'link.rel = "noopener noreferrer"' in JS
    assert "/^https?:\\/\\//i.test(url) || /^mailto:/i.test(url)" in JS
    assert "function appendMessage(role, text)" in JS
    assert "renderMarkdown(bubble, text)" in JS
    assert "createElement(tag)" in JS
    assert "https://" not in CSS and "http://" not in CSS
    for rule in (
        ".mage-msg strong { font-weight: 700; }",
        ".mage-msg em { font-style: italic; }",
        ".mage-msg ul { list-style: disc outside; }",
        ".mage-msg ol { list-style: decimal outside; }",
        ".mage-msg pre {",
        ".mage-msg code {",
        ".mage-msg a {",
        ".mage-msg__table-wrap {",
        ".mage-msg__table {",
        ".mage-msg__table th, .mage-msg__table td {",
        ".mage-msg__table th { font-weight: 700;",
        ".mage-msg hr {",
    ):
        assert rule in CSS


def test_script_handles_unconfigured_and_bounds_history() -> None:
    assert "response.status === 503 || response.status === 404" in JS
    assert "unavailable = true" in JS
    assert "MAX_TURNS = 12" in JS
    assert "MAX_MESSAGES = MAX_TURNS * 2" in JS


def test_animation_states_and_reduced_motion_are_defined() -> None:
    for state in ("typing", "annoyed", "talking"):
        assert f'data-s="{state}"' in CSS
    for keyframe in (
        "nova-tap", "nova-nod", "nova-flash", "nova-blink", "nova-throb",
        "nova-sigh", "nova-side", "nova-yap", "nova-shake", "nova-wave",
    ):
        assert f"@keyframes {keyframe}" in CSS
    assert "prefers-reduced-motion: reduce" in CSS
    assert ".nova *" in CSS
    assert "var(--ui-surface)" in CSS and "var(--ui-primary)" in CSS


def test_talk_button_toggles_nvm_label_and_returns_to_typing(home: str) -> None:
    assert 'id="talk-to-this-guy-label">Talk to this guy</span>' in home
    assert 'setAttribute("data-s", state)' in JS
    assert 'TALK_LABEL = "Talk to this guy"' in JS
    assert 'DISMISS_LABEL = "Nvm, get back to work"' in JS
    assert 'function setTalkLabel(text)' in JS
    assert 'talkLabel.textContent = text' in JS
    assert 'function closeChat()' in JS
    assert 'setTalkLabel(TALK_LABEL)' in JS
    assert 'setTalkLabel(DISMISS_LABEL)' in JS
    assert 'talkBtn.setAttribute("aria-expanded", "true")' in JS
    assert 'talkBtn.setAttribute("aria-expanded", "false")' in JS
    assert 'mageHero.addEventListener("click"' in JS
    assert 'closeChat();\n    setMageState("typing");' in JS
    assert 'if (opened) {\n      closeChat();\n      setMageState("typing");' in JS
    assert 'setMageState(opened ? "annoyed" : "typing")' in JS
    assert "mage-say" not in home and "mage-say" not in CSS and "mage-say" not in JS
    assert 'say("Nvm, get back to work")' not in JS
    assert "say(" not in JS
    assert "pokeTimer" not in JS
    assert "avatar" not in JS and "avatar" not in CSS
