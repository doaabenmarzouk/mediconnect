import type {
  Patient,
  Appointment,
  AlertItem,
  Intervention
} from '../types'

export const patients: Patient[] = [
  {
    id: '12345678',
    name: 'Mohamed Ben Ali',
    initials: 'MB',
    age: 41,
    gender: 'Homme',
    condition: 'Hypertension',
    risk: 'Élevé',
    heartRate: 158,
    oxygen: 88,
    bloodPressure: '—',
    temperature: 36.9,
    lastSeen: '2026-11-24 10:15',
    room: 'Cardiologie'
  },
  {
    id: '11223344',
    name: 'Salma Trabelsi',
    initials: 'ST',
    age: 34,
    gender: 'Femme',
    condition: 'Migraine',
    risk: 'Faible',
    heartRate: 72,
    oxygen: 98,
    bloodPressure: '—',
    temperature: 36.6,
    lastSeen: '2026-11-24 10:10',
    room: 'Médecine générale'
  },
  {
    id: '55667788',
    name: 'Youssef Hamdi',
    initials: 'YH',
    age: 67,
    gender: 'Homme',
    condition: 'Insuffisance respiratoire',
    risk: 'Élevé',
    heartRate: 95,
    oxygen: 86,
    bloodPressure: '—',
    temperature: 37.8,
    lastSeen: '2026-11-24 10:12',
    room: 'Urgences'
  }
]

export const appointments: Appointment[] = [
  {
    id: '1',
    patient: 'Mohamed Ben Ali',
    doctor: 'Dr Leila Mansour',
    department: 'Médecine générale',
    date: '2026-12-01',
    time: '09:00',
    status: 'Confirmé'
  },
  {
    id: '2',
    patient: 'Mohamed Ben Ali',
    doctor: 'Dr Karim Jebali',
    department: 'Urgences',
    date: '2026-11-27',
    time: '19:34',
    status: 'Urgent'
  },
  {
    id: '3',
    patient: 'Mohamed Ben Ali',
    doctor: 'Dr Karim Jebali',
    department: 'Urgences',
    date: '2026-11-27',
    time: '23:17',
    status: 'Urgent'
  }
]

export const alerts: AlertItem[] = [
  {
    id: 'A1',
    patient: 'Mohamed Ben Ali',
    type: 'Tachycardie',
    detail: 'Tachycardie sévère : 158 bpm',
    time: '2026-11-24 10:15',
    severity: 'Critique',
    status: 'Nouvelle'
  },
  {
    id: 'A2',
    patient: 'Mohamed Ben Ali',
    type: 'Hypoxie',
    detail: 'Détresse respiratoire : SpO2 88 %',
    time: '2026-11-24 10:15',
    severity: 'Critique',
    status: 'Nouvelle'
  },
  {
    id: 'A3',
    patient: 'Youssef Hamdi',
    type: 'Hypoxie',
    detail: 'Détresse respiratoire : SpO2 86 %',
    time: '2026-11-24 10:12',
    severity: 'Critique',
    status: 'Nouvelle'
  }
]

export const interventions: Intervention[] = [
  {
    id: 'FI-0005',
    patient: 'Mohamed Ben Ali',
    trigger: 'Tachycardie sévère : 158 bpm',
    status: 'En cours',
    coverage: 'Droits ouverts (80 %)',
    reimbursement: 80,
    createdAt: '2026-11-27 19:34',
    details: 'Dr Karim Jebali · arrivée estimée 10 min · RDV n°2'
  },
  {
    id: 'FI-0004',
    patient: 'Mohamed Ben Ali',
    trigger: 'Tachycardie sévère : 158 bpm [droits CNAM non vérifiés]',
    status: 'En cours',
    coverage: 'Droits non vérifiés',
    reimbursement: 0,
    createdAt: '2026-11-26 13:45',
    details: 'Dr Karim Jebali · arrivée estimée 10 min · RDV n°5'
  },
  {
    id: 'FI-0001',
    patient: 'Mohamed Ben Ali',
    trigger: 'Tachycardie sévère : 158 bpm',
    status: 'En cours',
    coverage: 'Droits ouverts (80 %)',
    reimbursement: 80,
    createdAt: '2026-11-26 13:24',
    details: 'Dr Karim Jebali · arrivée estimée 10 min · RDV n°2'
  }
]