import { endpoints } from './endpoints'
import * as mock from './mock'
import { getSession, getToken, logout } from './auth'
import type { Patient, Appointment, AlertItem, Intervention } from '../types'

// ---------- Configuration ----------
const base = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/+$/, '')
const demo = import.meta.env.VITE_DEMO_MODE !== 'false'

// ---------- Types exportés ----------
export type Doctor = { id: string; nom: string; specialite: string }

export type Coverage = {
  patientId: string
  name: string
  initials: string
  state: 'ouverts' | 'non_verifies' | 'aucune'
  rate: number
  checkedAt: string
  ficheId: string | null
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
  traitements: { nom: string; dosage: string; duree: string }[]
  alertes: AlertItem[]
  ordonnances: { id: number; medecin_id: string; date: string; medicaments: Record<string, any>[] }[]
  profil: Record<string, any> | null
  interventions: Intervention[]
}

// ---------- Messages d'erreur lisibles ----------
export function friendlyError(e: unknown): string {
  const m = e instanceof Error ? e.message : String(e)
  if (/Failed to fetch|NetworkError/i.test(m)) return 'Serveur injoignable. Réessayez dans un instant.'
  if (/HTTP 5\d\d/.test(m)) return 'Le service est momentanément indisponible.'
  if (/refusé/i.test(m)) return 'Accès refusé pour votre profil.'
  return m
}

// ---------- Authentification des requêtes ----------
function authHeaders(): Record<string, string> {
  const t = getToken()
  return t ? { Authorization: `Bearer ${t}` } : {}
}

function onUnauthorized() {
  logout()
  window.location.reload() // retour à la page de connexion
}

// ---------- HTTP lecture (repli démo possible) ----------
async function request<T>(path: string, options: RequestInit = {}): Promise<T | null> {
  if (!base) {
    if (!demo) throw new Error('VITE_API_BASE_URL n’est pas configurée.')
    return null
  }
  try {
    const response = await fetch(`${base}${path}`, {
      ...options,
      headers: {
        Accept: 'application/json',
        ...(options.body ? { 'Content-Type': 'application/json' } : {}),
        ...authHeaders(),
        ...(options.headers || {}),
      },
    })
    if (response.status === 401) onUnauthorized()
    if (response.status === 403) throw new Error('Accès refusé pour votre rôle.')
    if (!response.ok) throw new Error(`HTTP ${response.status}: ${response.statusText}`)
    if (response.status === 204) return null
    return (await response.json()) as T
  } catch (error) {
    if (!demo) throw error
    console.warn(`API indisponible (${path}), utilisation des données de démonstration.`, error)
    return null
  }
}

// ---------- GraphQL ----------
async function graphql<T>(query: string, variables: Record<string, unknown> = {}): Promise<T | null> {
  const response = await request<{ data?: T; errors?: { message: string }[] }>(
    endpoints.graphql,
    { method: 'POST', body: JSON.stringify({ query, variables }) }
  )
  if (!response) return null
  if (response.errors?.length) {
    const message = response.errors.map(e => e.message).join('; ')
    if (!demo) throw new Error(`Erreur GraphQL : ${message}`)
    console.warn('Erreur GraphQL :', message)
    return null
  }
  return response.data ?? null
}

// ---------- Écriture : pas de repli sur les mocks, l'erreur remonte ----------
async function mutate<T = any>(path: string, method: string, body?: unknown): Promise<T | null> {
  if (!base) throw new Error('VITE_API_BASE_URL n’est pas configurée.')
  const response = await fetch(`${base}${path}`, {
    method,
    headers: {
      Accept: 'application/json',
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...authHeaders(),
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  })
  if (response.status === 401) onUnauthorized()
  if (!response.ok) {
    const raw = await response.text().catch(() => '')
    let msg = raw.slice(0, 300)
    try {
      const j = JSON.parse(raw)
      if (typeof j.detail === 'string') msg = j.detail
      else if (Array.isArray(j.detail))
        msg = j.detail.map((d: any) => `${(d.loc ?? []).slice(1).join('.')} : ${d.msg}`).join(' ; ')
    } catch { /* texte brut */ }
    throw new Error(`HTTP ${response.status} – ${msg}`)
  }
  if (response.status === 204) return null
  return (await response.json()) as T
}

// ---------- Types bruts du backend ----------
type GqlAlerte = { id: string; type: string; niveau: string; message: string; horodatage: string }

type GqlPatient = {
  id: string; nom: string; prenom: string; age: number
  service: string; pathologie: string; risque: string
  constantes: { frequenceCardiaque: number; spo2: number; temperature: number; horodatage: string } | null
  alertes: GqlAlerte[]
  traitements: { nom: string; dosage: string; duree: string }[]
}

type GqlFiche = {
  id: string; patientId: string; alerteDeclenchante: string; medecin: string
  rendezVousId: number; arriveeEstimeeMinutes: number
  droitsOuverts: boolean; tauxRemboursement: number
  statut: string; creeeLe: string
  patient: { id: string; nom: string; prenom: string } | null
}

// ---------- Helpers ----------
const RISK: Record<string, Patient['risk']> = {
  FAIBLE: 'Faible', MODERE: 'Modéré', ELEVE: 'Élevé', CRITIQUE: 'Critique',
}
const SEVERITY: Record<string, AlertItem['severity']> = {
  CRITIQUE: 'Critique', ELEVE: 'Élevée', AVERTISSEMENT: 'Modérée', MODERE: 'Modérée',
}
const APPT_STATUS: Record<string, Appointment['status']> = {
  PLANIFIE: 'Confirmé', CONFIRME: 'Confirmé', URGENCE: 'Urgent', TERMINE: 'Terminé', EN_ATTENTE: 'En attente',
}
const SERVICE: Record<string, string> = {
  CARDIOLOGIE: 'Cardiologie', MEDECINE_GENERALE: 'Médecine générale', URGENCES: 'Urgences',
}
const ALERT_TYPE: Record<string, string> = {
  TACHYCARDIE: 'Tachycardie',
  BRADYCARDIE: 'Bradycardie',
  HYPOXIE: 'Hypoxie',
  FIEVRE: 'Fièvre',
  HYPOTHERMIE: 'Hypothermie',
  MANUEL: 'Alerte manuelle',
}

const labelize = (s: string) => s.toLowerCase().replace(/_/g, ' ').replace(/^\w/, c => c.toUpperCase())
const fmtDate = (iso: string) => (iso ? iso.replace('T', ' ').slice(0, 16) : '—')
const pick = (o: any, ...keys: string[]) => {
  for (const k of keys) if (o?.[k] !== undefined && o[k] !== null) return o[k]
  return undefined
}

// l'horodatage peut être en secondes ou en millisecondes
const fmtEpoch = (t: number) => {
  const ms = t < 1e11 ? t * 1000 : t
  return new Date(ms).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'medium' })
}

const alertTypeLabel = (t: unknown) => ALERT_TYPE[String(t)] ?? labelize(String(t ?? 'alerte'))

// ---------- Adapters ----------
const toPatient = (p: GqlPatient): Patient => ({
  id: p.id,
  name: `${p.prenom} ${p.nom}`,
  initials: `${p.prenom[0] ?? ''}${p.nom[0] ?? ''}`.toUpperCase(),
  age: p.age,
  gender: '—',
  condition: p.pathologie,
  risk: RISK[p.risque] ?? 'Faible',
  heartRate: p.constantes?.frequenceCardiaque ?? 0,
  oxygen: p.constantes?.spo2 ?? 0,
  bloodPressure: '—',
  temperature: p.constantes?.temperature ?? 0,
  lastSeen: p.constantes ? fmtDate(p.constantes.horodatage) : '—',
  room: SERVICE[p.service] ?? labelize(p.service),
})

const toIntervention = (f: GqlFiche): Intervention => ({
  id: f.id,
  patient: f.patient ? `${f.patient.prenom} ${f.patient.nom}` : f.patientId,
  trigger: f.alerteDeclenchante,
  status: labelize(f.statut),
  coverage: f.droitsOuverts ? `Droits ouverts (${f.tauxRemboursement} %)` : 'Droits non vérifiés',
  reimbursement: f.tauxRemboursement,
  createdAt: fmtDate(f.creeeLe),
  details: `${f.medecin} · arrivée estimée ${f.arriveeEstimeeMinutes} min · RDV n°${f.rendezVousId}`,
})

const toAppointment = (r: any, doctors: Map<string, any>, patientNames: Map<string, string>): Appointment => {
  const m = doctors.get(String(r.medecin_id))
  return {
    id: String(r.id),
    patient: patientNames.get(String(r.patient_id)) ?? String(r.patient_id),
    doctor: m ? String(m.nom) : String(r.medecin_id),
    department: m ? String(pick(m, 'specialite', 'service') ?? '—') : '—',
    date: r.date,
    time: r.heure,
    status: APPT_STATUS[r.statut] ?? 'En attente',
    patientId: String(r.patient_id),
    medecinId: String(r.medecin_id),
    motif: r.motif ?? '',
  }
}

const toAlertItem = (a: any, i: number, patient: string): AlertItem => ({
  id: String(a.alerte_id ?? i),
  patient,
  type: alertTypeLabel(a.type),
  detail: String(a.message ?? ''),
  time: a.horodatage ? fmtEpoch(Number(a.horodatage)) : '—',
  severity: SEVERITY[String(a.niveau)] ?? 'Modérée',
  status: 'Nouvelle' as const,
})

// ---------- Requêtes GraphQL ----------
const PATIENTS_QUERY = `
  query GetPatients {
    patients {
      id nom prenom age service pathologie risque
      constantes { frequenceCardiaque spo2 temperature horodatage }
      alertes { id type niveau message horodatage }
      traitements { nom dosage duree }
    }
  }`

const FICHES_QUERY = `
  query GetFiches {
    fichesIntervention {
      id patientId alerteDeclenchante medecin rendezVousId
      arriveeEstimeeMinutes droitsOuverts tauxRemboursement statut creeeLe
      patient { id nom prenom }
    }
  }`

// ---------- Périmètre selon le rôle connecté ----------
const scopePatients = (list: GqlPatient[]) => {
  const u = getSession()
  return u?.role === 'patient' ? list.filter(p => p.id === u.patientId) : list
}

// ---------- API publique ----------
export const api = {
  // PATIENTS : GraphQL + dernières mesures des capteurs (orchestrateur)
  async patients(): Promise<Patient[]> {
    const r = await graphql<{ patients: GqlPatient[] }>(PATIENTS_QUERY)
    if (!r) return demo ? mock.patients : []

    const list = scopePatients(r.patients).map(toPatient)

    // Le patient n'a pas accès à l'orchestrateur : valeurs GraphQL seulement
    if (getSession()?.role === 'patient' || list.length === 0) return list

    let live: any[] | null = null
    try {
      live = await request<any[]>(`${endpoints.measures}?ids=${list.map(p => p.id).join(',')}`)
    } catch {
      live = null // service indisponible : on garde les valeurs GraphQL
    }
    const byId = new Map((live ?? []).map(m => [String(m.patient_id), m]))

    return list.map(p => {
      const m = byId.get(p.id)
      if (!m) return p
      const critical =
        m.frequence_cardiaque > 120 || m.frequence_cardiaque < 45 ||
        m.spo2 < 90 || m.temperature >= 39 || m.temperature < 35
      return {
        ...p,
        heartRate: m.frequence_cardiaque,
        oxygen: m.spo2,
        temperature: m.temperature,
        lastSeen: m.horodatage ? fmtEpoch(Number(m.horodatage)) : p.lastSeen,
        risk: critical ? 'Critique' : p.risk,
      }
    })
  },

  // FICHE PATIENT : GraphQL + REST + orchestrateur, en parallèle
  async patientDetail(id: string): Promise<PatientDetail | null> {
    const [gp, gf, ordo, profil, live] = await Promise.all([
      graphql<{ patients: GqlPatient[] }>(PATIENTS_QUERY),
      graphql<{ fichesIntervention: GqlFiche[] }>(FICHES_QUERY),
      request<any[]>(endpoints.prescriptions(id)).catch(() => null),
      request<Record<string, any>>(endpoints.patient(id)).catch(() => null),
      request<any[]>(`${endpoints.alerts}?limit=20&patient_id=${encodeURIComponent(id)}`).catch(() => null),
    ])
    const raw = gp?.patients.find(p => p.id === id)
    if (!raw) return null

    const name = `${raw.prenom} ${raw.nom}`
    return {
      patient: toPatient(raw),
      traitements: raw.traitements,
      alertes: (live ?? []).map((a, i) => toAlertItem(a, i, name)),
      ordonnances: (ordo ?? []).slice().sort((a, b) => String(b.date).localeCompare(String(a.date))),
      profil,
      interventions: (gf?.fichesIntervention ?? [])
        .filter(f => f.patientId === id)
        .map(toIntervention)
        .reverse(),
    }
  },

  // ALERTES : flux réel des capteurs, via l'orchestrateur (50 dernières)
  async alerts(): Promise<AlertItem[]> {
    const [raw, gql] = await Promise.all([
      request<any[]>(`${endpoints.alerts}?limit=50`),
      graphql<{ patients: GqlPatient[] }>(PATIENTS_QUERY),
    ])
    if (!raw) return demo ? mock.alerts : []

    const names = new Map<string, string>(
      (gql?.patients ?? []).map(p => [p.id, `${p.prenom} ${p.nom}`] as [string, string])
    )

    return raw.map((a, i) => toAlertItem(a, i, names.get(String(a.patient_id)) ?? String(a.patient_id)))
  },

  // INTERVENTIONS : GraphQL, plus récentes en premier
  async interventions(): Promise<Intervention[]> {
    const r = await graphql<{ fichesIntervention: GqlFiche[] }>(FICHES_QUERY)
    if (!r) return demo ? mock.interventions : []
    return r.fichesIntervention.map(toIntervention).reverse()
  },

  // MÉDECINS : REST
  async doctors(): Promise<Doctor[]> {
    const r = await request<Doctor[]>(endpoints.doctors)
    return r ?? []
  },

  // RENDEZ-VOUS : lecture filtrée selon le rôle
  async appointments(): Promise<Appointment[]> {
    const u = getSession()
    const isPatient = u?.role === 'patient'

    const [rdv, meds, gql] = await Promise.all([
      request<any[]>(endpoints.appointments),
      request<any[]>(endpoints.doctors),
      // le patient n'a pas accès à GraphQL (refusé par la gateway)
      isPatient ? Promise.resolve(null) : graphql<{ patients: GqlPatient[] }>(PATIENTS_QUERY),
    ])
    if (!rdv) return demo ? mock.appointments : []

    const doctors = new Map((meds ?? []).map(m => [String(pick(m, 'id')), m]))
    const patientNames = new Map<string, string>(
      (gql?.patients ?? []).map(p => [p.id, `${p.prenom} ${p.nom}`] as [string, string])
    )
    if (isPatient && u?.patientId) patientNames.set(u.patientId, u.name)

    const scoped = rdv.filter(r =>
      isPatient ? String(r.patient_id) === u?.patientId
      : u?.role === 'medecin' ? String(r.medecin_id) === u.medecinId
      : true
    )

    return scoped
      .map(r => toAppointment(r, doctors, patientNames))
      .sort((a, b) => `${b.date} ${b.time}`.localeCompare(`${a.date} ${a.time}`))
  },

  createAppointment(data: AppointmentInput) {
    return mutate(endpoints.appointments, 'POST', data)
  },

  // RendezVousModification : date, heure, motif
  updateAppointment(id: string, data: AppointmentInput) {
    return mutate(endpoints.appointment(id), 'PUT', {
      date: data.date,
      heure: data.heure,
      motif: data.motif,
    })
  },

  deleteAppointment(id: string) {
    return mutate(endpoints.appointment(id), 'DELETE')
  },

  // PORTAIL PATIENT : ordonnances et profil (REST)
  async prescriptions(patientId: string): Promise<any[]> {
    const r = await request<any[]>(endpoints.prescriptions(patientId))
    return r ?? []
  },

  async patientProfile(patientId: string): Promise<Record<string, any> | null> {
    return request<Record<string, any>>(endpoints.patient(patientId))
  },

  // PatientMiseAJour : coordonnées uniquement
  updatePatientProfile(
    patientId: string,
    data: { telephone: string; email: string; adresse: string; contact_urgence: string }
  ) {
    return mutate(endpoints.patient(patientId), 'PUT', {
      telephone: data.telephone,
      email: data.email,
      adresse: data.adresse,
      contact_urgence: data.contact_urgence,
    })
  },

  // ASSURANCE : dernier résultat de vérification des droits, par patient
  async coverage(): Promise<Coverage[]> {
    const [gp, gf] = await Promise.all([
      graphql<{ patients: GqlPatient[] }>(PATIENTS_QUERY),
      graphql<{ fichesIntervention: GqlFiche[] }>(FICHES_QUERY),
    ])

    if (!gp) {
      return demo
        ? mock.patients.map(p => ({
            patientId: p.id, name: p.name, initials: p.initials,
            state: 'ouverts' as const, rate: 80, checkedAt: '—', ficheId: null,
          }))
        : []
    }

    const latest = new Map<string, GqlFiche>()
    for (const f of gf?.fichesIntervention ?? []) {
      const prev = latest.get(f.patientId)
      if (!prev || f.creeeLe > prev.creeeLe) latest.set(f.patientId, f)
    }

    return scopePatients(gp.patients).map(p => {
      const f = latest.get(p.id)
      return {
        patientId: p.id,
        name: `${p.prenom} ${p.nom}`,
        initials: `${p.prenom[0] ?? ''}${p.nom[0] ?? ''}`.toUpperCase(),
        state: !f ? 'aucune' : f.droitsOuverts ? 'ouverts' : 'non_verifies',
        rate: f?.tauxRemboursement ?? 0,
        checkedAt: f ? fmtDate(f.creeeLe) : '—',
        ficheId: f?.id ?? null,
      } as Coverage
    })
  },

  // ORCHESTRATION : déclenche le workflow de prise en charge
  declencherWorkflow(patientId: string, message?: string, niveau: 'CRITIQUE' | 'AVERTISSEMENT' = 'CRITIQUE') {
    return mutate(endpoints.triggerWorkflow, 'POST', {
      patient_id: patientId,
      niveau,
      ...(message ? { message } : {}),
    })
  },

  async workflows(): Promise<any[]> {
    const r = await request<any[]>(endpoints.workflows)
    return r ?? []
  },

  isDemo: demo || !base,
}