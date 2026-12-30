"""The hero mage and chat panel.

What a server test can see: the hero no longer renders the old typing code box,
the Talk button and inline character are on the page, the chat panel starts
closed and carries its accessibility labels/live regions, and the script only
talks to the relative /api/chat route and inserts replies as text. The
interaction itself is driven in a real browser (headless screenshots).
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


@pytest.fixture()
def client():
    with TestClient(create_app()) as client:
        yield client


@pytest.fixture()
def home(client) -> str:
    resp = client.get("/")
    assert resp.status_code == 200
    return resp.text


def test_hero_replaces_the_typing_code_box(home: str) -> None:
    assert 'id="code-window"' not in home
    assert 'id="typed-code"' not in home
    assert "code-demo/engine.js" not in home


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
    assert 'viewBox="0 0 240 334"' in home
    assert 'id="mage-hero"' in home
    assert 'data-state="idle"' in home
    # Parts called out by the spec: hair, brown eyes, smile/talk/annoyed mouth,
    # crimson collar, tie, medallion, black shoes.
    for marker in (
        'class="mage-head"',
        'class="mage-brows--idle"',
        'class="mage-brows--annoyed"',
        'class="mage-eyes--idle"',
        'class="mage-eyes--annoyed"',
        'class="mage-mouth--smile"',
        'class="mage-mouth--annoyed"',
        'class="mage-mouth--talk"',
        'mage-arm--left',
        'mage-arm--right',
        'class="mage-shoes"',
        'class="mage-medallion"',
        "#7e1626",
        "#7d8a3a",
    ):
        assert marker in home
    assert home.count("<svg class=\"mage-svg\"") == 1


def test_arrow_is_inline_and_aria_hidden(home: str) -> None:
    assert 'id="hero-arrow"' in home
    assert 'id="hero-arrow-path"' in home
    assert '<svg class="hero-arrow" id="hero-arrow" aria-hidden="true"' in home


def test_chat_panel_starts_closed_and_is_accessible(home: str) -> None:
    assert 'id="mage-chat-panel" aria-label="Chat with Nova\'s mage" hidden' in home
    assert 'id="mage-chat-messages" role="log" aria-live="polite"' in home
    assert 'for="mage-chat-input"' in home
    assert 'id="mage-chat-input"' in home
    assert 'id="mage-chat-form"' in home
    assert 'type="submit"' in home
    assert 'id="mage-chat-status" role="status" aria-live="polite"' in home
    assert 'id="mage-chat-note" role="status" aria-live="polite"' in home


def test_frontend_assets_are_linked(home: str) -> None:
    assert "/static/css/mage-chat.css?v=" in home
    assert "/static/js/mage-chat.js?v=" in home


def test_script_only_uses_relative_chat_route_and_plain_text() -> None:
    assert '"/api/chat"' in JS
    assert "http://" not in JS and "https://" not in JS
    assert "innerHTML" not in JS
    assert "textContent" in JS
    assert "createTextNode" in JS
    assert "https://" not in CSS and "http://" not in CSS


def test_script_handles_unconfigured_and_bounds_history() -> None:
    assert "response.status === 503 || response.status === 404" in JS
    assert "unavailable = true" in JS
    assert "MAX_TURNS = 12" in JS
    assert "MAX_MESSAGES = MAX_TURNS * 2" in JS


def test_animation_states_and_reduced_motion_are_defined() -> None:
    for state in ("idle", "annoyed", "talking"):
        assert f'data-state="{state}"' in CSS
    assert "@keyframes mage-tap" in CSS
    assert "@keyframes mage-blink" in CSS
    assert "@keyframes mage-bob" in CSS
    assert "@keyframes mage-talk-mouth" in CSS
    assert "prefers-reduced-motion: reduce" in CSS
    assert "var(--ui-surface)" in CSS and "var(--ui-primary)" in CSS
