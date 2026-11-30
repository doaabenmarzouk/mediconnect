import { useEffect, useState } from 'react'
import { Activity, HeartPulse, Wind, Thermometer, AlertTriangle, Radio, Wifi } from 'lucide-react'
import { api } from '../api/client'
import type { Patient, AlertItem } from '../types'
import Badge from '../components/Badge'
import SectionTitle from '../components/SectionTitle'

const REFRESH_MS = 5000

const friendlyError = (e: unknown): string => {
  const m = e instanceof Error ? e.message : String(e)
  if (/Failed to fetch|NetworkError/i.test(m)) return 'Serveur injoignable. Nouvelle tentative automatique…'
  if (/HTTP 5\d\d/.test(m)) return 'Le service est momentanément indisponible.'
  if (/refusé/i.test(m)) return 'Accès refusé pour votre profil.'
  return m
}

export default function Monitoring() {
  const [patients, setPatients] = useState<Patient[]>([])
  const [alerts, setAlerts] = useState<AlertItem[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [updatedAt, setUpdatedAt] = useState<string>('—')

  useEffect(() => {
    let active = true

    const refresh = async () => {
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

    refresh()
    const timer = setInterval(refresh, REFRESH_MS)
    return () => {
      active = false
      clearInterval(timer)
    }
  }, [])

  const critical = patients.filter(p => p.risk === 'Critique' || p.risk === 'Élevé').length

  return (
    <>
      <div className="monitor-hero">
        <div>
          <div className="live-pill"><i /> {error ? 'CONNEXION PERDUE' : 'TÉLÉMÉTRIE ACTIVE'}</div>
          <h2>Surveillance à domicile</h2>
          <p>Suivi des constantes biométriques et détection des seuils critiques.</p>
        </div>
        <div className="monitor-orb"><Activity size={34} /><span>LIVE</span></div>
      </div>

      <div className="stats-grid">
        <Metric label="Patients suivis" value={String(patients.length)} icon={<Radio />} tone="blue" />
        <Metric label="Patients à risque élevé" value={String(critical)} icon={<Activity />} tone="teal" />
        <Metric label="Alertes actives" value={String(alerts.length)} icon={<AlertTriangle />} tone="red" />
        <Metric label="Dernière mise à jour" value={updatedAt} icon={<Wifi />} tone="purple" />
      </div>

      <SectionTitle
        title="Patients sous télésurveillance"
        sub="Dernières constantes reçues depuis les capteurs connectés."
      />

      {loading && <div className="empty">Chargement des constantes…</div>}
      {error && <div className="empty">{error}</div>}

      <div className="vitals-grid">
        {patients.map(p => (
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
                tone={p.risk === 'Critique' ? 'danger' : p.risk === 'Élevé' ? 'warning' : 'success'}
              >
                {p.risk}
              </Badge>
            </div>

            <div className="vital-values">
              <Vital icon={<HeartPulse />} label="Pouls" value={`${p.heartRate}`} unit="bpm" alert={p.heartRate > 120} />
              <Vital icon={<Wind />} label="SpO₂" value={`${p.oxygen}`} unit="%" alert={p.oxygen < 94} />
              <Vital icon={<Activity />} label="Tension" value={p.bloodPressure} unit="mmHg" />
              <Vital icon={<Thermometer />} label="Température" value={`${p.temperature}`} unit="°C" alert={p.temperature >= 38} />
            </div>

            <div className="vital-foot">
              <span><i className="pulse-dot" /> Dernière mesure</span>
              <small>{p.lastSeen}</small>
            </div>
          </div>
        ))}
      </div>

      {alerts.length > 0 && (
        <>
          <SectionTitle title="Alertes récentes" sub="Seuils critiques détectés par la télésurveillance." />
          <div className="panel">
            {alerts.map(a => (
              <div className="appointment-card" key={a.id}>
                <div className="date-tile"><b>{a.type}</b><small>{a.time}</small></div>
                <div className="appointment-main">
                  <b>{a.patient}</b>
                  <span>{a.detail}</span>
                </div>
                <Badge tone={a.severity === 'Critique' ? 'danger' : a.severity === 'Élevée' ? 'warning' : 'info'}>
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

function Metric({ label, value, icon, tone }: { label: string; value: string; icon: React.ReactNode; tone: string }) {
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