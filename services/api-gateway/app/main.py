from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from app.core.config import settings
from app.core.security import JWTMiddleware
from app.routes import health, proxy, auth


@asynccontextmanager
async def lifespan(app: FastAPI):
    if settings.jwt_enabled and settings.jwt_secret.startswith("CHANGE_ME"):
        raise RuntimeError("JWT activé avec la clé par défaut : définissez JWT_SECRET.")
    yield
    await proxy.close_client()


app = FastAPI(
    title="MediConnect API Gateway",
    description="Point d'entrée unique vers les microservices MediConnect.",
    version="1.0.0",
    lifespan=lifespan,
)

# ORDRE IMPORTANT : le dernier middleware ajouté s'exécute en premier.
# Le CORS doit être le plus externe : il répond au preflight et ajoute
# ses en-têtes même aux réponses 401/403.
app.add_middleware(JWTMiddleware)
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(health.router, tags=["Health"])
app.include_router(auth.router)
app.include_router(proxy.router, prefix="/api", tags=["Gateway"])


@app.get("/", include_in_schema=False)
async def root():
    return {
        "service": "MediConnect API Gateway",
        "status": "running",
        "docs": "/docs",
        "health": "/health",
    }