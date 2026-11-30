
import { useEffect, useState } from 'react'

import {
  Users,
  CalendarCheck,
  AlertTriangle,
  ArrowRight,
  HeartPulse,
  Plus,
} from 'lucide-react'

import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
} from 'recharts'

import { api } from '../api/client'

import type {
  Patient,
  Appointment,
  AlertItem,
} from '../types'

import type { User } from '../api/auth'

import Badge from '../components/Badge'
import SectionTitle from '../components/SectionTitle'

type DashboardProps = {
  go: (page: string) => void
  user: User
}

export default function Dashboard({ go, user }: DashboardProps) {

  const [patients, setPatients] = useState<Patient[]>([])
  const [appointments, setAppointments] = useState<Appointment[]>([])
  const [alerts, setAlerts] = useState<AlertItem[]>([])

  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  // Chargement des données depuis les API
  useEffect(() => {

    let active = true

    async function loadDashboard() {
      try {
        setLoading(true)
        setError(null)

        const [
          patientsData,
          appointmentsData,
          alertsData,
        ] = await Promise.all([
          api.patients(),
          api.appointments(),
          api.alerts(),
        ])

        if (!active) return

        setPatients(patientsData)
        setAppointments(appointmentsData)
        setAlerts(alertsData)

      } catch (err) {

        if (!active) return

        setError(
          err instanceof Error
            ? err.message
            : 'Erreur lors du chargement des données.'
        )

      } finally {

        if (active) setLoading(false)

      }
    }

    loadDashboard()

    return () => {
      active = false
    }

  }, [])

  // Informations de l'utilisateur connecté
  const userName = user.name
  const userTitle = user.title
  const userInitials = user.initials
  const userRole = user.role

  // Statistiques dynamiques
  const totalPatients = patients.length
  const totalAppointments = appointments.length
  const totalAlerts = alerts.length

  const criticalAlerts = alerts.filter(
    a => a.severity === 'Critique'
  ).length

  const monitoredPatients = patients.filter(
    p => p.heartRate > 100
  ).length

  // Rendez-vous du jour
  const today = new Date().toLocaleDateString('en-CA')

  const todayAppointments = appointments.filter(
    a => a.date === today
  )

  return (
    <>

      {/* HEADER */}

      <div className="welcome-row">

        <div>

          <div className="eyebrow">
            ESPACE {String(userRole)}
            <span className="live-pill">
              <i />
              SYSTÈME OPÉRATIONNEL
            </span>
          </div>

          <h2>
            Bonjour, {userTitle} {userName} <span>✦</span>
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
        <div className="panel" style={{ padding: 16, marginBottom: 20 }}>
          <AlertTriangle size={17} color="#dc2626" />
          <span style={{ color: '#dc2626', marginLeft: 8 }}>
            {error}
          </span>
        </div>
      )}


      {/* STATISTIQUES */}

      <div className="stats-grid">

        <Stat
          icon={<Users />}
          label="Patients suivis"
          value={loading ? '...' : String(totalPatients)}
          change="Données API"
          tone="blue"
          foot="Patients enregistrés"
        />

        <Stat
          icon={<CalendarCheck />}
          label="Rendez-vous aujourd'hui"
          value={loading ? '...' : String(todayAppointments.length)}
          change="Planning"
          tone="purple"
          foot={`${totalAppointments} rendez-vous au total`}
        />

        <Stat
          icon={<HeartPulse />}
          label="Patients sous surveillance"
          value={loading ? '...' : String(monitoredPatients)}
          change="Mesures disponibles"
          tone="teal"
          foot="Fréquence cardiaque supérieure à 100 bpm"
        />

        <Stat
          icon={<AlertTriangle />}
          label="Alertes à traiter"
          value={loading ? '...' : String(totalAlerts)}
          change={`${criticalAlerts} critiques`}
          tone="red"
          foot="Alertes reçues depuis le service"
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

          ) : alerts.length === 0 ? (

            <p className="empty-state">
              Aucune alerte enregistrée.
            </p>

          ) : (

            alerts.slice(0, 3).map(a => (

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

                  <b>{a.type}</b>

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
            title="Patients récemment suivis"
            sub="Vue rapide de vos patients"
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
                  <th>Risque</th>
                </tr>
              </thead>

              <tbody>

                {loading ? (

                  <tr>
                    <td colSpan={4}>Chargement...</td>
                  </tr>

                ) : patients.length === 0 ? (

                  <tr>
                    <td colSpan={4}>
                      Aucun patient enregistré.
                    </td>
                  </tr>

                ) : (

                  patients.slice(0, 4).map(p => (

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
                          {p.heartRate} bpm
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

                    </tr>

                  ))

                )}

              </tbody>

            </table>

          </div>

        </section>

      </div>


      {/* RENDEZ-VOUS */}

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

          ) : appointments.length === 0 ? (

            <p className="empty-state">
              Aucun rendez-vous enregistré.
            </p>

          ) : (

            appointments.slice(0, 4).map(a => (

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

      </div>


      {/* FOOTER */}

      <div className="footnote">

        <span>
          <i className="pulse-dot" />
          {loading
            ? 'Synchronisation...'
            : 'Données synchronisées'}
        </span>

        <span>
          Utilisateur : {userName} · {String(userRole)}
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
