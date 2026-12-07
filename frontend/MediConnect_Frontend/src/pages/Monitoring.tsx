import { useEffect, useMemo, useState } from 'react'
import {
  Activity,
  HeartPulse,
  Wind,
  Thermometer,
  AlertTriangle,
  Radio,
  Wifi,
  Lock,
} from 'lucide-react'
import { api, friendlyError } from '../api/client'
import type { User } from '../api/auth'
import type { Patient, AlertItem } from '../types'
import Badge from '../components/Badge'
import SectionTitle from '../components/SectionTitle'

const REFRESH_MS = 5000
const MAX_ALERTS = 10

// Seuils d'affichage. Ils doivent rester alignés avec ceux du service gRPC
// (le service détecte et émet les alertes, l'écran ne fait que les surligner).
const THRESHOLDS = {
  heartRate: { min: 50, max: 120 },
  oxygen: { min: 94 },
  temperature: { min: 35, max: 38 },
}

// 0 = aucune mesure reçue pour ce patient
const hasValue = (n: number) => Number.isFinite(n) && n > 0

const isHeartAlert = (v: number) =>
  hasValue(v) && (v > THRESHOLDS.heartRate.max || v < THRESHOLDS.heartRate.min)

const isOxygenAlert = (v: number) => hasValue(v) && v < THRESHOLDS.oxygen.min

const isTempAlert = (v: number) =>
  hasValue(v) && (v >= THRESHOLDS.temperature.max || v < THRESHOLDS.temperature.min)

const RISK_ORDER: Record<string, number> = {
  Critique: 0,
  Élevé: 1,
  Modéré: 2,
  Faible: 3,
}

export default function Monitoring({ user }: { user: User }) {
  // Page réservée au personnel médical (télémétrie de tous les patients)
  const staff = user.role === 'medecin' || user.role === 'admin'

  const [patients, setPatients] = useState<Patient[]>([])
  const [alerts, setAlerts] = useState<AlertItem[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [updatedAt, setUpdatedAt] = useState<string>('—')

  useEffect(() => {
    if (!staff) {
      setLoading(false)
      return
    }

    let active = true
    let timer: ReturnType<typeof setTimeout> | undefined

    const refresh = async () => {
      // Inutile d'interroger le serveur quand l'onglet est caché
      if (!document.hidden) {
        try {
          const [p, a] = await Promise.all([api.patients(), api.alerts()])

          if (!active) return

          setPatients(p)
          setAlerts(a)
          setError(null)
          setUpdatedAt(new Date().toLocaleTimeString('fr-FR'))
        } catch (e) {
          if (active) setError(friendlyError(e))
        } finally {
          if (active) setLoading(false)
        }
      }

      // Le tour suivant démarre APRÈS la fin du précédent :
      // pas de requêtes qui se chevauchent si le serveur est lent.
      if (active) timer = setTimeout(refresh, REFRESH_MS)
    }

    refresh()

    return () => {
      active = false
      if (timer) clearTimeout(timer)
    }
  }, [staff])

  // Patients les plus à risque en premier
  const sortedPatients = useMemo(
    () =>
      [...patients].sort(
        (a, b) => (RISK_ORDER[a.risk] ?? 9) - (RISK_ORDER[b.risk] ?? 9)
      ),
    [patients]
  )

  // Alertes les plus récentes en premier
  const recentAlerts = useMemo(
    () =>
      [...alerts]
        .sort((a, b) => (b.timestamp ?? 0) - (a.timestamp ?? 0))
        .slice(0, MAX_ALERTS),
    [alerts]
  )

  const atRisk = patients.filter(
    p => p.risk === 'Critique' || p.risk === 'Élevé'
  ).length

  if (!staff) {
    return (
      <div className="empty-state">
        <Lock size={32} />
        <b>Accès réservé au personnel médical</b>
        <span>Cette page n’est pas disponible pour votre profil.</span>
      </div>
    )
  }

  return (
    <>
      <div className="monitor-hero">
        <div>
          <div className="live-pill">
            <i /> {error ? 'CONNEXION PERDUE' : 'TÉLÉMÉTRIE ACTIVE'}
          </div>
          <h2>Surveillance à domicile</h2>
          <p>Suivi des constantes biométriques et détection des seuils critiques.</p>
        </div>
        <div className="monitor-orb"><Activity size={34} /><span>LIVE</span></div>
      </div>

      <div className="stats-grid">
        <Metric label="Patients suivis" value={String(patients.length)} icon={<Radio />} tone="blue" />
        <Metric label="Patients à risque élevé" value={String(atRisk)} icon={<Activity />} tone="teal" />
        <Metric label="Alertes récentes" value={String(alerts.length)} icon={<AlertTriangle />} tone="red" />
        <Metric label="Dernière mise à jour" value={updatedAt} icon={<Wifi />} tone="purple" />
      </div>

      <SectionTitle
        title="Patients sous télésurveillance"
        sub="Dernières constantes reçues depuis les capteurs connectés."
      />

      {loading && <div className="empty">Chargement des constantes…</div>}

      {error && (
        <div className="empty">
          {error}
          {patients.length > 0 && ' Les dernières valeurs connues restent affichées.'}
        </div>
      )}

      {!loading && !error && patients.length === 0 && (
        <div className="empty">Aucun patient sous télésurveillance.</div>
      )}

      <div className="vitals-grid">
        {sortedPatients.map(p => (
          <div className="panel vital-card" key={p.id}>
            <div className="vital-head">
              <div className="patient-cell">
                <div className="avatar">{p.initials}</div>
                <div>
                  <b>{p.name}</b>
                  <small>{p.id}</small>
                </div>
              </div>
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
            </div>

            {/* Le capteur IoT envoie 3 mesures : pouls, SpO₂, température */}
            <div className="vital-values">
              <Vital
                icon={<HeartPulse />}
                label="Pouls"
                value={hasValue(p.heartRate) ? `${p.heartRate}` : '—'}
                unit="bpm"
                alert={isHeartAlert(p.heartRate)}
              />
              <Vital
                icon={<Wind />}
                label="SpO₂"
                value={hasValue(p.oxygen) ? `${p.oxygen}` : '—'}
                unit="%"
                alert={isOxygenAlert(p.oxygen)}
              />
              <Vital
                icon={<Thermometer />}
                label="Température"
                value={hasValue(p.temperature) ? `${p.temperature}` : '—'}
                unit="°C"
                alert={isTempAlert(p.temperature)}
              />
            </div>

            <div className="vital-foot">
              <span><i className="pulse-dot" /> Dernière mesure</span>
              <small>{p.lastSeen}</small>
            </div>
          </div>
        ))}
      </div>

      {recentAlerts.length > 0 && (
        <>
          <SectionTitle
            title="Alertes récentes"
            sub="Seuils critiques détectés par la télésurveillance."
          />
          <div className="panel">
            {recentAlerts.map(a => (
              <div className="appointment-card" key={a.id}>
                <div className="date-tile"><b>{a.type}</b><small>{a.time}</small></div>
                <div className="appointment-main">
                  <b>{a.patient}</b>
                  <span>{a.detail}</span>
                </div>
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
              </div>
            ))}
          </div>
        </>
      )}

      <p className="page-hint">
        {api.isDemo
          ? 'Mode démonstration : données fictives.'
          : `Actualisation automatique toutes les ${REFRESH_MS / 1000} secondes.`}
      </p>
    </>
  )
}

function Metric({
  label, value, icon, tone,
}: { label: string; value: string; icon: React.ReactNode; tone: string }) {
  return (
    <div className="stat-card">
      <div className={`stat-icon ${tone}`}>{icon}</div>
      <div className="stat-value">{value}</div>
      <div className="stat-label">{label}</div>
    </div>
  )
}

function Vital({
  icon, label, value, unit, alert,
}: { icon: React.ReactNode; label: string; value: string; unit: string; alert?: boolean }) {
  return (
    <div className={`vital ${alert ? 'vital-alert' : ''}`}>
      <div>{icon}<span>{label}</span></div>
      <b>{value}<small> {unit}</small></b>
    </div>
  )
}