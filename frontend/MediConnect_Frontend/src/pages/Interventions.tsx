import { useCallback, useEffect, useState } from 'react'
import {
  FileCheck2,
  Clock3,
  ShieldCheck,
  Activity,
  AlertTriangle,
  X,
  Lock,
} from 'lucide-react'
import { api, friendlyError } from '../api/client'
import type { User } from '../api/auth'
import type { Intervention, Patient } from '../types'
import Badge from '../components/Badge'
import SectionTitle from '../components/SectionTitle'

const statusTone = (s: string): 'warning' | 'success' | 'info' =>
  /cours/i.test(s) ? 'warning' : /termin|résolu|resolu/i.test(s) ? 'success' : 'info'

// Les 4 étapes du workflow de la Partie A, avec le protocole de chaque service
type Step = { n: number; title: string; proto: string; text: string; ok: boolean }

const buildSteps = (i: Intervention): Step[] => {
  const hasRdv = /RDV n°\d+/.test(i.details)
  const hasAlert = i.trigger.trim().length > 0

  return [
    {
      n: 1,
      title: 'Alerte reçue',
      proto: 'gRPC',
      ok: hasAlert,
      text: hasAlert
        ? 'Constante critique détectée chez le patient'
        : 'Aucune alerte associée',
    },
    {
      n: 2,
      title: i.reimbursement > 0 ? 'Droits vérifiés' : 'Droits à vérifier',
      proto: 'SOAP',
      ok: i.reimbursement > 0,
      text:
        i.reimbursement > 0
          ? `Couverture confirmée (remboursement ${i.reimbursement} %)`
          : 'Droits d’assurance non vérifiés',
    },
    {
      n: 3,
      title: 'Prise en charge',
      proto: 'REST',
      ok: hasRdv,
      text: hasRdv
        ? 'Consultation d’urgence planifiée'
        : 'Aucun rendez-vous associé',
    },
    {
      n: 4,
      title: 'Fiche consolidée',
      proto: 'GraphQL',
      ok: true,
      text: 'Dossier complet disponible pour le médecin',
    },
  ]
}

type Level = 'CRITIQUE' | 'AVERTISSEMENT'

export default function Interventions({ user }: { user: User }) {
  // Accès réservé au personnel médical (le patient n'a pas cette page)
  const staff = user.role === 'medecin' || user.role === 'admin'

  const [items, setItems] = useState<Intervention[]>([])
  const [selected, setSelected] = useState<Intervention | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  // Déclenchement du workflow
  const [showForm, setShowForm] = useState(false)
  const [patients, setPatients] = useState<Patient[]>([])
  const [patientId, setPatientId] = useState('')
  const [level, setLevel] = useState<Level>('CRITIQUE')
  const [message, setMessage] = useState('')
  const [triggering, setTriggering] = useState(false)
  const [triggerMsg, setTriggerMsg] = useState<string | null>(null)

  // Charge la liste. selectFirst = true après un déclenchement :
  // on sélectionne alors la nouvelle fiche (la plus récente).
  const load = useCallback(async (selectFirst = false) => {
    try {
      const d = await api.interventions()
      setItems(d)
      setSelected(prev =>
        selectFirst
          ? d[0] ?? null
          : d.find(x => x.id === prev?.id) ?? d[0] ?? null
      )
      setError(null)
    } catch (e) {
      setError(friendlyError(e))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    if (!staff) {
      setLoading(false)
      return
    }

    load()

    api
      .patients()
      .then(list => {
        setPatients(list)
        if (list[0]) setPatientId(list[0].id)
      })
      .catch(() => { /* le formulaire affichera une liste vide */ })
  }, [staff, load])

  if (!staff) {
    return (
      <div className="empty-state">
        <Lock size={32} />
        <b>Accès réservé au personnel médical</b>
        <span>Cette page n’est pas disponible pour votre profil.</span>
      </div>
    )
  }

  const openForm = () => {
    setTriggerMsg(null)
    setLevel('CRITIQUE')
    setMessage('')
    setShowForm(true)
  }

  const declencher = async (e?: React.FormEvent) => {
    e?.preventDefault()

    if (!patientId) {
      setTriggerMsg('Veuillez sélectionner un patient.')
      return
    }

    setTriggering(true)
    setTriggerMsg(null)

    try {
      if (api.isDemo) {
        // Démo : on simule la fiche produite par le workflow
        const p = patients.find(x => x.id === patientId)
        const now = new Date().toISOString().replace('T', ' ').slice(0, 16)

        const fiche: Intervention = {
          id: `FI-${Date.now().toString().slice(-5)}`,
          patient: p?.name ?? patientId,
          trigger: message.trim() || `Alerte ${level.toLowerCase()} simulée`,
          status: 'En cours',
          coverage: 'Droits ouverts (80 %)',
          reimbursement: 80,
          createdAt: now,
          details: `${user.name} · arrivée estimée 15 min · RDV n°${Date.now().toString().slice(-4)}`,
        }

        setItems(prev => [fiche, ...prev])
        setSelected(fiche)
      } else {
        await api.declencherWorkflow(
          patientId,
          message.trim() || undefined,
          level
        )

        await load(true)
      }

      setShowForm(false)
      setTriggerMsg('Alerte traitée : nouvelle fiche d’intervention créée.')
    } catch (err) {
      setTriggerMsg(`Échec du traitement : ${friendlyError(err)}`)
    } finally {
      setTriggering(false)
    }
  }

  return (
    <>
      <SectionTitle
        title="Fiches d’intervention"
        sub="Suivez les prises en charge déclenchées par les alertes médicales."
        action={
          <button className="btn primary" onClick={openForm}>
            <AlertTriangle size={16} /> Simuler une alerte
          </button>
        }
      />

      {triggerMsg && (
        <p className="page-hint">
          {triggerMsg}
          <button type="button" onClick={() => setTriggerMsg(null)} title="Fermer">
            <X size={14} />
          </button>
        </p>
      )}

      <div className="intervention-layout">
        <div className="panel intervention-list">
          {loading && <div className="empty">Chargement des interventions…</div>}
          {error && (
            <div className="empty">
              Erreur de chargement : {error}
              <button type="button" className="btn secondary" onClick={() => load()}>
                Réessayer
              </button>
            </div>
          )}
          {!loading && !error && items.length === 0 && (
            <div className="empty">Aucune fiche d’intervention.</div>
          )}

          {items.map(x => (
            <button
              className={`intervention-item ${selected?.id === x.id ? 'selected' : ''}`}
              key={x.id}
              onClick={() => setSelected(x)}
            >
              <div className="intervention-icon"><FileCheck2 /></div>
              <div className="intervention-info">
                <b>{x.id} · {x.patient}</b>
                <span>{x.trigger}</span>
                <small>{x.createdAt}</small>
              </div>
              <Badge tone={statusTone(x.status)}>{x.status}</Badge>
            </button>
          ))}
        </div>

        <div className="panel intervention-detail">
          {selected ? (
            <>
              <div className="detail-top">
                <div>
                  <span className="eyebrow">DOSSIER D’INTERVENTION</span>
                  <h2>{selected.id}</h2>
                </div>
                <Badge tone={statusTone(selected.status)}>{selected.status}</Badge>
              </div>

              <h3>{selected.patient}</h3>
              <p className="detail-trigger"><Activity size={17} />{selected.trigger}</p>

              <div className="workflow">
                {buildSteps(selected).map(s => (
                  <div className={`workflow-step ${s.ok ? 'done' : 'current'}`} key={s.n}>
                    <i>{s.n}</i>
                    <div>
                      <b>{s.title} <small>· {s.proto}</small></b>
                      <small>{s.text}</small>
                    </div>
                  </div>
                ))}
              </div>

              <div className="coverage-box">
                <div><ShieldCheck /><span>Couverture assurance</span></div>
                <b>{selected.coverage}</b>
                <div className="coverage-rate">
                  <span>Taux de remboursement</span>
                  <strong>{selected.reimbursement}%</strong>
                </div>
              </div>

              <p className="detail-description"><Clock3 size={15} /> {selected.details}</p>
            </>
          ) : (
            <div className="empty-state">
              <FileCheck2 size={32} />
              <b>Sélectionnez une intervention</b>
              <span>Le détail de la prise en charge apparaîtra ici.</span>
            </div>
          )}
        </div>
      </div>

      {/* FORMULAIRE DE DÉCLENCHEMENT */}

      {showForm && (
        <div
          className="modal-backdrop"
          onClick={() => !triggering && setShowForm(false)}
        >
          <form
            onSubmit={declencher}
            className="modal"
            onClick={e => e.stopPropagation()}
          >
            <div className="modal-head">
              <div>
                <h3>Simuler une alerte médicale</h3>
                <p>
                  Le workflow vérifie les droits, planifie une consultation
                  d’urgence et crée la fiche.
                </p>
              </div>

              <button
                type="button"
                onClick={() => setShowForm(false)}
                disabled={triggering}
                title="Fermer"
              >
                <X size={19} />
              </button>
            </div>

            <label>
              <span>Patient</span>
              <select value={patientId} onChange={e => setPatientId(e.target.value)}>
                <option value="">Sélectionner un patient</option>
                {patients.map(p => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.id})
                  </option>
                ))}
              </select>
            </label>

            <label>
              <span>Niveau de l’alerte</span>
              <select value={level} onChange={e => setLevel(e.target.value as Level)}>
                <option value="CRITIQUE">Critique</option>
                <option value="AVERTISSEMENT">Avertissement</option>
              </select>
            </label>

            <label>
              <span>Message (facultatif)</span>
              <input
                value={message}
                onChange={e => setMessage(e.target.value)}
                placeholder="Ex. Tachycardie sévère détectée..."
                maxLength={200}
              />
            </label>

            {triggerMsg && <div className="demo-warning">{triggerMsg}</div>}

            <div className="modal-actions">
              <button
                type="button"
                className="btn secondary"
                onClick={() => setShowForm(false)}
                disabled={triggering}
              >
                Fermer
              </button>

              <button type="submit" className="btn primary" disabled={triggering}>
                {triggering ? 'Traitement en cours…' : 'Déclencher le workflow'}
              </button>
            </div>
          </form>
        </div>
      )}

      {api.isDemo && (
        <p className="page-hint">Les données affichées sont fictives en mode démonstration.</p>
      )}
    </>
  )
}