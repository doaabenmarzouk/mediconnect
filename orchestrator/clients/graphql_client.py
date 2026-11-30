import os

import httpx

GRAPHQL_URL = os.getenv("GRAPHQL_URL", "http://127.0.0.1:8083/graphql")

MUTATION_FICHE = """
mutation($input: FicheInput!) {
  creerFicheIntervention(input: $input) {
    id
    statut
    creeeLe
    patient { nom prenom risque }
  }
}
"""


class GraphQLClient:
    def __init__(self, url: str = GRAPHQL_URL, timeout: float = 5.0):
        self.url = url
        self.http = httpx.Client(timeout=timeout)

    def _executer(self, requete: str, variables: dict) -> dict:
        reponse = self.http.post(self.url, json={"query": requete, "variables": variables})
        reponse.raise_for_status()
        corps = reponse.json()
        if corps.get("errors"):   # GraphQL répond 200 même en cas d'erreur
            raise RuntimeError(corps["errors"][0]["message"])
        return corps["data"]

    def creer_fiche(self, patient_id: str, alerte: str, medecin: str, rendez_vous_id: int,
                    arrivee_minutes: int, droits_ouverts: bool, taux: int) -> dict:
        """Appelle la mutation creerFicheIntervention."""
        donnees = self._executer(MUTATION_FICHE, {"input": {
            "patientId": patient_id,
            "alerteDeclenchante": alerte,
            "medecin": medecin,
            "rendezVousId": rendez_vous_id,
            "arriveeEstimeeMinutes": arrivee_minutes,
            "droitsOuverts": droits_ouverts,
            "tauxRemboursement": taux,
        }})
        return donnees["creerFicheIntervention"]