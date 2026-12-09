"""API v1 router aggregator."""
from fastapi import APIRouter

from app.api.v1.endpoints import auth, documents, projects, requirements, traceability
from app.api.v1.endpoints import ai_status

api_router = APIRouter(prefix="/api")

api_router.include_router(auth.router)
api_router.include_router(ai_status.router)
api_router.include_router(projects.router)
api_router.include_router(requirements.router)
api_router.include_router(documents.router)
api_router.include_router(traceability.router)
