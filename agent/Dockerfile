# Miss Minus agent: FastAPI + LangGraph.
#
# A container rather than serverless, per docs/miss-minus-phase-0-plan.md §3:
# the LangGraph Postgres checkpointer wants durable connections, and a cold
# start would land on the first request a user is actually waiting on.
#
# Build context is the REPO ROOT, not agent/, so that requirements.lock.txt
# resolves:  docker build -f agent/Dockerfile .

FROM python:3.12-slim

ENV PYTHONUNBUFFERED=1 \
    PYTHONDONTWRITEBYTECODE=1 \
    PIP_NO_CACHE_DIR=1

WORKDIR /app

# Dependencies first, so a code change does not re-resolve the environment.
COPY agent/requirements.lock.txt ./agent/requirements.lock.txt
RUN pip install --no-cache-dir -r agent/requirements.lock.txt

COPY agent ./agent

# Non-root: this process holds the service-role key.
RUN useradd --create-home --uid 10001 missminus && chown -R missminus /app
USER missminus

# Railway and Render both inject PORT; the default matches .env.example.
ENV PORT=8000
EXPOSE 8000

# Phase 3 adds agent/main.py. Until then this image builds and installs but has
# no app to serve, which is why there is no deploy step in Phase 1.
CMD ["sh", "-c", "uvicorn agent.main:app --host 0.0.0.0 --port ${PORT:-8000}"]
