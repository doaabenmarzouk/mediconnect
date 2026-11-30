import { useEffect, useState } from 'react'
import { Pill } from 'lucide-react'
import { api } from '../api/client'
import type { Doctor } from '../api/client'
import type { User } from '../api/auth'
import SectionTitle from '../components/SectionTitle'

type Ordonnance = {
  id: number
  patient_id: string
  medecin_id: string
  date: string
  medicaments: Record<string, any>[]
}

const medLine = (m: Record<string, any>) => {
  const parts = [m.nom, m.dosage, m.duree ?? m.duree_jours].filter(Boolean)
  return parts.length ? parts.join(' · ') : JSON.stringify(m)
}

export default function Prescriptions({ user }: { user: User }) {
  const [rows, setRows] = useState<Ordonnance[]>([])
  const [doctors, setDoctors] = useState<Doctor[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!user.patientId) { setLoading(false); return }
    Promise.all([api.prescriptions(user.patientId), api.doctors().catch(() => [] as Doctor[])])
      .then(([r, d]) => {
        setRows((r as Ordonnance[]).slice().sort((a, b) => b.date.localeCompare(a.date)))
        setDoctors(d)
        setError(null)
      })
      .catch(e => setError(e instanceof Error ? e.message : String(e)))
      .finally(() => setLoading(false))
  }, [user.patientId])

  const doctorName = (id: string) => doctors.find(d => d.id === id)?.nom ?? id

  return (
    <>
      <SectionTitle title="Mes ordonnances" sub="Historique de vos prescriptions." />

      {loading && <div className="empty">Chargement des ordonnances…</div>}
      {error && <div className="empty">Erreur de chargement : {error}</div>}
      {!loading && !error && rows.length === 0 && <div className="empty">Aucune ordonnance.</div>}

      <div className="panel">
        {rows.map(o => (
          <div className="doc-row" key={o.id}>
            <div className="doc-icon"><Pill /></div>
            <div>
              <b>Ordonnance n°{o.id} · {o.date}</b>
              <small>{doctorName(o.medecin_id)}</small>
              {(o.medicaments ?? []).map((m, i) => (
                <small key={i} style={{ display: 'block' }}>• {medLine(m)}</small>
              ))}
            </div>
          </div>
        ))}
      </div>
    </>
  )
}