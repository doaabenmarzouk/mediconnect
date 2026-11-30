# MediConnect — Frontend Smart Healthcare

Interface React + TypeScript destinée au projet Service Oriented Computing « Plateforme intelligente d'Hôpital Connecté et Suivi de Santé à Domicile ».

## Démarrage

```bash
npm install
cp .env.example .env
npm run dev
```

Ouvrir l'URL affichée par Vite (par défaut http://localhost:5173).

Pour générer la version de production :

```bash
npm run build
npm run preview
```

## Périmètre fonctionnel couvert

- Vue d'ensemble médecin : patients suivis, alertes critiques, rendez-vous et constantes.
- Portail patient : profil, rendez-vous, prescriptions et historique synthétique.
- Rendez-vous : liste, recherche, filtre et formulaire de prise de rendez-vous.
- Dossiers patients : recherche et consultation de données consolidées.
- Surveillance à domicile : flux de constantes, alertes et état de télémétrie.
- Fiches d'intervention : affichage du workflow métier consolidé.
- Assurance et soins : affichage des droits, taux de remboursement et feuilles de soins.

Ces écrans correspondent aux quatre services du cahier des charges :
- SOAP : dossier patient certifié, droits d'assurance, feuilles de soins et historique.
- REST : portail patient, rendez-vous, prescriptions et profil.
- GraphQL : vue médicale consolidée et filtrage des patients.
- gRPC : télémétrie biométrique en streaming et alertes prioritaires.

## Intégration backend / API Gateway

Le frontend est préparé pour appeler **une API Gateway unique**. Il ne doit pas appeler directement les quatre microservices depuis le navigateur.

Configurer `VITE_API_BASE_URL` dans `.env`. Les chemins actuellement proposés sont centralisés dans `src/api/client.ts` et `src/api/endpoints.ts`. Ils sont des **contrats d'intégration à adapter** aux routes réelles de votre Gateway (ils ne sont pas présentés comme des endpoints déjà implémentés côté backend).

| Fonction UI | Route proposée | Service métier |
|---|---|---|
| Liste / profil patients | `GET /api/patients` | GraphQL (façade REST de la Gateway) |
| Rendez-vous | `GET/POST /api/appointments` | REST |
| Dossier certifié / assurance | `GET /api/patients/:id/medical-record` | SOAP via adaptateur Gateway |
| Tableau de bord consolidé | `GET /api/dashboard/overview` | GraphQL |
| Télémétrie | `GET /api/telemetry/recent` | gRPC via passerelle HTTP |
| Alertes | `GET /api/alerts` | gRPC / orchestration |
| Fiche d'intervention | `GET /api/interventions/:id` | orchestration + GraphQL |

### SOAP et gRPC dans un navigateur

Un navigateur ne consomme pas directement un service SOAP ou gRPC natif comme un appel JSON ordinaire. La Gateway doit fournir une façade HTTP/JSON pour SOAP et, pour gRPC, un proxy compatible navigateur (par exemple gRPC-Web / transcoding) ou des endpoints HTTP adaptés. Pour le flux temps réel, prévoir SSE ou WebSocket côté Gateway si le backend le permet.

## Mode démonstration

`VITE_DEMO_MODE=true` active des données fictives pour permettre de parcourir l'interface avant que la Gateway soit terminée. Les données sont explicitement simulées et ne sont pas des données médicales réelles. Les actions de démonstration ne modifient pas votre backend.

Quand la Gateway répond correctement, les données API prennent la priorité. Pour tester l'intégration, désactiver le mode démo (`VITE_DEMO_MODE=false`) après avoir adapté les routes et les formats de réponse.

## Points à adapter avant intégration finale

1. Vérifier les chemins dans `src/api/endpoints.ts`.
2. Adapter les types et normaliseurs dans `src/api/client.ts` aux JSON réellement retournés par vos services.
3. Configurer CORS et l'authentification si prévues par votre backend.
4. Brancher les événements SSE/WebSocket de télémétrie à la place de la simulation visuelle.
5. Ne pas exposer de secrets dans les variables `VITE_*` : elles sont publiques dans le navigateur.

## Arborescence

```text
src/
  api/          client HTTP, endpoints et données de démonstration
  components/   layout, sidebar, topbar, badges et composants UI
  pages/        dashboard, patients, appointments, monitoring, interventions...
  types/        modèles TypeScript
  App.tsx
  main.tsx
  styles.css
```

## Important

Ce ZIP contient le **frontend complet**. Il ne contient pas votre backend, votre orchestration ni l'API Gateway. Le mode démonstration permet de voir les écrans immédiatement ; la connexion réelle dépend de l'alignement des routes et formats avec votre implémentation backend.