const REST = '/api/rest/api/v1'
const ORCH = '/api/orchestration/api/v1'

export const endpoints = {
  // GraphQL
  graphql: '/api/graphql',

  // Patients (REST)
  patient: (id: string) => `${REST}/patients/${encodeURIComponent(id)}`,
  prescriptions: (id: string) => `${REST}/patients/${encodeURIComponent(id)}/ordonnances`,

  // Médecins et créneaux (REST)
  doctors: `${REST}/medecins`,
  slots: `${REST}/creneaux`,

  // Rendez-vous (REST)
  appointments: `${REST}/rendez-vous`,
  appointment: (id: string | number) => `${REST}/rendez-vous/${encodeURIComponent(String(id))}`,
  emergency: `${REST}/rendez-vous/urgence`,

  // Santé du service REST
  health: `${REST}/sante`,

  // Orchestrateur : alertes, mesures et workflow d'urgence
  alerts: `${ORCH}/alertes`,
  measures: `${ORCH}/mesures`,
  workflows: `${ORCH}/workflows`,
  triggerWorkflow: `${ORCH}/workflows/declencher`,

  // Assurance (SOAP via l'orchestrateur : le navigateur ne parle pas SOAP)
  verifierDroits: `${ORCH}/assurance/verifier`,
  verifications: `${ORCH}/assurance/verifications`,
  insuranceHistory: (id: string) => `${ORCH}/assurance/historique/${encodeURIComponent(id)}`,

  // Santé des services (vue administrateur)
  orchestratorHealth: `${ORCH}/sante`,
  gatewayHealth: '/health',
}