import type { AlertItem } from '../types'

// ---------- 1. Regrouper les alertes répétées en incidents ----------

export type Incident = AlertItem & {
  count: number       // nombre d'alertes regroupées
  firstTs: number     // première alerte (ms)
  lastTs: number      // dernière alerte (ms)
}

/** Même patient + même type + même gravité, à moins de 60 s d'écart = un seul incident. */
export function groupIncidents(alerts: AlertItem[], windowMs = 60_000): Incident[] {
  const triees = [...alerts].sort((a, b) => (b.timestamp ?? 0) - (a.timestamp ?? 0))
  const incidents: Incident[] = []
  for (const a of triees) {
    const ts = a.timestamp ?? 0
    const existant = incidents.find(
      (i) => i.patient === a.patient && i.type === a.type && i.severity === a.severity &&
             i.firstTs - ts <= windowMs,
    )
    if (existant) {
      existant.count += 1
      existant.firstTs = Math.min(existant.firstTs, ts)
    } else {
      incidents.push({ ...a, count: 1, firstTs: ts, lastTs: ts })
    }
  }
  return incidents
}

// ---------- 2. Fraîcheur des mesures ----------

export const MESURE_ACTIVE_MS = 30_000

export function ageMesure(ts?: number, now = Date.now()): string {
  if (!ts) return '—'
  const s = Math.max(0, Math.round((now - ts) / 1000))
  if (s < 60) return `il y a ${s} s`
  if (s < 3600) return `il y a ${Math.round(s / 60)} min`
  return `il y a ${Math.round(s / 3600)} h`
}

export const capteurActif = (ts?: number, now = Date.now()) => !!ts && now - ts <= MESURE_ACTIVE_MS

// ---------- 3. Une seule règle d'état, celle de detection.py ----------

export type Etat = 'Normal' | 'Attention' | 'Critique'

export function etatConstantes(c: { heartRate: number; oxygen: number; temperature: number }): Etat {
  const { heartRate: fc, oxygen: spo2, temperature: t } = c
  if (fc === 0 && spo2 === 0) return 'Normal'                  // aucune mesure
  if (fc > 130 || fc < 40 || spo2 < 90 || t > 39 || t < 35) return 'Critique'
  if (fc > 100 || fc < 60 || spo2 < 95 || t > 37.5 || t < 36.1) return 'Attention'
  return 'Normal'
}