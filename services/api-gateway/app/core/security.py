import logging

from jose import JWTError, jwt
from starlette.middleware.base import BaseHTTPMiddleware
from starlette.requests import Request
from starlette.responses import JSONResponse

from app.core.config import settings

logger = logging.getLogger("gateway.security")

# Routes accessibles sans authentification
PUBLIC_PATHS = {
    "/",
    "/health",
    "/docs",
    "/openapi.json",
    "/redoc",
    "/auth/login",
}

REST = "/api/rest/api/v1"


def is_public_path(path: str) -> bool:
    return (
        path in PUBLIC_PATHS
        or path.startswith("/docs/")
        or path.startswith("/redoc/")
    )


def is_authorized(payload: dict, method: str, path: str) -> bool:
    """Règles d'accès par rôle (appliquées côté serveur)."""
    role = payload.get(settings.jwt_role_claim)
    path = path.rstrip("/")

    # Médecin et administrateur : accès à tous les services
    if role in ("medecin", "admin"):
        return True

    # Patient : uniquement le portail REST, et seulement SES données personnelles
    if role == "patient":
        pid = payload.get("patient_id")
        if not pid:
            return False
        if path in (f"{REST}/patients/{pid}", f"{REST}/patients/{pid}/ordonnances"):
            return True
        if path == f"{REST}/rendez-vous/urgence":
            return False  # réservé au personnel soignant
        return any(
            path == f"{REST}/{p}" or path.startswith(f"{REST}/{p}/")
            for p in ("rendez-vous", "medecins", "creneaux", "sante")
        )

    return False


def _deny(status: int, detail: str) -> JSONResponse:
    return JSONResponse(
        status_code=status,
        content={"detail": detail},
        headers={"WWW-Authenticate": "Bearer"} if status == 401 else None,
    )


class JWTMiddleware(BaseHTTPMiddleware):

    async def dispatch(self, request: Request, call_next):

        if not settings.jwt_enabled:
            return await call_next(request)

        # Le preflight CORS ne porte jamais de token
        if request.method == "OPTIONS":
            return await call_next(request)

        if is_public_path(request.url.path):
            return await call_next(request)

        auth_header = request.headers.get("Authorization", "")
        if not auth_header.startswith("Bearer "):
            return _deny(401, "Authorization Bearer token missing.")

        token = auth_header[7:].strip()
        if not token:
            return _deny(401, "Empty Bearer token.")

        try:
            payload = jwt.decode(
                token,
                settings.jwt_secret,
                algorithms=[settings.jwt_algorithm],
                options={"verify_signature": True, "verify_exp": True, "verify_aud": False},
            )
            request.state.jwt_payload = payload
        except JWTError as exc:
            logger.warning("JWT validation failed: %s", exc)
            return _deny(401, "Invalid or expired JWT token.")

        if not is_authorized(payload, request.method, request.url.path):
            logger.warning("Accès refusé : %s %s (rôle=%s)", request.method, request.url.path,
                           payload.get(settings.jwt_role_claim))
            return _deny(403, "Accès refusé pour votre rôle.")

        return await call_next(request)