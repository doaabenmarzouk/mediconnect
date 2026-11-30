import os

import grpc

import telemetrie_pb2 as pb
import telemetrie_pb2_grpc as pb_grpc

GRPC_ADDR = os.getenv("GRPC_ADDR", "localhost:50051")


class GrpcClient:
    def __init__(self, adresse: str = GRPC_ADDR):
        self.adresse = adresse

    def suivre_alertes(self, patient_id: str = ""):
        """Générateur bloquant : renvoie chaque alerte reçue sous forme de dictionnaire
        (patient_id vide = toutes les alertes)."""
        with grpc.insecure_channel(self.adresse) as canal:
            stub = pb_grpc.TelemetrieStub(canal)
            for alerte in stub.SuivreAlertes(pb.AbonnementRequest(patient_id=patient_id)):
                yield {
                    "alerte_id": alerte.alerte_id,
                    "patient_id": alerte.patient_id,
                    "type": pb.TypeAlerte.Name(alerte.type),
                    "niveau": pb.Niveau.Name(alerte.niveau),
                    "message": alerte.message,
                    "horodatage": alerte.horodatage,
                }

    def derniere_mesure(self, patient_id: str):
        """Dernière mesure d'un patient, ou None si aucune (ou service indisponible)."""
        try:
            with grpc.insecure_channel(self.adresse) as canal:
                stub = pb_grpc.TelemetrieStub(canal)
                m = stub.DerniereMesure(pb.PatientRequest(patient_id=patient_id), timeout=2)
                return {
                    "patient_id": m.patient_id,
                    "frequence_cardiaque": m.frequence_cardiaque,
                    "spo2": m.spo2,
                    "temperature": round(m.temperature, 1),
                    "horodatage": m.horodatage,
                }
        except grpc.RpcError:
            return None