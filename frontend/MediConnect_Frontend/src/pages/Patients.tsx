import { useEffect, useMemo, useState } from 'react'
import { Search, Filter, ArrowUpRight, HeartPulse, MoreHorizontal } from 'lucide-react'
import { api } from '../api/client'
import type { Patient } from '../types'
import Badge from '../components/Badge'
import SectionTitle from '../components/SectionTitle'

export default function Patients({ query }: { query: string }) {
  const [data, setData] = useState<Patient[]>([])
  const [filter, setFilter] = useState('Tous')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    api.patients()
      .then(d => { if (active) { setData(d); setError(null) } })
      .catch(e => { if (active) setError(e instanceof Error ? e.message : String(e)) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [])

  const shown = useMemo(
    () =>
      data.filter(
        p =>
          `${p.name} ${p.id} ${p.condition}`.toLowerCase().includes(query.toLowerCase()) &&
          (filter === 'Tous' || p.risk === filter)
      ),
    [data, query, filter]
  )

  return (
    <>
      <SectionTitle
        title="Patients"
        sub="Consultez et suivez les dossiers des patients connectés."
        action={<button className="btn primary"><ArrowUpRight size={16} /> Exporter la liste</button>}
      />

      <div className="toolbar">
        <div className="searchbox">
          <Search size={17} />
          <input placeholder="Nom, identifiant ou pathologie..." value={query} readOnly />
        </div>
        <div className="filter-group">
          <Filter size={16} />
          {['Tous', 'Critique', 'Élevé', 'Modéré', 'Faible'].map(x => (
            <button className={filter === x ? 'filter-active' : ''} onClick={() => setFilter(x)} key={x}>
              {x}
            </button>
          ))}
        </div>
      </div>

      <section className="panel">
        <div className="table-wrap">
          <table className="large-table">
            <thead>
              <tr>
                <th>Patient</th>
                <th>Pathologie / suivi</th>
                <th>Fréquence cardiaque</th>
                <th>SpO₂</th>
                <th>Tension</th>
                <th>Niveau de risque</th>
                <th>Dernière activité</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {shown.map(p => (
                <tr key={p.id}>
                  <td>
                    <div className="patient-cell">
                      <div className="avatar">{p.initials}</div>
                      <div>
                        <b>{p.name}</b>
                        <small>{p.id} · {p.age} ans</small>
                      </div>
                    </div>
                  </td>
                  <td>{p.condition}</td>
                  <td>
                    <span className="heart-rate"><HeartPulse size={14} />{p.heartRate} bpm</span>
                  </td>
                  <td>{p.oxygen}%</td>
                  <td>{p.bloodPressure}</td>
                  <td>
                    <Badge
                      tone={
                        p.risk === 'Critique' ? 'danger'
                        : p.risk === 'Élevé' ? 'warning'
                        : p.risk === 'Modéré' ? 'info'
                        : 'success'
                      }
                    >
                      {p.risk}
                    </Badge>
                  </td>
                  <td className="muted">{p.lastSeen}</td>
                  <td><button className="kebab"><MoreHorizontal size={18} /></button></td>
                </tr>
              ))}
            </tbody>
          </table>

          {loading && <div className="empty">Chargement des patients…</div>}
          {error && <div className="empty">Erreur de chargement : {error}</div>}
          {!loading && !error && shown.length === 0 && (
            <div className="empty">Aucun patient ne correspond à votre recherche.</div>
          )}
        </div>
      </section>

      {api.isDemo && (
        <p className="page-hint">Les données affichées sont fictives en mode démonstration.</p>
      )}
    </>
  )
}