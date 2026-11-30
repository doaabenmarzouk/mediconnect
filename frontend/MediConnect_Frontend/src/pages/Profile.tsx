import { useEffect, useState } from 'react'
import { api } from '../api/client'
import type { User } from '../api/auth'
import SectionTitle from '../components/SectionTitle'

type Fiche = {
  id: string
  nom: string
  prenom: string
  date_naissance: string
  telephone: string
  email: string
  adresse: string
  contact_urgence: string
}

const EDITABLE: { key: 'telephone' | 'email' | 'adresse' | 'contact_urgence'; label: string }[] = [
  { key: 'telephone', label: 'Téléphone' },
  { key: 'email', label: 'E-mail' },
  { key: 'adresse', label: 'Adresse' },
  { key: 'contact_urgence', label: 'Contact d’urgence' },
]

export default function Profile({ user }: { user: User }) {
  const [data, setData] = useState<Fiche | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [info, setInfo] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!user.patientId) { setLoading(false); return }
    api.patientProfile(user.patientId)
      .then(d => { setData(d as Fiche | null); setError(null) })
      .catch(e => setError(e instanceof Error ? e.message : String(e)))
      .finally(() => setLoading(false))
  }, [user.patientId])

  const save = async () => {
    if (!data || !user.patientId) return
    setSaving(true)
    setInfo(null)
    try {
      const updated = await api.updatePatientProfile(user.patientId, data)
      if (updated) setData(updated as Fiche)
      setInfo('Profil mis à jour.')
    } catch (e) {
      setInfo(`Échec de la mise à jour : ${e instanceof Error ? e.message : String(e)}`)
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <SectionTitle title="Mon profil" sub="Consultez et mettez à jour vos coordonnées." />

      {loading && <div className="empty">Chargement du profil…</div>}
      {error && <div className="empty">Erreur de chargement : {error}</div>}
      {info && <p className="page-hint">{info}</p>}

      {data && (
        <div className="panel">
          <div className="modal" style={{ position: 'static', boxShadow: 'none', width: '100%', maxWidth: 560 }}>
            <label>Identifiant<input value={data.id} readOnly /></label>
            <label>Nom<input value={data.nom} readOnly /></label>
            <label>Prénom<input value={data.prenom} readOnly /></label>
            <label>Date de naissance<input value={data.date_naissance} readOnly /></label>

            {EDITABLE.map(f => (
              <label key={f.key}>{f.label}
                <input
                  value={data[f.key] ?? ''}
                  onChange={e => setData({ ...data, [f.key]: e.target.value })}
                />
              </label>
            ))}

            <small className="muted">L’identité (nom, prénom, date de naissance) n’est pas modifiable.</small>

            <div className="modal-actions">
              <button className="btn primary" onClick={save} disabled={saving}>
                {saving ? 'Enregistrement…' : 'Enregistrer'}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}