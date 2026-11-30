from fastapi import APIRouter
from app.core.config import settings

router = APIRouter()

@router.get("/health")
async def health():
    return {
        "status": "healthy",
        "service": settings.gateway_name,
        "dependencies": {
            "soap": settings.soap_url,
            "rest": settings.rest_url,
            "graphql": settings.graphql_url,
            "orchestrator": settings.orchestrator_url,
        },
    }
