import datetime as dt
import threading
import time
import uuid

from clients.graphql_client import GraphQLClient
from clients.rest_client import RestClient
from clients.soap_client import SoapClient

FENETRE_DEDUP = 60            # secondes pendant lesquelles on ignore les alertes d'un même patient
CODE_ACTE_URGENCE = "K50"     # code d'acte simulé pour la vérification des droits
MAX_RUNS = 200                # on ne garde que les workflows les plus récents (mémoire bornée)
DROITS_NON_VERIFIES = {
    "droits_ouverts": False,
    "taux_remboursement": 0,
    "message": "Droits non vérifiés (service SOAP indisponible)",
}


def horodatage() -> str:
    return dt.datetime.now().isoformat(timespec="seconds")


class Orchestrateur:
    def __init__(self):
        self.rest = RestClient()
        self.graphql = GraphQLClient()
        self._soap_client = None      # créé à la demande : le SOAP peut être arrêté au démarrage
        self.runs = []                # historique des workflows
        self.actifs = set()           # patients dont un workflow est en cours
        self.dernier = {}             # patient_id -> instant du dernier déclenchement
        self.verrou = threading.Lock()

    def _soap(self) -> SoapClient:
        if self._soap_client is None:
            self._soap_client = SoapClient()
        return self._soap_client

    # ---------- Exécution d'une étape (timeout géré par les clients, retry ici) ----------

    def _etape(self, run, nom, action, tentatives=3, pause=1.0) -> bool:
        etape = {"nom": nom, "statut": "EN_COURS", "tentatives": 0,
                 "duree_ms": 0, "erreur": None, "resultat": None}
        run["etapes"].append(etape)
        debut = time.perf_counter()
        for essai in range(1, tentatives + 1):
            etape["tentatives"] = essai
            try:
                etape["resultat"] = action()
                etape["statut"] = "OK"
                etape["erreur"] = None
                break
            except Exception as exc:
                etape["erreur"] = f"{type(exc).__name__}: {exc}"[:300]
                if essai < tentatives:
                    time.sleep(pause * essai)     # pause croissante (backoff)
        else:
            etape["statut"] = "ECHEC"
        etape["duree_ms"] = int((time.perf_counter() - debut) * 1000)
        return etape["statut"] == "OK"

    # ---------- Le workflow du cahier des charges ----------

    def executer(self, alerte: dict) -> dict:
        patient_id = alerte["patient_id"]
        run = {"id": uuid.uuid4().hex[:8], "patient_id": patient_id, "alerte": alerte,
               "statut": "EN_COURS", "debut": horodatage(), "fin": None, "etapes": []}
        with self.verrou:
            self.runs.append(run)
            del self.runs[:-MAX_RUNS]     # supprime les plus anciens au-delà de la limite

        try:
            # Étape 1 : l'alerte critique reçue par gRPC est le déclencheur
            run["etapes"].append({"nom": "1. Alerte reçue (gRPC)", "statut": "OK", "tentatives": 1,
                                  "duree_ms": 0, "erreur": None, "resultat": alerte})

            # Étape 2 : droits d'assurance (SOAP), facultative : en cas de panne, mode dégradé
            ok = self._etape(run, "2. Droits CNAM (SOAP)",
                             lambda: self._soap().verifier_droits(patient_id, CODE_ACTE_URGENCE),
                             tentatives=2, pause=0.5)
            etape_soap = run["etapes"][-1]
            degrade = not ok
            if ok:
                droits = etape_soap["resultat"]
            else:
                etape_soap["statut"] = "DEGRADE"
                droits = DROITS_NON_VERIFIES

            # Étape 3 : urgence et ambulance (REST), critique
            ok = self._etape(run, "3. Urgence / ambulance (REST)",
                             lambda: self.rest.reserver_urgence(patient_id, alerte["message"], alerte["niveau"]),
                             tentatives=3)
            if not ok:
                run["statut"] = "ECHEC"
                return run
            urgence = run["etapes"][-1]["resultat"]

            # Étape 4 : fiche d'intervention (GraphQL)
            texte = alerte["message"] + (" [droits CNAM non vérifiés]" if degrade else "")
            ok = self._etape(run, "4. Fiche d'intervention (GraphQL)",
                             lambda: self.graphql.creer_fiche(
                                 patient_id=patient_id,
                                 alerte=texte,
                                 medecin=urgence["medecin"]["nom"],
                                 rendez_vous_id=urgence["rendez_vous_id"],
                                 arrivee_minutes=urgence["arrivee_estimee_minutes"],
                                 droits_ouverts=droits["droits_ouverts"],
                                 taux=droits["taux_remboursement"]),
                             tentatives=2)

            # Statut final : l'urgence est valide même si la fiche ou le SOAP ont échoué
            if not ok:
                run["statut"] = "PARTIEL"
            elif degrade:
                run["statut"] = "DEGRADE"
            else:
                run["statut"] = "TERMINE"
            return run
        finally:
            run["fin"] = horodatage()

    # ---------- Déclenchement automatique avec déduplication ----------

    def recevoir_alerte(self, alerte: dict) -> bool:
        """Retourne True si un workflow est lancé, False si l'alerte est ignorée."""
        if alerte["niveau"] != "CRITIQUE":
            return False
        patient_id = alerte["patient_id"]
        maintenant = time.time()
        with self.verrou:
            if patient_id in self.actifs:
                return False
            if maintenant - self.dernier.get(patient_id, 0) < FENETRE_DEDUP:
                return False
            self.actifs.add(patient_id)
            self.dernier[patient_id] = maintenant
        threading.Thread(target=self._lancer, args=(alerte,), daemon=True).start()
        return True

    def _lancer(self, alerte: dict):
        try:
            self.executer(alerte)
        finally:
            with self.verrou:
                self.actifs.discard(alerte["patient_id"])

    def historique(self) -> list:
        with self.verrou:
            return list(reversed(self.runs))

    def lire(self, run_id: str):
        with self.verrou:
            return next((r for r in self.runs if r["id"] == run_id), None)