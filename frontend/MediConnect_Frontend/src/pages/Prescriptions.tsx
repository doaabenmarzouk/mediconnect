import { useEffect, useMemo, useState } from 'react'
import { Pill, Search, Lock } from 'lucide-react'
import { api, friendlyError } from '../api/client'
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

// Affichée uniquement en mode démo quand le backend ne renvoie rien
const DEMO_ROWS: Ordonnance[] = [
  {
    id: 1002,
    patient_id: 'demo',
    medecin_id: 'demo',
    date: '2026-10-12',
    medicaments: [
      { nom: 'Paracétamol', dosage: '1 g', duree_jours: 5 },
      { nom: 'Ibuprofène', dosage: '400 mg', duree_jours: 3 },
    ],
  },
  {
    id: 1001,
    patient_id: 'demo',
    medecin_id: 'demo',
    date: '2026-08-03',
    medicaments: [{ nom: 'Amoxicilline', dosage: '500 mg', duree_jours: 7 }],
  },
]

// Durée : « 7 » devient « 7 jours », « 3 semaines » reste tel quel
const fmtDuration = (m: Record<string, any>) => {
  const d = m.duree ?? m.duree_jours
  if (d === undefined || d === null || d === '') return ''
  return /^\d+$/.test(String(d)) ? `${d} jour${Number(d) > 1 ? 's' : ''}` : String(d)
}

const medLine = (m: Record<string, any>) => {
  const parts = [m.nom, m.dosage, fmtDuration(m)].filter(Boolean)
  return parts.length ? parts.join(' · ') : 'Médicament non précisé'
}

export default function Prescriptions({ user }: { user: User }) {
  // Page « Mon espace » : le patient consulte uniquement ses ordonnances
  const isPatient = user.role === 'patient'

  const [rows, setRows] = useState<Ordonnance[]>([])
  const [doctors, setDoctors] = useState<Doctor[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [search, setSearch] = useState('')

  useEffect(() => {
    if (!isPatient || !user.patientId) {
      setLoading(false)
      return
    }

    let active = true

    Promise.all([
      api.prescriptions(user.patientId),
      api.doctors().catch(() => [] as Doctor[]),
    ])
      .then(([r, d]) => {
        if (!active) return

        const list = (r as Ordonnance[]) ?? []

        setRows(list.length === 0 && api.isDemo ? DEMO_ROWS : list)
        setDoctors(d)
        setError(null)
      })
      .catch(e => {
        if (active) setError(friendlyError(e))
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    return () => {
      active = false
    }
  }, [isPatient, user.patientId])

  const doctorName = (id: string) =>
    doctors.find(d => String(d.id) === String(id))?.nom ?? id

  // Plus récentes d'abord, puis filtre par médicament ou médecin
  const visible = useMemo(() => {
    const q = search.trim().toLowerCase()

    return [...rows]
      .sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id)
      .filter(
        o =>
          !q ||
          doctorName(o.medecin_id).toLowerCase().includes(q) ||
          (o.medicaments ?? []).some(m => medLine(m).toLowerCase().includes(q))
      )
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, doctors, search])

  if (!isPatient) {
    return (
      <div className="empty-state">
        <Lock size={32} />
        <b>Page réservée aux patients</b>
        <span>Les médecins consultent les ordonnances depuis le dossier du patient.</span>
      </div>
    )
  }

  return (
    <>
      <SectionTitle title="Mes ordonnances" sub="Historique de vos prescriptions." />

      {!user.patientId && (
        <div className="empty">
          Aucun dossier patient n’est associé à votre compte.
        </div>
      )}

      {loading && <div className="empty">Chargement des ordonnances…</div>}
      {error && <div className="empty">Erreur de chargement : {error}</div>}

      {!loading && !error && user.patientId && rows.length === 0 && (
        <div className="empty">Aucune ordonnance.</div>
      )}

      {rows.length > 0 && (
        <div className="appointment-filters">
          <div className="appointment-search">
            <Search size={17} />
            <input
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Rechercher un médicament ou un médecin..."
            />
          </div>
        </div>
      )}

      {rows.length > 0 && (
        <div className="panel">
          {visible.length === 0 && (
            <div className="empty">Aucune ordonnance ne correspond à votre recherche.</div>
          )}

          {visible.map(o => (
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
      )}

      {api.isDemo && (
        <p className="page-hint">Les données affichées sont fictives en mode démonstration.</p>
      )}
    </>
  )
}