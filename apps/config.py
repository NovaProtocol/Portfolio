from __future__ import annotations

from functools import lru_cache

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict

DEFAULT_CHATBOT_SYSTEM_PROMPT = (
    "You are the assistant on this personal portfolio website. "
    "Answer questions about the owner's projects, skills and experience "
    "concisely, accurately and in a friendly tone. "
    "If you do not know something, say so instead of guessing."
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
