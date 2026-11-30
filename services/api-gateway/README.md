# MediConnect API Gateway

Gateway FastAPI servant de point d'entrée HTTP unique vers les services MediConnect.

## 1. Prérequis

- Python 3.10+
- Services MediConnect démarrés sur les ports configurés

## 2. Installation Windows PowerShell

Depuis le dossier `services/api-gateway` :

```powershell
python -m venv .venv
.venv\Scripts\Activate.ps1
pip install -r requirements.txt
Copy-Item .env.example .env
uvicorn app.main:app --reload --host 0.0.0.0 --port 8080
```

Documentation Swagger : http://127.0.0.1:8080/docs  
Santé Gateway : http://127.0.0.1:8080/health

## 3. Routes exposées

| Gateway | Service cible par défaut |
|---|---|
| `/api/rest/{path}` | REST `:8082/{path}` |
| `/api/graphql` | GraphQL `:8083/graphql` |
| `/api/soap` | SOAP `:8081/ws` |
| `/api/soap/{path}` | SOAP `:8081/ws/{path}` |
| `/api/orchestration/{path}` | Orchestrateur `:8084/{path}` |

Les chemins réels des services doivent être vérifiés et ajustés selon leurs endpoints existants.
Si le service GraphQL n'expose pas `/graphql`, modifier la cible dans `app/routes/proxy.py`.

## 4. JWT

Le contrôle JWT est désactivé par défaut (`JWT_ENABLED=false`) pour éviter de bloquer les tests avant de connaître le format, l'algorithme, le secret/la clé publique, l'émetteur et les claims du véritable système d'authentification MediConnect.

Pour l'activer, configurer les paramètres JWT correspondant exactement au service d'authentification réel. Cette version valide un JWT signé avec l'algorithme configuré (HS256 par défaut). Elle ne met pas encore en œuvre une politique d'autorisation par rôle : celle-ci doit être raccordée aux rôles et claims réels du projet avant utilisation.

Ne jamais utiliser le secret d'exemple en production. Pour RS256 ou une validation via JWKS, adapter `app/core/security.py`.

## 5. Tests

```powershell
pytest -q
```

## 6. Notes de conception

- La Gateway route les requêtes ; elle ne remplace pas l'orchestrateur.
- gRPC capteur → orchestrateur reste une communication interne et n'est pas proxyfiée ici.
- Les erreurs de connexion remontent en HTTP 502 ; les timeouts en HTTP 504.
- Le middleware JWT est une base de validation et doit être aligné sur l'authentification réelle avant activation.
- Les services doivent rester accessibles directement entre eux sur leur réseau interne.
