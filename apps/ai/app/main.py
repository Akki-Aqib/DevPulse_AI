from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
import structlog

from app.core.config import settings
from app.core.logging import configure_logging
from app.routers import health, query, index, graph

configure_logging()
log = structlog.get_logger()


@asynccontextmanager
async def lifespan(app: FastAPI):
    log.info("devpulse_ai_starting", environment=settings.ENVIRONMENT)
    yield
    log.info("devpulse_ai_shutting_down")


app = FastAPI(
    title="DevPulse AI Service",
    description="RAG pipeline and LLM orchestration for code intelligence",
    version="0.1.0",
    docs_url="/docs" if settings.ENVIRONMENT == "development" else None,
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[settings.API_URL],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(health.router, prefix="/health", tags=["health"])
app.include_router(query.router, prefix="/query", tags=["query"])
app.include_router(index.router, prefix="/index", tags=["index"])
app.include_router(graph.router, prefix="/graph", tags=["graph"])