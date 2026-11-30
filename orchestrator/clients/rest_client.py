import os

import httpx

REST_URL = os.getenv("REST_URL", "http://127.0.0.1:8082/api/v1")


class RestClient:
    def __init__(self, base_url: str = REST_URL, timeout: float = 5.0):
        self.http = httpx.Client(base_url=base_url, timeout=timeout)

    def reserver_urgence(self, patient_id: str, motif: str, niveau: str = "CRITIQUE") -> dict:
        """Appelle POST /rendez-vous/urgence."""
        reponse = self.http.post("/rendez-vous/urgence", json={
            "patient_id": patient_id,
            "motif": motif,
            "niveau": niveau,
        })
        reponse.raise_for_status()   # lève une exception si 4xx ou 5xx
        return reponse.json()

    def annuler_rendez_vous(self, rendez_vous_id: int) -> None:
        """Compensation : annule un rendez-vous déjà créé."""
        self.http.delete(f"/rendez-vous/{rendez_vous_id}").raise_for_status()