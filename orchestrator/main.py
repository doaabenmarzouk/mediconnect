import datetime as dt
import threading
import time
import uuid
from contextlib import asynccontextmanager
from typing import Optional

from fastapi import FastAPI, HTTPException, Path, Query
from pydantic import BaseModel, Field

from alert_store import store
from clients.grpc_client import GrpcClient
from workflow import Orchestrateur

orchestrateur = Orchestrateur()
grpc_client = GrpcClient()
ecoute = {"statut": "demarrage", "derniere_erreur": None}


def boucle_ecoute():
    """Écoute les alertes gRPC en continu et se reconnecte si le service tombe."""
    while True:
        try:
            ecoute["statut"] = "en_ecoute"
            for alerte in grpc_client.suivre_alertes():
                store.add(alerte)  # conservée pour le tableau de bord
                lance = orchestrateur.recevoir_alerte(alerte)
                print(f"[gRPC] {alerte['niveau']} patient {alerte['patient_id']} : "
                      f"{'workflow lancé' if lance else 'ignorée'}")
        except Exception as exc:
            ecoute["statut"] = "deconnecte"
            ecoute["derniere_erreur"] = type(exc).__name__
        time.sleep(3)


@asynccontextmanager
async def lifespan(app: FastAPI):
    threading.Thread(target=boucle_ecoute, daemon=True).start()
    yield


app = FastAPI(
    title="MediConnect - Orchestrateur",
    description="Workflow de prise en charge d'une alerte médicale : gRPC, SOAP, REST, GraphQL.",
    version="1.0.0",
    lifespan=lifespan,
)


class DeclenchementRequest(BaseModel):
    patient_id: str = Field(pattern=r"^[0-9]{8}$", examples=["12345678"])
    message: str = Field(default="Tachycardie sévère : 158 bpm", min_length=3)
    niveau: str = Field(default="CRITIQUE", pattern="^(CRITIQUE|AVERTISSEMENT)$")


class VerificationRequest(BaseModel):
    patient_id: str = Field(pattern=r"^[0-9]{8}$", examples=["12345678"])
    code_acte: str = Field(default="C", pattern=r"^[A-Z]{1,3}[0-9]{0,3}$", examples=["C", "K50"])


# ---------- Technique ----------

@app.get("/api/v1/sante", tags=["Technique"])
def sante():
    return {"service": "orchestrateur", "ecoute_grpc": ecoute}


# ---------- Alertes et mesures du capteur ----------

@app.get("/api/v1/alertes", tags=["Alertes"])
def alertes(
    limit: int = Query(50, ge=1, le=300),
    patient_id: Optional[str] = Query(None, pattern=r"^[0-9]{8}$"),
):
    """Dernières alertes reçues des capteurs, de la plus récente à la plus ancienne."""
    return store.latest(limit, patient_id)


@app.get("/api/v1/mesures", tags=["Alertes"])
@app.get("/api/v1/measures", tags=["Alertes"], include_in_schema=False)   # alias utilisé par le frontend
def mesures(ids: str = Query(..., description="Identifiants patients séparés par des virgules")):
    """Dernière mesure connue de chaque patient demandé (via gRPC).
    Un patient sans mesure, ou un service gRPC arrêté, n'empêche pas de répondre pour les autres."""
    resultat = []
    for pid in [i.strip() for i in ids.split(",") if i.strip()][:20]:
        try:
            m = grpc_client.derniere_mesure(pid)
        except Exception:
            continue
        if m:
            resultat.append(m)
    return resultat


# ---------- Workflows ----------

@app.post("/api/v1/workflows/declencher", status_code=201, tags=["Workflows"])
def declencher(demande: DeclenchementRequest):
    """Lance le workflow à la main (sans capteur), en ignorant la déduplication."""
    alerte = {"alerte_id": uuid.uuid4().hex[:8], "patient_id": demande.patient_id,
              "type": "MANUEL", "niveau": demande.niveau, "message": demande.message,
              "horodatage": int(time.time() * 1000)}
    store.add(alerte)
    return orchestrateur.executer(alerte)


@app.get("/api/v1/workflows", tags=["Workflows"])
def lister():
    """Historique des workflows, du plus récent au plus ancien."""
    return orchestrateur.historique()


@app.get("/api/v1/workflows/{run_id}", tags=["Workflows"])
def detail(run_id: str):
    run = orchestrateur.lire(run_id)
    if run is None:
        raise HTTPException(status_code=404, detail="Workflow introuvable")
    return run


# ---------- Assurance (SOAP) : le navigateur ne parle pas SOAP, l'orchestrateur sert d'interface ----------

VERIFICATIONS: dict[str, dict] = {}     # dernière vérification manuelle de chaque patient


@app.post("/api/v1/assurance/verifier", tags=["Assurance (SOAP)"])
def verifier_droits(demande: VerificationRequest):
    """Vérifie les droits CNAM d'un patient pour un acte (opération SOAP VerifierDroitsCNAM)."""
    try:
        droits = orchestrateur._soap().verifier_droits(demande.patient_id, demande.code_acte)
    except Exception as exc:
        print(f"[SOAP] verifier_droits en échec : {type(exc).__name__}: {exc}")
        raise HTTPException(status_code=503, detail="Service d'assurance (SOAP) indisponible.")
    resultat = {
        "patient_id": demande.patient_id,
        "code_acte": demande.code_acte,
        **droits,
        "verifie_le": dt.datetime.now().isoformat(timespec="seconds"),
    }
    VERIFICATIONS[demande.patient_id] = resultat
    return resultat


@app.get("/api/v1/assurance/verifications", tags=["Assurance (SOAP)"])
def verifications():
    """Dernière vérification manuelle de chaque patient."""
    return list(VERIFICATIONS.values())


@app.get("/api/v1/assurance/historique/{patient_id}", tags=["Assurance (SOAP)"])
def historique(patient_id: str = Path(pattern=r"^[0-9]{8}$")):
    """Historique médical certifié (opération SOAP ConsulterHistorique)."""
    try:
        return orchestrateur._soap().consulter_historique(patient_id)
    except Exception as exc:
        print(f"[SOAP] consulter_historique en échec : {type(exc).__name__}: {exc}")
        raise HTTPException(status_code=503, detail="Service d'assurance (SOAP) indisponible.")