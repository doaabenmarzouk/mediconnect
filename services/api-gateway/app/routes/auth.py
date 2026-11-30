from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, HTTPException
from jose import jwt
from pydantic import BaseModel

from app.core.config import settings
from app.core.users import authenticate

router = APIRouter(prefix="/auth", tags=["Authentification"])

TOKEN_TTL_MINUTES = 480  # 8 heures


class LoginRequest(BaseModel):
    username: str
    password: str


@router.post("/login")
def login(body: LoginRequest):
    user = authenticate(body.username, body.password)
    if not user:
        raise HTTPException(status_code=401, detail="Identifiant ou mot de passe incorrect.")

    now = datetime.now(timezone.utc)
    claims = {
        "sub": user["username"],
        settings.jwt_role_claim: user["role"],
        "name": user["name"],
        "patient_id": user.get("patient_id"),
        "medecin_id": user.get("medecin_id"),
        "iat": now,
        "exp": now + timedelta(minutes=TOKEN_TTL_MINUTES),
    }
    token = jwt.encode(claims, settings.jwt_secret, algorithm=settings.jwt_algorithm)

    return {
        "access_token": token,
        "token_type": "bearer",
        "expires_in": TOKEN_TTL_MINUTES * 60,
        "user": {
            "username": user["username"],
            "name": user["name"],
            "initials": user["initials"],
            "role": user["role"],
            "title": user["title"],
            "patientId": user.get("patient_id"),
            "medecinId": user.get("medecin_id"),
        },
    }