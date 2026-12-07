import { endpoints } from './endpoints'
import * as mock from './mock'
import { getSession, getToken, logout } from './auth'

import type {
  Patient,
  Appointment,
  AlertItem,
  Intervention,
} from '../types'

// =====================================================
// CONFIGURATION
// =====================================================

const base = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/+$/, '')
const demo = import.meta.env.VITE_DEMO_MODE !== 'false'

// =====================================================
// TYPES
// =====================================================

export type Doctor = {
  id: string
  nom: string
  specialite: string
}

export type Coverage = {
  patientId: string
  name: string
  initials: string
  state: 'ouverts' | 'refuses' | 'non_verifies' | 'aucune'
  rate: number
  checkedAt: string
  ficheId: string | null
  source?: 'fiche' | 'verification'
}

export type VerificationResult = {
  patient_id: string
  code_acte: string
  droits_ouverts: boolean
  taux_remboursement: number
  message: string
  verifie_le: string
}

export type CertifiedAct = {
  numero_feuille: string
  date_acte: string
  code_acte: string
  libelle: string
  montant: number
  taux_remboursement: number
}

export type AppointmentInput = {
  patient_id: string
  medecin_id: string
  date: string
  heure: string
  motif: string
}

export type PatientDetail = {
  patient: Patient
  traitements: {
    nom: string
    dosage: string
    duree: string
  }[]
  alertes: AlertItem[]
  ordonnances: {
    id: number
    medecin_id: string
    date: string
    medicaments: Record<string, any>[]
  }[]
  profil: Record<string, any> | null
  interventions: Intervention[]
}

// =====================================================
// ERRORS
// =====================================================

export function friendlyError(e: unknown): string {
  const message = e instanceof Error ? e.message : String(e)

  if (/Failed to fetch|NetworkError/i.test(message)) {
    return 'Serveur injoignable. Réessayez dans un instant.'
  }

  if (/HTTP 5\d\d/.test(message)) {
    return 'Le service est momentanément indisponible.'
  }

  if (/refusé|HTTP 403/i.test(message)) {
    return 'Accès refusé pour votre profil.'
  }

  return message
}

// =====================================================
// AUTHENTICATION
// =====================================================

function authHeaders(): Record<string, string> {
  const token = getToken()

  return token
    ? { Authorization: `Bearer ${token}` }
    : {}
}

function onUnauthorized() {
  logout()
  window.location.reload()
}

const isPatient = () => getSession()?.role === 'patient'

// Filtre d'affichage uniquement : la vraie protection
// doit être faite par la Gateway à partir du JWT.
const scopePatients = (list: GqlPatient[]) => {
  const user = getSession()

  return user?.role === 'patient'
    ? list.filter(p => p.id === user.patientId)
    : list
}

// =====================================================
// HTTP REQUEST
// =====================================================

async function request<T>(
  path: string,
  options: RequestInit = {}
): Promise<T | null> {

  if (!base) {
    if (!demo) {
      throw new Error('VITE_API_BASE_URL n’est pas configurée.')
    }

    return null
  }

  try {
    const response = await fetch(`${base}${path}`, {
      ...options,
      headers: {
        Accept: 'application/json',

        ...(options.body
          ? { 'Content-Type': 'application/json' }
          : {}),

        ...authHeaders(),
        ...(options.headers || {}),
      },
    })

    if (response.status === 401) {
      onUnauthorized()
      throw new Error('Session expirée.')
    }

    if (response.status === 403) {
      throw new Error('Accès refusé pour votre rôle.')
    }

    if (!response.ok) {
      throw new Error(
        `HTTP ${response.status}: ${response.statusText}`
      )
    }

    if (response.status === 204) {
      return null
    }

    return await response.json() as T

  } catch (error) {

    // Ne jamais masquer les erreurs d'autorisation.
    if (
      error instanceof Error &&
      /Accès refusé|Session expirée/.test(error.message)
    ) {
      throw error
    }

    if (!demo) {
      throw error
    }

    console.warn(
      `API indisponible (${path}), utilisation des données de démonstration.`,
      error
    )

    return null
  }
}

// =====================================================
// HTTP MUTATIONS
// =====================================================

async function mutate<T = any>(
  path: string,
  method: string,
  body?: unknown
): Promise<T | null> {

  if (!base) {
    throw new Error('VITE_API_BASE_URL n’est pas configurée.')
  }

  const response = await fetch(`${base}${path}`, {
    method,

    headers: {
      Accept: 'application/json',

      ...(body !== undefined
        ? { 'Content-Type': 'application/json' }
        : {}),

      ...authHeaders(),
    },

    body: body !== undefined
      ? JSON.stringify(body)
      : undefined,
  })

  if (response.status === 401) {
    onUnauthorized()
    throw new Error('Session expirée.')
  }

  if (response.status === 403) {
    throw new Error('Accès refusé pour votre rôle.')
  }

  if (!response.ok) {
    const raw = await response.text().catch(() => '')

    let message = raw.slice(0, 300)

    try {
      const json = JSON.parse(raw)

      if (typeof json.detail === 'string') {
        message = json.detail
      } else if (Array.isArray(json.detail)) {
        message = json.detail.map((d: any) =>
          `${(d.loc ?? []).slice(1).join('.')} : ${d.msg}`
        ).join(' ; ')
      }
    } catch {
      // Réponse texte
    }

    throw new Error(`HTTP ${response.status} – ${message}`)
  }

  if (response.status === 204) {
    return null
  }

  return await response.json() as T
}

// =====================================================
// BACKEND TYPES
// =====================================================

type GqlAlerte = {
  id: string
  type: string
  niveau: string
  message: string
  horodatage: string
}

type GqlPatient = {
  id: string
  nom: string
  prenom: string
  age: number
  service: string
  pathologie: string
  risque: string

  constantes: {
    frequenceCardiaque: number
    spo2: number
    temperature: number
    horodatage: string
  } | null

  alertes: GqlAlerte[]

  traitements: {
    nom: string
    dosage: string
    duree: string
  }[]
}

type GqlFiche = {
  id: string
  patientId: string
  alerteDeclenchante: string
  medecin: string
  rendezVousId: number
  arriveeEstimeeMinutes: number
  droitsOuverts: boolean
  tauxRemboursement: number
  statut: string
  creeeLe: string

  patient: {
    id: string
    nom: string
    prenom: string
  } | null
}

type LiveMeasure = {
  patient_id: string
  frequence_cardiaque: number
  spo2: number
  temperature: number
  horodatage: number | string
}

// =====================================================
// HELPERS
// =====================================================

const RISK: Record<string, Patient['risk']> = {
  FAIBLE: 'Faible',
  MODERE: 'Modéré',
  MOYEN: 'Modéré',
  ELEVE: 'Élevé',
  CRITIQUE: 'Critique',
}

const SEVERITY: Record<string, AlertItem['severity']> = {
  CRITIQUE: 'Critique',
  ELEVE: 'Élevée',
  AVERTISSEMENT: 'Modérée',
  MODERE: 'Modérée',
}

const APPT_STATUS: Record<string, Appointment['status']> = {
  PLANIFIE: 'Confirmé',
  CONFIRME: 'Confirmé',
  URGENCE: 'Urgent',
  TERMINE: 'Terminé',
  EN_ATTENTE: 'En attente',
  ANNULE: 'Annulé',
}

const SERVICE: Record<string, string> = {
  CARDIOLOGIE: 'Cardiologie',
  MEDECINE_GENERALE: 'Médecine générale',
  URGENCES: 'Urgences',
}

const ALERT_TYPE: Record<string, string> = {
  TACHYCARDIE: 'Tachycardie',
  BRADYCARDIE: 'Bradycardie',
  HYPOXIE: 'Hypoxie',
  FIEVRE: 'Fièvre',
  HYPOTHERMIE: 'Hypothermie',
  MANUEL: 'Alerte manuelle',
}

const labelize = (s: string) =>
  String(s ?? '')
    .toLowerCase()
    .replace(/_/g, ' ')
    .replace(/^\w/, c => c.toUpperCase())

const fmtDate = (iso: string) =>
  iso ? String(iso).replace('T', ' ').slice(0, 16) : '—'

const pick = (o: any, ...keys: string[]) => {
  for (const key of keys) {
    if (o?.[key] !== undefined && o[key] !== null) {
      return o[key]
    }
  }

  return undefined
}

const toMs = (value: number | string) => {
  const number = Number(value)

  if (Number.isFinite(number)) {
    return number < 1e11 ? number * 1000 : number
  }

  const date = new Date(value).getTime()

  return Number.isFinite(date) ? date : 0
}

const fmtEpoch = (value: number | string) =>
  new Date(toMs(value)).toLocaleString('fr-FR', {
    dateStyle: 'short',
    timeStyle: 'medium',
  })

const alertTypeLabel = (type: unknown) =>
  ALERT_TYPE[String(type)] ?? labelize(String(type ?? 'alerte'))

const getRisk = (value: unknown): Patient['risk'] =>
  RISK[String(value ?? '').toUpperCase()] ?? 'Faible'

// =====================================================
// ADAPTERS
// =====================================================

const toPatient = (p: GqlPatient): Patient => ({
  id: p.id,

  name: `${p.prenom} ${p.nom}`,

  initials:
    `${p.prenom?.[0] ?? ''}${p.nom?.[0] ?? ''}`.toUpperCase(),

  age: p.age,

  gender: '—',

  condition: p.pathologie,

  risk: getRisk(p.risque),

  heartRate: p.constantes?.frequenceCardiaque ?? 0,

  oxygen: p.constantes?.spo2 ?? 0,

  bloodPressure: '—',

  temperature: p.constantes?.temperature ?? 0,

  lastSeen: p.constantes
    ? fmtDate(p.constantes.horodatage)
    : '—',

  room: SERVICE[p.service] ?? labelize(p.service),
})

// =====================================================
// SHARED LIVE MEASURES
// =====================================================

async function getLatestMeasures(
  patientIds: string[]
): Promise<Map<string, LiveMeasure>> {

  const result = new Map<string, LiveMeasure>()

  if (patientIds.length === 0) {
    return result
  }

  const uniqueIds = [...new Set(patientIds)]

  const raw = await request<any[]>(
    `${endpoints.measures}?ids=${encodeURIComponent(uniqueIds.join(','))}`
  )

  if (!Array.isArray(raw)) {
    return result
  }

  const sorted = [...raw].sort((a, b) =>
    toMs(b.horodatage ?? 0) - toMs(a.horodatage ?? 0)
  )

  for (const item of sorted) {
    const id = String(item.patient_id ?? '')

    if (!id || !uniqueIds.includes(id) || result.has(id)) {
      continue
    }

    result.set(id, {
      patient_id: id,
      frequence_cardiaque: Number(item.frequence_cardiaque ?? 0),
      spo2: Number(item.spo2 ?? 0),
      temperature: Number(item.temperature ?? 0),
      horodatage: item.horodatage ?? 0,
    })
  }

  return result
}

function applyLiveMeasures(
  patient: Patient,
  measure?: LiveMeasure
): Patient {

  if (!measure) {
    return patient
  }

  // Le risque du dossier reste celui du GraphQL ; la page Patients
  // calcule l'état actuel des constantes séparément.
  const constantes = {
    heartRate: measure.frequence_cardiaque,
    oxygen: measure.spo2,
    temperature: measure.temperature,
  }

  return {
    ...patient,

    heartRate: constantes.heartRate,

    oxygen: constantes.oxygen,

    temperature: constantes.temperature,

    lastSeen: measure.horodatage
      ? fmtEpoch(measure.horodatage)
      : patient.lastSeen,
  }
}

// =====================================================
// INTERVENTIONS ADAPTER
// =====================================================

const toIntervention = (f: GqlFiche): Intervention => ({
  id: f.id,

  patient: f.patient
    ? `${f.patient.prenom} ${f.patient.nom}`
    : f.patientId,

  trigger: f.alerteDeclenchante,

  status: labelize(f.statut),

  coverage: f.droitsOuverts
    ? `Droits ouverts (${f.tauxRemboursement} %)`
    : 'Droits non vérifiés',

  reimbursement: f.tauxRemboursement,

  createdAt: fmtDate(f.creeeLe),

  details:
    `${f.medecin} · arrivée estimée ${f.arriveeEstimeeMinutes} min · RDV n°${f.rendezVousId}`,
})

// =====================================================
// APPOINTMENTS ADAPTER
// =====================================================

const toAppointment = (
  r: any,
  doctors: Map<string, any>,
  patientNames: Map<string, string>
): Appointment => {

  const doctor = doctors.get(String(r.medecin_id))

  return {
    id: String(r.id),

    patient:
      patientNames.get(String(r.patient_id)) ??
      String(r.patient_id),

    doctor: doctor
      ? String(doctor.nom)
      : String(r.medecin_id),

    department: doctor
      ? String(pick(doctor, 'specialite', 'service') ?? '—')
      : '—',

    date: r.date,

    time: r.heure,

    status: APPT_STATUS[r.statut] ?? 'En attente',

    patientId: String(r.patient_id),

    medecinId: String(r.medecin_id),

    motif: r.motif ?? '',
  }
}

// =====================================================
// ALERT ADAPTER
// =====================================================

const toAlertItem = (
  a: any,
  i: number,
  patientName: string
): AlertItem => {

  const timestamp = pick(a, 'timestamp', 'horodatage')

  const rawSeverity = String(
    pick(a, 'severity', 'niveau') ?? 'MODERE'
  ).toUpperCase()

  const severity =
    SEVERITY[rawSeverity] ??
    (
      rawSeverity === 'CRITIQUE'
        ? 'Critique'
        : rawSeverity === 'ELEVEE' || rawSeverity === 'ÉLEVÉE'
          ? 'Élevée'
          : 'Modérée'
    )

  return {
    id: String(pick(a, 'id', 'alerte_id') ?? i),

    patient: patientName,

    type: alertTypeLabel(a.type),

    detail: String(pick(a, 'detail', 'message') ?? ''),

    time: String(
      pick(a, 'time') ??
      (timestamp ? fmtEpoch(timestamp) : '—')
    ),

    timestamp: timestamp !== undefined
      ? toMs(timestamp)
      : undefined,

    severity,

    status: pick(a, 'status') ?? 'Nouvelle',
  }
}

// =====================================================
// GRAPHQL QUERIES
// =====================================================

const PATIENTS_QUERY = `
  query GetPatients {
    patients {
      id nom prenom age service pathologie risque
      constantes {
        frequenceCardiaque
        spo2
        temperature
        horodatage
      }
      alertes {
        id type niveau message horodatage
      }
      traitements {
        nom dosage duree
      }
    }
  }
`

const FICHES_QUERY = `
  query GetFiches {
    fichesIntervention {
      id patientId alerteDeclenchante medecin rendezVousId
      arriveeEstimeeMinutes droitsOuverts tauxRemboursement
      statut creeeLe
      patient { id nom prenom }
    }
  }
`

// =====================================================
// GRAPHQL CLIENT
// =====================================================

async function graphql<T>(
  query: string,
  variables: Record<string, unknown> = {}
): Promise<T | null> {

  const response = await request<{
    data?: T
    errors?: { message: string }[]
  }>(
    endpoints.graphql,
    {
      method: 'POST',
      body: JSON.stringify({ query, variables }),
    }
  )

  if (!response) {
    return null
  }

  if (response.errors?.length) {
    const message = response.errors
      .map(e => e.message)
      .join('; ')

    if (!demo) {
      throw new Error(`Erreur GraphQL : ${message}`)
    }

    console.warn('Erreur GraphQL :', message)

    return null
  }

  return response.data ?? null
}

// =====================================================
// PUBLIC API
// =====================================================

export const api = {

  // ===================================================
  // PATIENTS (GraphQL)
  // ===================================================

  async patients(): Promise<Patient[]> {

    if (isPatient()) {
      return []
    }

    const result = await graphql<{
      patients: GqlPatient[]
    }>(PATIENTS_QUERY)

    if (!result) {
      return demo ? mock.patients : []
    }

    const patients = scopePatients(result.patients)
      .map(toPatient)

    if (patients.length === 0) {
      return patients
    }

    let measures = new Map<string, LiveMeasure>()

    try {
      measures = await getLatestMeasures(
        patients.map(p => p.id)
      )
    } catch (error) {
      console.warn('Impossible de récupérer les mesures :', error)
    }

    return patients.map(patient =>
      applyLiveMeasures(patient, measures.get(patient.id))
    )
  },

  // ===================================================
  // PATIENT DETAIL
  // ===================================================

  async patientDetail(
    id: string
  ): Promise<PatientDetail | null> {

    if (isPatient()) {
      return null
    }

    const [gp, gf, ordo, profil, live] = await Promise.all([
      graphql<{ patients: GqlPatient[] }>(PATIENTS_QUERY),

      graphql<{ fichesIntervention: GqlFiche[] }>(FICHES_QUERY),

      request<any[]>(endpoints.prescriptions(id)).catch(() => null),

      request<Record<string, any>>(endpoints.patient(id)).catch(() => null),

      request<any[]>(`${endpoints.alerts}?limit=100`).catch(() => null),
    ])

    const raw = gp?.patients.find(p => p.id === id)

    if (!raw) {
      return null
    }

    const name = `${raw.prenom} ${raw.nom}`

    let measures = new Map<string, LiveMeasure>()

    try {
      measures = await getLatestMeasures([id])
    } catch (error) {
      console.warn('Mesures indisponibles pour le dossier :', error)
    }

    const patient = applyLiveMeasures(
      toPatient(raw),
      measures.get(id)
    )

    const patientAlerts = (live ?? [])
      .filter(a => {
        const patientId = pick(a, 'patient_id', 'patientId')

        if (patientId !== undefined) {
          return String(patientId) === id
        }

        return String(a.patient ?? '') === name
      })
      .sort((a, b) =>
        toMs(pick(b, 'timestamp', 'horodatage') ?? 0) -
        toMs(pick(a, 'timestamp', 'horodatage') ?? 0)
      )
      .slice(0, 20)
      .map((a, i) => toAlertItem(a, i, name))

    const prescriptions = (ordo ?? [])
      .slice()
      .sort((a, b) =>
        String(b.date).localeCompare(String(a.date))
      )

    const interventions = (gf?.fichesIntervention ?? [])
      .filter(f => String(f.patientId) === id)
      .map(toIntervention)
      .reverse()

    return {
      patient,
      traitements: raw.traitements ?? [],
      alertes: patientAlerts,
      ordonnances: prescriptions,
      profil,
      interventions,
    }
  },

  // ===================================================
  // ALERTS (gRPC via Gateway)
  // ===================================================

  async alerts(): Promise<AlertItem[]> {

    if (isPatient()) {
      return []
    }

    const [raw, gql] = await Promise.all([
      request<any[]>(`${endpoints.alerts}?limit=50`),
      graphql<{ patients: GqlPatient[] }>(PATIENTS_QUERY),
    ])

    if (!raw) {
      return demo ? mock.alerts : []
    }

    const names = new Map<string, string>(
      (gql?.patients ?? []).map(p => [
        p.id,
        `${p.prenom} ${p.nom}`,
      ])
    )

    return raw.map((a, i) => {
      const patientId = String(
        pick(a, 'patient_id', 'patientId') ?? ''
      )

      const patientName =
        names.get(patientId) ??
        String(a.patient ?? patientId)

      return toAlertItem(a, i, patientName)
    })
  },

  // ===================================================
  // INTERVENTIONS
  // ===================================================

  async interventions(): Promise<Intervention[]> {

    if (isPatient()) {
      return []
    }

    const result = await graphql<{
      fichesIntervention: GqlFiche[]
    }>(FICHES_QUERY)

    if (!result) {
      return demo ? mock.interventions : []
    }

    return result.fichesIntervention
      .map(toIntervention)
      .reverse()
  },

  // ===================================================
  // DOCTORS (REST)
  // ===================================================

  async doctors(): Promise<Doctor[]> {
    const result = await request<Doctor[]>(endpoints.doctors)
    return result ?? []
  },

  // ===================================================
  // AVAILABLE SLOTS (REST)
  // ===================================================

  async slots(
    medecinId: string,
    date: string
  ): Promise<string[]> {

    const result = await request<{ heure: string }[]>(
      `${endpoints.slots}?medecin_id=${encodeURIComponent(medecinId)}&date=${encodeURIComponent(date)}`
    )

    return (result ?? []).map(s => s.heure)
  },

  // ===================================================
  // APPOINTMENTS (REST)
  // ===================================================

  async appointments(): Promise<Appointment[]> {

    const user = getSession()

    const patient = user?.role === 'patient'

    const [rdv, meds, gql] = await Promise.all([
      request<any[]>(endpoints.appointments),

      request<any[]>(endpoints.doctors),

      patient
        ? Promise.resolve(null)
        : graphql<{ patients: GqlPatient[] }>(PATIENTS_QUERY),
    ])

    if (!rdv) {
      return demo
        ? mock.appointments.filter(r =>
            patient
              ? r.patientId === user?.patientId
              : user?.role === 'medecin'
                ? r.medecinId === user.medecinId
                : true
          )
        : []
    }

    const doctors = new Map(
      (meds ?? []).map(m => [String(pick(m, 'id')), m])
    )

    const patientNames = new Map<string, string>(
      (gql?.patients ?? []).map(p => [
        p.id,
        `${p.prenom} ${p.nom}`,
      ])
    )

    if (patient && user?.patientId) {
      patientNames.set(user.patientId, user.name)
    }

    const scoped = rdv.filter(r =>
      patient
        ? String(r.patient_id) === user?.patientId
        : user?.role === 'medecin'
          ? String(r.medecin_id) === user.medecinId
          : true
    )

    return scoped
      .map(r => toAppointment(r, doctors, patientNames))
      .sort((a, b) =>
        `${b.date} ${b.time}`.localeCompare(`${a.date} ${a.time}`)
      )
  },

  createAppointment(data: AppointmentInput) {
    return mutate(endpoints.appointments, 'POST', data)
  },

  updateAppointment(id: string, data: AppointmentInput) {
    return mutate(
      endpoints.appointment(id),
      'PUT',
      {
        date: data.date,
        heure: data.heure,

        ...(data.motif?.trim().length >= 3
          ? { motif: data.motif.trim() }
          : {}),
      }
    )
  },

  deleteAppointment(id: string) {
    return mutate(endpoints.appointment(id), 'DELETE')
  },

  // ===================================================
  // PRESCRIPTIONS (REST)
  // ===================================================

  async prescriptions(patientId: string): Promise<any[]> {
    const result = await request<any[]>(
      endpoints.prescriptions(patientId)
    )

    return result ?? []
  },

  // ===================================================
  // PATIENT PROFILE (REST)
  // ===================================================

  async patientProfile(
    patientId: string
  ): Promise<Record<string, any> | null> {
    return request<Record<string, any>>(endpoints.patient(patientId))
  },

  updatePatientProfile(
    patientId: string,
    data: {
      telephone: string
      email: string
      adresse: string
      contact_urgence: string
    }
  ) {
    return mutate(
      endpoints.patient(patientId),
      'PUT',
      {
        telephone: data.telephone,
        email: data.email,
        adresse: data.adresse,
        contact_urgence: data.contact_urgence,
      }
    )
  },

  // ===================================================
  // INSURANCE / COVERAGE
  // Réservé au personnel soignant (GraphQL et orchestrateur
  // sont interdits aux patients par la Gateway).
  // ===================================================

  async coverage(): Promise<Coverage[]> {

    if (isPatient()) return []

    const [gp, gf, verifs] = await Promise.all([
      graphql<{ patients: GqlPatient[] }>(PATIENTS_QUERY),
      graphql<{ fichesIntervention: GqlFiche[] }>(FICHES_QUERY),
      request<VerificationResult[]>(endpoints.verifications).catch(() => null),
    ])

    if (!gp) {
      return demo
        ? mock.patients.map(p => ({
            patientId: p.id,
            name: p.name,
            initials: p.initials,
            state: 'ouverts' as const,
            rate: 80,
            checkedAt: '—',
            ficheId: null,
          }))
        : []
    }

    // Dernière fiche d'intervention de chaque patient (étape SOAP du workflow)
    const latest = new Map<string, GqlFiche>()

    for (const f of gf?.fichesIntervention ?? []) {
      const previous = latest.get(f.patientId)

      if (!previous || f.creeeLe > previous.creeeLe) {
        latest.set(f.patientId, f)
      }
    }

    const checks = new Map(
      (verifs ?? []).map(v => [v.patient_id, v])
    )

    return scopePatients(gp.patients).map(p => {
      const f = latest.get(p.id)
      const v = checks.get(p.id)

      const identity = {
        patientId: p.id,
        name: `${p.prenom} ${p.nom}`,
        initials:
          `${p.prenom?.[0] ?? ''}${p.nom?.[0] ?? ''}`.toUpperCase(),
      }

      // On garde la plus récente entre la vérification manuelle
      // et la fiche du workflow d'urgence.
      if (v && (!f || v.verifie_le >= f.creeeLe)) {
        return {
          ...identity,
          state: v.droits_ouverts ? 'ouverts' : 'refuses',
          rate: v.taux_remboursement,
          checkedAt: fmtDate(v.verifie_le),
          ficheId: f?.id ?? null,
          source: 'verification',
        } as Coverage
      }

      return {
        ...identity,
        state: !f ? 'aucune' : f.droitsOuverts ? 'ouverts' : 'non_verifies',
        rate: f?.tauxRemboursement ?? 0,
        checkedAt: f ? fmtDate(f.creeeLe) : '—',
        ficheId: f?.id ?? null,
        source: f ? 'fiche' : undefined,
      } as Coverage
    })
  },

  // ===================================================
  // SOAP : vérification des droits CNAM
  // (l'orchestrateur appelle le service SOAP)
  // ===================================================

  verifierDroits(patientId: string, codeActe = 'C') {
    return mutate<VerificationResult>(
      endpoints.verifierDroits,
      'POST',
      {
        patient_id: patientId,
        code_acte: codeActe,
      }
    )
  },

  // ===================================================
  // SOAP : historique médical certifié
  // ===================================================

  async historique(patientId: string): Promise<CertifiedAct[]> {

    if (isPatient()) return []

    const result = await request<CertifiedAct[]>(
      endpoints.insuranceHistory(patientId)
    )

    return result ?? []
  },

  // ===================================================
  // EMERGENCY WORKFLOW (orchestrateur)
  // ===================================================

  declencherWorkflow(
    patientId: string,
    message?: string,
    niveau: 'CRITIQUE' | 'AVERTISSEMENT' = 'CRITIQUE'
  ) {
    return mutate(
      endpoints.triggerWorkflow,
      'POST',
      {
        patient_id: patientId,
        niveau,
        ...(message ? { message } : {}),
      }
    )
  },

  async workflows(): Promise<any[]> {

    if (isPatient()) {
      return []
    }

    const result = await request<any[]>(endpoints.workflows)

    return result ?? []
  },

  // ===================================================
  // DEMO MODE
  // ===================================================

  isDemo: demo || !base,
}