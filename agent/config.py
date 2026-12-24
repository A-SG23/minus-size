"""Settings for the Miss Minus agent.

Every secret is a SecretStr, so an accidental log line or traceback prints
``**********`` instead of the value. The service-role key in particular bypasses
Row Level Security on every table, including ``user_profiles`` and
``eval_cases``, so it must never reach the browser or a log.

Model IDs are pinned deliberately. Google's own guidance is that production apps
name a specific stable model rather than a ``-latest`` alias, and the 2.5 family
was deprecated on 2026-12-01 and now routes elsewhere.
"""

from __future__ import annotations

from functools import lru_cache

from pydantic import Field, SecretStr, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

# --------------------------------------------------------------------------
# Models. Verified against Google's docs on 2026-12-16.

#: Chat, explanation and routing. Labelled Stable. The engine does the maths, so
#: a flash tier is enough; the model only picks among engine-ranked sizes.
#:
#: Measured on the recommend hop on 2026-12-21, same prompt and context:
#:
#:     gemini-3.8-flash, default thinking     264.9s   22 / medium / 3 reasons
#:     gemini-3.8-flash, thinking_budget=0     45.3s   22 / medium / 3 reasons
#:     gemini-3.5-flash-lite                    6.4s   22 / medium / 2 reasons
#:
#: Same size and same confidence at a fortieth of the latency, so flash-lite is
#: the default. The size is the engine's to choose and the allow-list enforces
#: it; what a bigger model buys here is phrasing, and 4 minutes is not a price
#: worth paying for phrasing. Override with CHAT_MODEL to compare.
DEFAULT_CHAT_MODEL = "gemini-3.5-flash-lite"

#: Request parsing (R1). The PRD asks for a cheaper model on this hop.
PARSE_MODEL = "gemini-3.5-flash-lite"

#: Embeddings. Does NOT accept a ``task_type``; the task goes in the prompt text.
EMBED_MODEL = "gemini-embedding-2"

#: Not the model's 3072 default: pgvector cannot build an HNSW index on a
#: ``vector`` column above 2000 dimensions. 1536 is a Google-recommended output
#: size and this model auto-normalizes truncated vectors.
#:
#: Changing this is not a config tweak — embedding spaces are incompatible
#: across models and sizes, so it means re-embedding the whole corpus.
EMBED_DIM = 1536

#: Hard ceiling on clarifying questions (R5).
MAX_CLARIFYING_QUESTIONS = 2

#: The three-word fabric_stretch enum in the eval CSV, in inches of waistband
#: give. Pinned here so the CSV and the engine cannot drift apart silently.
#: ``None`` means "no override" — defer to the brand's own ``stretchIn``.
FABRIC_STRETCH_IN: dict[str, float] = {"none": 0.0, "some": 1.0, "high": 1.5}


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
        # `model_` is a Pydantic-reserved prefix; our field names avoid it.
        protected_namespaces=(),
    )

    # -- Google ------------------------------------------------------------
    google_api_key: SecretStr = Field(..., alias="GOOGLE_API_KEY")

    #: Overridable so a slower, wordier model can be compared against the
    #: default without an edit. The engine picks the size either way.
    chat_model: str = Field(DEFAULT_CHAT_MODEL, alias="CHAT_MODEL")

    #: Thinking tokens for the chat model. 0 disables extended thinking, which
    #: on gemini-3.8-flash cut the recommend hop from 265s to 45s with an
    #: identical answer. None leaves the model's own default alone, which is
    #: required for flash-lite: it rejects the parameter outright with a 400.
    chat_thinking_budget: int | None = Field(None, alias="CHAT_THINKING_BUDGET")

    # -- Supabase ----------------------------------------------------------
    supabase_url: str = Field(..., alias="SUPABASE_URL")
    #: Server-side only. Bypasses RLS on every table.
    supabase_service_role_key: SecretStr = Field(..., alias="SUPABASE_SERVICE_ROLE_KEY")
    #: Safe to expose to a browser; subject to RLS.
    supabase_anon_key: SecretStr | None = Field(None, alias="SUPABASE_ANON_KEY")

    #: Direct Postgres URL for the LangGraph checkpointer. Supabase's pooler
    #: hostnames contain "pooler"; see the validator below.
    database_url: SecretStr = Field(..., alias="DATABASE_URL")

    # -- The TypeScript sizing engine (plan section 2) ----------------------
    #: Base URL of the deployed Vercel app, e.g. https://minus-size.vercel.app
    #: The engine lives at ``{engine_base_url}/api/engine``.
    engine_base_url: str = Field(..., alias="ENGINE_BASE_URL")
    engine_timeout_s: float = Field(10.0, alias="ENGINE_TIMEOUT_S")

    # -- Service -----------------------------------------------------------
    port: int = Field(8000, alias="PORT")
    log_level: str = Field("INFO", alias="LOG_LEVEL")
    #: Origins allowed to call the agent. The deployed frontend, and localhost
    #: for development. Never "*": these endpoints read body measurements.
    cors_origins: str = Field("http://localhost:5173", alias="CORS_ORIGINS")
    #: POSTs to /chat and /feedback answered per hour, across every caller. A
    #: public URL takes requests from scripts as well as from the site, and each
    #: one spends the Google key. See agent/ratelimit.py.
    rate_limit_per_hour: int = Field(120, alias="RATE_LIMIT_PER_HOUR", ge=1)

    #: Tracing is opt-in: it is enabled only when this is set (R10).
    langsmith_api_key: SecretStr | None = Field(None, alias="LANGSMITH_API_KEY")
    langsmith_project: str = Field("miss-minus", alias="LANGSMITH_PROJECT")

    @field_validator("supabase_anon_key", "langsmith_api_key", mode="before")
    @classmethod
    def _blank_is_unset(cls, v: object) -> object:
        """An empty optional secret means "not set", not "set to nothing".

        .env.example ships `LANGSMITH_API_KEY=` with no value. An empty string
        is not None, so without this the agent reported tracing as enabled and
        would have tried to trace with no credential.
        """
        if isinstance(v, str) and not v.strip():
            return None
        return v

    @field_validator("engine_base_url", "supabase_url")
    @classmethod
    def _no_trailing_slash(cls, v: str) -> str:
        if not v.startswith(("http://", "https://")):
            raise ValueError("must start with http:// or https://")
        return v.rstrip("/")

    @field_validator("cors_origins")
    @classmethod
    def _reject_wildcard(cls, v: str) -> str:
        if "*" in v:
            raise ValueError(
                "CORS_ORIGINS must not contain '*': these endpoints carry body measurements"
            )
        return v

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]

    @property
    def engine_url(self) -> str:
        return f"{self.engine_base_url}/api/engine"

    @property
    def tracing_enabled(self) -> bool:
        return self.langsmith_api_key is not None

    @property
    def connection_mode(self) -> str:
        """Which of Supabase's three Postgres endpoints DATABASE_URL points at.

        The three differ in ways that matter to the checkpointer:

        ``direct``       db.<ref>.supabase.co:5432 — IPv6 only, unless the
                         project buys the IPv4 add-on. Prepared statements fine.
        ``session``      <region>.pooler.supabase.com:5432 — reachable over
                         IPv4, and Supavisor's session mode supports prepared
                         statements in full. The right default for us.
        ``transaction``  <region>.pooler.supabase.com:6543 — IPv4, but cannot
                         run prepared statements, which psycopg uses by default.

        Keying on the hostname alone would be wrong: session and transaction
        mode share a hostname and differ only by port.
        """
        url = self.database_url.get_secret_value()
        if "pooler" not in url:
            return "direct"
        return "transaction" if ":6543" in url else "session"

    @property
    def prepare_threshold(self) -> int | None:
        """What to pass psycopg as ``prepare_threshold``.

        ``None`` disables prepared statements entirely, which transaction mode
        requires. The other two modes support them, so they keep the default.
        """
        return None if self.connection_mode == "transaction" else 5


@lru_cache
def get_settings() -> Settings:
    """Cached so the env is validated once per process, at first use."""
    return Settings()  # type: ignore[call-arg]
