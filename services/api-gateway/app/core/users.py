import hmac
from typing import Optional

# Comptes de démonstration. En production : base de données + mots de passe hachés (bcrypt).
USERS = {
    "dr.mansour": {
        "password": "demo123", "name": "Dr Leila Mansour", "initials": "LM",
        "role": "medecin", "title": "Médecine générale", "medecin_id": "MED001",
    },
    "dr.jebali": {
        "password": "demo123", "name": "Dr Karim Jebali", "initials": "KJ",
        "role": "medecin", "title": "Urgences", "medecin_id": "MED003",
    },
    "mohamed": {
        "password": "demo123", "name": "Mohamed Ben Ali", "initials": "MB",
        "role": "patient", "title": "Patient", "patient_id": "12345678",
    },
    "admin": {
        "password": "admin123", "name": "Administrateur", "initials": "AD",
        "role": "admin", "title": "Administrateur médical",
    },
}


def authenticate(username: str, password: str) -> Optional[dict]:
    user = USERS.get(username.strip().lower())
    # compare_digest évite les attaques par mesure du temps de réponse
    expected = user["password"] if user else ""
    ok = hmac.compare_digest(expected.encode(), password.encode())
    return {"username": username.strip().lower(), **user} if (user and ok) else None