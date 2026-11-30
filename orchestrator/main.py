import threading
import time
import uuid
from contextlib import asynccontextmanager
from typing import Optional

from fastapi import FastAPI, HTTPException, Query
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
                store.add(alerte)  # <-- conservée pour le tableau de bord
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


@app.get("/api/v1/sante", tags=["Technique"])
def sante():
    return {"service": "orchestrateur", "ecoute_grpc": ecoute}


@app.get("/api/v1/alertes", tags=["Alertes"])
def alertes(
    limit: int = Query(50, ge=1, le=300),
    patient_id: Optional[str] = Query(None, pattern=r"^[0-9]{8}$"),
):
    """Dernières alertes reçues des capteurs, de la plus récente à la plus ancienne."""
    return store.latest(limit, patient_id)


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
@app.get("/api/v1/mesures", tags=["Alertes"])
def mesures(ids: str = Query(..., description="Identifiants patients séparés par des virgules")):
    """Dernière mesure connue de chaque patient demandé."""
    resultat = []
    for pid in [i.strip() for i in ids.split(",") if i.strip()][:20]:
        m = grpc_client.derniere_mesure(pid)
        if m:
            resultat.append(m)
    return resultat