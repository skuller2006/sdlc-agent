"""FastAPI application entry point."""
from __future__ import annotations

import logging
import os
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy import select, text

from app.api.v1 import api_router
from app.config import settings
from app.database import AsyncSessionLocal, Base, engine
from app.models import User, UserRole
from app.utils.security import hash_password

logging.basicConfig(level=settings.LOG_LEVEL)
logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(app: FastAPI):
    logger.info("Initializing SDLC database tables...")
    try:
        async with engine.begin() as conn:
            if settings.APP_ENV.lower() != "production":
                await conn.run_sync(Base.metadata.create_all)
            await conn.execute(text("SELECT 1"))
        logger.info("Database schema initialized successfully.")

        # Seed default demo administrator if database has no users
        async with AsyncSessionLocal() as session:
            res = await session.execute(select(User))
            if settings.SEED_DEMO_ADMIN and not res.scalars().first():
                demo_user = User(
                    email="admin@sdlcagent.com",
                    username="admin",
                    full_name="SDLC Administrator",
                    hashed_password=hash_password("Password123!"),
                    role=UserRole.ADMIN,
                    is_active=True,
                )
                session.add(demo_user)
                await session.commit()
                logger.info("Demo administrator seeded")
    except Exception as e:
        logger.exception("Database initialization failed")
        raise

    os.makedirs(settings.UPLOAD_DIR, exist_ok=True)
    yield


app = FastAPI(
    title="AI-Powered SDLC Specification Agent",
    description=(
        "An intelligent platform that transforms project requirements into "
        "structured business and technical specification documents."
    ),
    version="1.0.0",
    docs_url="/api/docs",
    redoc_url="/api/redoc",
    openapi_url="/api/openapi.json",
    lifespan=lifespan,
)

# CORS
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Routes
app.include_router(api_router)


@app.get("/", tags=["health"])
async def root():
    return {
        "service": "SDLC Specification Agent API",
        "version": "1.0.0",
        "status": "running",
        "ai_mode": "mock" if settings.ai_mock_mode else "live",
        "docs": "/api/docs",
    }


@app.get("/health", tags=["health"])
async def health():
    return {"status": "ok"}


@app.get("/ready", tags=["health"])
async def ready():
    try:
        async with engine.connect() as conn:
            await conn.execute(text("SELECT 1"))
        return {"status": "ready"}
    except Exception:
        return JSONResponse(status_code=503, content={"status": "unavailable"})
