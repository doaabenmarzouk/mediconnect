export type Role = 'medecin' | 'patient' | 'admin'

export type Patient = {
  id: string
  name: string
  initials: string
  age: number
  gender: string
  condition: string
  risk: 'Faible' | 'Modéré' | 'Élevé' | 'Critique'
  heartRate: number
  oxygen: number
  bloodPressure: string
  temperature: number
  lastSeen: string
  room?: string
  lastSeenTs?: number  
}

export type Appointment = {
  id: string
  patient: string
  doctor: string
  department: string
  date: string
  time: string
  status: 'Confirmé' | 'En attente' | 'Terminé' | 'Urgent' | 'Annulé'
  patientId?: string
  medecinId?: string
  motif?: string
}

export type AlertItem = {
  id: string
  patient: string
  type: string
  detail: string
  time: string
  timestamp?: number 
  severity: 'Critique' | 'Élevée' | 'Modérée'
  status: 'Nouvelle' | 'En cours' | 'Résolue'
}

export type Intervention = {
  id: string
  patient: string
  trigger: string
  status: string
  coverage: string
  reimbursement: number
  createdAt: string
  details: string
}

// ---------- Workflow d'alerte (orchestrateur) ----------

export type WorkflowStep = {
  nom: string
  statut: 'EN_COURS' | 'OK' | 'DEGRADE' | 'ECHEC'
  tentatives: number
  duree_ms: number
  erreur: string | null
  resultat: unknown
}

export type Workflow = {
  id: string
  patient_id: string
  statut: 'EN_COURS' | 'TERMINE' | 'DEGRADE' | 'PARTIEL' | 'ECHEC'
  debut: string
  fin: string | null
  alerte: { type: string; niveau: string; message: string }
  etapes: WorkflowStep[]
}

// ---------- Portail patient (REST) ----------

export type Prescription = {
  id: number
  patient_id: string
  medecin_id: string
  date: string
  medicaments: { nom: string; dosage: string; duree: string }[]
}

export type PatientProfile = {
  id: string
  nom: string
  prenom: string
  date_naissance: string
  telephone: string
  email: string
  adresse: string
  contact_urgence: string
}