import argparse
import random
import time

import grpc

import telemetrie_pb2 as pb
import telemetrie_pb2_grpc as pb_grpc

ADRESSE = "127.0.0.1:50051"

# Valeurs anormales de chaque scénario (les autres constantes restent normales)
SCENARIOS = {
    "tachycardie":        lambda: {"frequence_cardiaque": random.randint(135, 160)},
    "tachycardie-avert":  lambda: {"frequence_cardiaque": random.randint(105, 125)},
    "bradycardie":        lambda: {"frequence_cardiaque": random.randint(30, 38)},
    "bradycardie-avert":  lambda: {"frequence_cardiaque": random.randint(45, 58)},
    "hypoxie":            lambda: {"spo2": random.randint(82, 88)},
    "hypoxie-avert":      lambda: {"spo2": random.randint(91, 94)},
    "fievre":             lambda: {"temperature": round(random.uniform(39.3, 40.2), 1)},
    "fievre-avert":       lambda: {"temperature": round(random.uniform(37.8, 38.8), 1)},
    "hypothermie":        lambda: {"temperature": round(random.uniform(33.5, 34.8), 1)},
    "hypothermie-avert":  lambda: {"temperature": round(random.uniform(35.2, 35.9), 1)},
    "crise":              lambda: {"frequence_cardiaque": random.randint(145, 165),
                                   "spo2": random.randint(82, 88)},
}


def maintenant_ms():
    return int(time.time() * 1000)


def mesure(patient_id, anormale, scenario):
    """Une mesure : normale, ou modifiée selon le scénario."""
    valeurs = {
        "frequence_cardiaque": random.randint(65, 90),
        "spo2": random.randint(96, 99),
        "temperature": round(random.uniform(36.4, 37.2), 1),
    }
    if anormale:
        valeurs.update(SCENARIOS[scenario]())
    return pb.Mesure(patient_id=patient_id, horodatage=maintenant_ms(), **valeurs)


def flux(patient_id, scenario, normales, duree):
    """Flux envoyé au serveur : 'normales' mesures normales, puis 'duree' mesures anormales."""
    for i in range(normales + duree):
        anormale = i >= normales
        m = mesure(patient_id, anormale, scenario)
        etat = scenario.upper() if anormale else "normale"
        print(f"[capteur] {i + 1:02d} ({etat}) FC={m.frequence_cardiaque} "
              f"SpO2={m.spo2} T={m.temperature:.1f}")
        yield m
        time.sleep(1)


if __name__ == "__main__":
    p = argparse.ArgumentParser(description="Capteur IoT simulé")
    p.add_argument("patient", nargs="?", default="12345678")
    p.add_argument("--scenario", default="crise", choices=sorted(SCENARIOS))
    p.add_argument("--normales", type=int, default=5, help="mesures normales avant l'anomalie")
    p.add_argument("--duree", type=int, default=4, help="nombre de mesures anormales")
    a = p.parse_args()

    with grpc.insecure_channel(ADRESSE) as canal:
        stub = pb_grpc.TelemetrieStub(canal)
        print(f"Capteur du patient {a.patient} : scénario '{a.scenario}'")
        for alerte in stub.Surveiller(flux(a.patient, a.scenario, a.normales, a.duree)):
            print(f"   >>> {pb.Niveau.Name(alerte.niveau)} {pb.TypeAlerte.Name(alerte.type)} : {alerte.message}")
    print("Fin de la session du capteur")