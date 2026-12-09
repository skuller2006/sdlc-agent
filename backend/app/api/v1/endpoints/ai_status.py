"""Authenticated, non-generating provider connectivity check."""
import asyncio

from fastapi import APIRouter, Depends

from app.agents import provider
from app.config import settings
from app.utils.deps import get_current_user

router = APIRouter(tags=["AI"])


@router.get("/ai/status")
async def ai_status(user=Depends(get_current_user)):
    if settings.ai_mock_mode:
        return {"status": "mock", "model": None}
    if provider._openai_client is None:
        return {"status": "unavailable", "model": settings.OPENAI_MODEL}
    try:
        models = await asyncio.wait_for(provider._openai_client.models.list(), timeout=5)
        available = any(model.id == settings.OPENAI_MODEL for model in models.data)
        return {"status": "connected" if available else "model_unavailable", "model": settings.OPENAI_MODEL}
    except Exception:
        return {"status": "unavailable", "model": settings.OPENAI_MODEL}
