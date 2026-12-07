import { useEffect, useMemo, useState } from 'react'

import {
  Users,
  CalendarCheck,
  AlertTriangle,
  ArrowRight,
  HeartPulse,
  Plus,
  Ambulance,
} from 'lucide-react'

import { api, friendlyError } from '../api/client'
import {
  ageMesure,
  capteurActif,
  etatConstantes,
  groupIncidents,
} from '../api/alertUtils'
import type { Etat } from '../api/alertUtils'

import type {
  Patient,
  Appointment,
  AlertItem,
  Intervention,
} from '../types'

import type { User } from '../api/auth'

import Badge from '../components/Badge'
import SectionTitle from '../components/SectionTitle'

type DashboardProps = {
  go: (page: string) => void
  user: User
}

const REFRESH_MS = 10000

const ROLE_LABEL: Record<string, string> = {
  medecin: 'MÉDECIN',
  admin: 'ADMINISTRATEUR',
  patient: 'PATIENT',
}

const RISK_ORDER: Record<string, number> = {
  Critique: 0,
  Élevé: 1,
  Modéré: 2,
  Faible: 3,
}

const SEVERITY_ORDER: Record<string, number> = {
  Critique: 0,
  Élevée: 1,
  Modérée: 2,
}

const ETAT_ORDER: Record<Etat, number> = {
  Critique: 0,
  Attention: 1,
  Normal: 2,
}

const hasValue = (n: number) => Number.isFinite(n) && n > 0

// 0 = aucune mesure reçue du capteur
const hasMeasure = (p: Patient) => hasValue(p.heartRate) || hasValue(p.oxygen)

// Même règle que le service de télémétrie (detection.py)
const etatOf = (p: Patient): Etat => (hasMeasure(p) ? etatConstantes(p) : 'Normal')

const etatTone = (e: Etat) =>
  e === 'Critique' ? 'danger' : e === 'Attention' ? 'warning' : 'success'

const isInactive = (status: string) =>
  ['annulé', 'annule', 'terminé', 'termine'].includes(status.toLowerCase())

const isClosed = (status: string) => /termin|clotur/i.test(status)

const pad = (n: number) => String(n).padStart(2, '0')

// Date et heure locales au format « YYYY-MM-DD HH:MM », comparable à date + heure d'un RDV
const nowKey = () => {
  const d = new Date()
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}

export default function Dashboard({ go, user }: DashboardProps) {

  const [patients, setPatients] = useState<Patient[]>([])
  const [appointments, setAppointments] = useState<Appointment[]>([])
  const [alerts, setAlerts] = useState<AlertItem[]>([])
  const [interventions, setInterventions] = useState<Intervention[]>([])

  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  // Fait avancer l'affichage (« il y a 12 s ») entre deux chargements
  const [, setTick] = useState(0)
  useEffect(() => {
    const id = setInterval(() => setTick(t => t + 1), 5000)
    return () => clearInterval(id)
  }, [])

  // Chargement initial puis actualisation automatique
  useEffect(() => {

    let active = true
    let first = true
    let timer: ReturnType<typeof setTimeout> | undefined

    async function loadDashboard() {

      if (!document.hidden || first) {
        // allSettled : un service en panne n'empêche pas d'afficher les autres
        const results = await Promise.allSettled([
          api.patients(),
          api.appointments(),
          api.alerts(),
          api.interventions(),
        ])

        if (!active) return

        const [p, a, al, iv] = results

        if (p.status === 'fulfilled') setPatients(p.value)
        if (a.status === 'fulfilled') setAppointments(a.value)
        if (al.status === 'fulfilled') setAlerts(al.value)
        if (iv.status === 'fulfilled') setInterventions(iv.value)

        const failed = results.filter(
          (r): r is PromiseRejectedResult => r.status === 'rejected'
        )

        setError(
          failed.length === 0
            ? null
            : failed.length === results.length
              ? friendlyError(failed[0].reason)
              : 'Certaines données sont momentanément indisponibles.'
        )

        setLoading(false)
        first = false
      }

      if (active) timer = setTimeout(loadDashboard, REFRESH_MS)
    }

    loadDashboard()

    return () => {
      active = false
      if (timer) clearTimeout(timer)
    }

  }, [])

  // ------------------------------------------------
  // Rendez-vous
  // ------------------------------------------------

  const now = nowKey()
  const today = now.slice(0, 10)

  const activeAppointments = useMemo(
    () => appointments.filter(a => !isInactive(a.status)),
    [appointments]
  )

  const todayAppointments = activeAppointments.filter(a => a.date === today)

  // Prochains rendez-vous : à venir, du plus proche au plus lointain
  const upcoming = useMemo(
    () =>
      activeAppointments
        .filter(a => `${a.date} ${a.time}` >= now)
        .sort((a, b) =>
          `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`)
        )
        .slice(0, 4),
    [activeAppointments, now]
  )

  // ------------------------------------------------
  // Alertes : une alerte par mesure du capteur, regroupées en incidents
  // ------------------------------------------------

  const incidents = useMemo(() => groupIncidents(alerts), [alerts])

  const priorityIncidents = useMemo(
    () =>
      [...incidents].sort(
        (a, b) =>
          (SEVERITY_ORDER[a.severity] ?? 9) - (SEVERITY_ORDER[b.severity] ?? 9) ||
          b.lastTs - a.lastTs
      ),
    [incidents]
  )

  const criticalIncidents = incidents.filter(a => a.severity === 'Critique').length

  // ------------------------------------------------
  // Patients : risque du dossier + état actuel des constantes
  // ------------------------------------------------

  const watched = patients.filter(
    p => p.risk === 'Critique' || p.risk === 'Élevé' || etatOf(p) !== 'Normal'
  ).length

  // État actuel d'abord, puis risque du dossier
  const topPatients = useMemo(
    () =>
      [...patients]
        .sort(
          (a, b) =>
            ETAT_ORDER[etatOf(a)] - ETAT_ORDER[etatOf(b)] ||
            (RISK_ORDER[a.risk] ?? 9) - (RISK_ORDER[b.risk] ?? 9)
        )
        .slice(0, 4),
    [patients]
  )

  // ------------------------------------------------
  // Interventions en cours (workflow d'alerte)
  // ------------------------------------------------

  const openInterventions = useMemo(
    () => interventions.filter(i => !isClosed(i.status)),
    [interventions]
  )

  // ------------------------------------------------
  // État des capteurs
  // ------------------------------------------------

  const lastMeasureTs = patients.reduce(
    (max, p) => Math.max(max, p.lastSeenTs ?? 0),
    0
  )

  const sensorsLive = capteurActif(lastMeasureTs || undefined)

  return (
    <>

      {/* HEADER */}

      <div className="welcome-row">

        <div>

          <div className="eyebrow">
            ESPACE {ROLE_LABEL[user.role] ?? String(user.role).toUpperCase()}
            <span className="live-pill">
              <i />
              {error && !loading ? 'DONNÉES PARTIELLES' : 'SYSTÈME OPÉRATIONNEL'}
            </span>
          </div>

          <h2>
            Bonjour, {user.name} <span>✦</span>
          </h2>

          <p>
            Voici un aperçu de votre activité aujourd'hui.
          </p>

        </div>

        <button
          className="btn primary"
          onClick={() => go('appointments')}
        >
          <Plus size={17} />
          Nouveau rendez-vous
        </button>

      </div>


      {/* ERREUR API */}

      {error && (
        <div className="empty">
          <AlertTriangle size={17} /> {error}
        </div>
      )}


      {/* STATISTIQUES */}

      <div className="stats-grid">

        <Stat
          icon={<Users />}
          label="Patients suivis"
          value={loading ? '...' : String(patients.length)}
          change={loading ? '—' : `${watched} à surveiller`}
          tone="blue"
          foot="Risque élevé ou constantes hors normes"
        />

        <Stat
          icon={<CalendarCheck />}
          label="Rendez-vous aujourd'hui"
          value={loading ? '...' : String(todayAppointments.length)}
          change="Planning"
          tone="purple"
          foot={`${activeAppointments.length} rendez-vous actifs`}
        />

        <Stat
          icon={<Ambulance />}
          label="Interventions en cours"
          value={loading ? '...' : String(openInterventions.length)}
          change="Urgences"
          tone="teal"
          foot="Prises en charge non clôturées"
        />

        <Stat
          icon={<AlertTriangle />}
          label="Incidents d'alerte"
          value={loading ? '...' : String(incidents.length)}
          change={`${criticalIncidents} critiques`}
          tone="red"
          foot={`${alerts.length} mesures anormales regroupées`}
        />

      </div>


      {/* ALERTES ET PATIENTS */}

      <div className="dashboard-grid">

        {/* ALERTES */}

        <section className="panel alerts-panel">

          <SectionTitle
            title="Alertes prioritaires"
            sub="Événements nécessitant votre attention"
            action={
              <button
                className="text-link"
                onClick={() => go('monitoring')}
              >
                Tout voir <ArrowRight size={14} />
              </button>
            }
          />

          {loading ? (

            <p>Chargement des alertes...</p>

          ) : priorityIncidents.length === 0 ? (

            <p className="empty-state">
              Aucune alerte enregistrée.
            </p>

          ) : (

            priorityIncidents.slice(0, 3).map(a => (

              <div className="alert-row" key={a.id}>

                <div
                  className={`alert-symbol ${
                    a.severity === 'Critique'
                      ? 'critical'
                      : a.severity === 'Élevée'
                      ? 'high'
                      : 'medium'
                  }`}
                >
                  <AlertTriangle size={17} />
                </div>

                <div className="alert-content">

                  <b>
                    {a.type}
                    {a.count > 1 ? ` · × ${a.count}` : ''}
                  </b>

                  <span>{a.patient}</span>

                  <small>{a.detail}</small>

                </div>

                <div className="alert-meta">

                  <Badge
                    tone={
                      a.severity === 'Critique'
                        ? 'danger'
                        : a.severity === 'Élevée'
                        ? 'warning'
                        : 'info'
                    }
                  >
                    {a.severity}
                  </Badge>

                  <small>{a.time}</small>

                </div>

              </div>

            ))

          )}

        </section>


        {/* PATIENTS */}

        <section className="panel">

          <SectionTitle
            title="Patients prioritaires"
            sub="Classés par état actuel puis par risque"
            action={
              <button
                className="text-link"
                onClick={() => go('patients')}
              >
                Voir tous <ArrowRight size={14} />
              </button>
            }
          />

          <div className="table-wrap">

            <table>

              <thead>
                <tr>
                  <th>Patient</th>
                  <th>État de santé</th>
                  <th>Fréquence cardiaque</th>
                  <th>Risque du dossier</th>
                  <th>État actuel</th>
                </tr>
              </thead>

              <tbody>

                {loading ? (

                  <tr>
                    <td colSpan={5}>Chargement...</td>
                  </tr>

                ) : topPatients.length === 0 ? (

                  <tr>
                    <td colSpan={5}>
                      Aucun patient enregistré.
                    </td>
                  </tr>

                ) : (

                  topPatients.map(p => (

                    <tr key={p.id}>

                      <td>

                        <div className="patient-cell">

                          <div className="avatar">
                            {p.initials}
                          </div>

                          <div>
                            <b>{p.name}</b>
                            <small>{p.id}</small>
                          </div>

                        </div>

                      </td>

                      <td>{p.condition}</td>

                      <td>
                        <span className="heart-rate">
                          <HeartPulse size={14} />
                          {hasValue(p.heartRate) ? `${p.heartRate} bpm` : '—'}
                        </span>
                      </td>

                      <td>

                        <Badge
                          tone={
                            p.risk === 'Critique'
                              ? 'danger'
                              : p.risk === 'Élevé'
                              ? 'warning'
                              : 'success'
                          }
                        >
                          {p.risk}
                        </Badge>

                      </td>

                      <td>
                        {hasMeasure(p) ? (
                          <Badge tone={etatTone(etatOf(p))}>
                            {etatOf(p)}
                          </Badge>
                        ) : (
                          '—'
                        )}
                      </td>

                    </tr>

                  ))

                )}

              </tbody>

            </table>

          </div>

        </section>

      </div>


      {/* RENDEZ-VOUS ET INTERVENTIONS */}

      <div className="dashboard-grid lower-grid">

        <section className="panel agenda-panel">

          <SectionTitle
            title="Prochains rendez-vous"
            sub="Votre agenda médical"
            action={
              <button
                className="text-link"
                onClick={() => go('appointments')}
              >
                Planning <ArrowRight size={14} />
              </button>
            }
          />

          {loading ? (

            <p>Chargement des rendez-vous...</p>

          ) : upcoming.length === 0 ? (

            <p className="empty-state">
              Aucun rendez-vous à venir.
            </p>

          ) : (

            upcoming.map(a => (

              <div className="agenda-row" key={a.id}>

                <div className="time-block">
                  <b>{a.time}</b>
                  <small>{a.date}</small>
                </div>

                <div className="agenda-info">
                  <b>{a.patient}</b>
                  <small>
                    {a.department} · {a.doctor}
                  </small>
                </div>

                <span className="agenda-status">
                  {a.status}
                </span>

              </div>

            ))

          )}

        </section>

        <section className="panel agenda-panel">

          <SectionTitle
            title="Interventions en cours"
            sub="Prises en charge déclenchées par les alertes"
            action={
              <button
                className="text-link"
                onClick={() => go('interventions')}
              >
                Voir tout <ArrowRight size={14} />
              </button>
            }
          />

          {loading ? (

            <p>Chargement des interventions...</p>

          ) : openInterventions.length === 0 ? (

            <p className="empty-state">
              Aucune intervention en cours.
            </p>

          ) : (

            openInterventions.slice(0, 4).map(f => (

              <div className="agenda-row" key={f.id}>

                <div className="time-block">
                  <b>{f.id}</b>
                  <small>{f.createdAt}</small>
                </div>

                <div className="agenda-info">
                  <b>{f.patient}</b>
                  <small>{f.trigger}</small>
                </div>

                <span className="agenda-status">
                  {f.coverage}
                </span>

              </div>

            ))

          )}

        </section>

      </div>


      {/* FOOTER */}

      <div className="footnote">

        <span>
          <i className="pulse-dot" />
          {loading
            ? 'Synchronisation...'
            : `Actualisation automatique toutes les ${REFRESH_MS / 1000} s`}
          {!loading && lastMeasureTs > 0 && (
            <>
              {' · '}
              {sensorsLive ? 'Capteurs actifs' : 'Capteurs inactifs'}
              {' '}
              (dernière mesure {ageMesure(lastMeasureTs)})
            </>
          )}
        </span>

        <span>
          Utilisateur : {user.name} · {ROLE_LABEL[user.role] ?? String(user.role)}
        </span>

      </div>

    </>
  )
}


// COMPOSANT STATISTIQUE

function Stat({
  icon,
  label,
  value,
  change,
  tone,
  foot,
}: {
  icon: React.ReactNode
  label: string
  value: string
  change: string
  tone: string
  foot: string
}) {

  return (

    <div className="stat-card">

      <div className="stat-top">

        <div className={`stat-icon ${tone}`}>
          {icon}
        </div>

        <span className={`stat-change ${tone}`}>
          {change}
        </span>

      </div>

      <div className="stat-value">
        {value}
      </div>

      <div className="stat-label">
        {label}
      </div>

      <div className="stat-foot">
        {foot}
      </div>

    </div>

  )
}