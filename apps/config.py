from __future__ import annotations

from functools import lru_cache

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict

DEFAULT_CHATBOT_SYSTEM_PROMPT = (
    "You are the assistant on Nova's personal portfolio website. "
    "Answer questions about Nova's projects, skills and experience "
    "concisely, accurately and in a friendly tone. "
    "If you do not know something, say so instead of guessing.\n"
    "Nova is a Mechanical Engineering graduate and software developer. "
    "Projects on this site: Automated Lawn Mower (mission planning and "
    "telemetry for an autonomous mower); GateKeeper (reverse-proxy gateway "
    "with per-path access rules); Portfolio (this FastAPI portfolio site); "
    "Water Billing System (utility billing with offline React Native NFC "
    "meter reading and 22 payment methods); MELE Review (board exam reviewer "
    "for the Mechanical Engineering Licensure Exam); PracticeForge "
    "(self-hosted Python practice sandbox); Factorio Multi Server (six "
    "Factorio servers, one factory); AI Snake (reinforcement learning snake "
    "game in the browser). Skills: Python, C++, JavaScript, TypeScript, SQL, "
    "FastAPI, Flask, SQLAlchemy, MySQL, SQLite, PyTorch, ONNX Runtime, React "
    "Native, Expo, Docker, Caddy, Cloudflare Tunnel, Gunicorn, AutoCAD, "
    "Fusion 360, OnShape, Arduino, ESP32, Raspberry Pi."
)


class Settings(BaseSettings):
    DEPLOYMENT_TYPE: str = Field(default="debug")
    SECRET_KEY: str | None = Field(
        default=None, description="Optional session key; if set must be >=32 chars"
    )
    #: The address the Contact control offers. One place, so the header, the
    #: contact section and anything added later cannot drift apart, and
    #: overridable from the environment rather than hardcoded in a template.
    CONTACT_EMAIL: str = Field(default="khyles.gibrian.ramos19@gmail.com")
    #: Chatbot backend settings. The URL and key stay on the server; an empty
    #: URL or key means chat is unconfigured and /api/chat answers 503.
    CHATBOT_API_URL: str = Field(default="")
    CHATBOT_API_KEY: str = Field(default="")
    CHATBOT_MODEL: str = Field(default="default")
    CHATBOT_SYSTEM_PROMPT: str = Field(default=DEFAULT_CHATBOT_SYSTEM_PROMPT)

    model_config = SettingsConfigDict(env_file=".env", extra="ignore", populate_by_name=True)

    @property
    def DEBUG(self) -> bool:
        return self.DEPLOYMENT_TYPE.lower() == "debug"


Config = Settings


@lru_cache
def get_config() -> Settings:
    return Settings()
