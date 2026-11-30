import os

from zeep import Client
from zeep.transports import Transport

SOAP_URL = os.getenv("SOAP_URL", "http://127.0.0.1:8081/ws")
BINDING = "{http://mediconnect.tn/soap/dossier}DossierPortSoap11"


class SoapClient:
    def __init__(self, base_url: str = SOAP_URL, timeout: int = 5):
        transport = Transport(timeout=timeout, operation_timeout=timeout)
        client = Client(f"{base_url}/dossier.wsdl", transport=transport)
        # Le WSDL généré contient une adresse relative ("/ws") : on fixe l'adresse réelle
        self.service = client.create_service(BINDING, base_url)

    def verifier_droits(self, patient_id: str, code_acte: str) -> dict:
        """Appelle l'opération SOAP VerifierDroitsCNAM."""
        reponse = self.service.VerifierDroitsCNAM(patientId=patient_id, codeActe=code_acte)
        return {
            "droits_ouverts": reponse.droitsOuverts,
            "taux_remboursement": reponse.tauxRemboursement,
            "message": reponse.message,
        }