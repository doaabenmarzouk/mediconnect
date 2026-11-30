import { useEffect, useState } from 'react'
import { FileCheck2, Clock3, ShieldCheck, Activity, AlertTriangle } from 'lucide-react'
import { api } from '../api/client'
import type { Intervention } from '../types'
import Badge from '../components/Badge'
import SectionTitle from '../components/SectionTitle'

const statusTone = (s: string): 'warning' | 'success' | 'info' =>
  /cours/i.test(s) ? 'warning' : /termin|résolu|resolu/i.test(s) ? 'success' : 'info'

type Step = { n: number; title: string; text: string; ok: boolean }

const buildSteps = (i: Intervention): Step[] => {
  const hasRdv = /RDV n°\d+/.test(i.details)
  const hasAlert = i.trigger.trim().length > 0
  return [
    {
      n: 1,
      title: 'Alerte reçue',
      ok: hasAlert,
      text: hasAlert ? 'Constante critique détectée chez le patient' : 'Aucune alerte associée',
    },
    {
      n: 2,
      title: 'Droits vérifiés',
      ok: i.reimbursement > 0,
      text: i.reimbursement > 0
        ? `Couverture confirmée (remboursement ${i.reimbursement} %)`
        : 'Droits d’assurance non vérifiés',
    },
    {
      n: 3,
      title: 'Prise en charge',
      ok: hasRdv,
      text: hasRdv ? 'Consultation d’urgence planifiée' : 'Aucun rendez-vous associé',
    },
    {
      n: 4,
      title: 'Fiche consolidée',
      ok: true,
      text: 'Dossier complet disponible pour le médecin',
    },
  ]
}

export default function Interventions() {
  const [items, setItems] = useState<Intervention[]>([])
  const [selected, setSelected] = useState<Intervention | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [triggering, setTriggering] = useState(false)
  const [triggerMsg, setTriggerMsg] = useState<string | null>(null)

  const load = async () => {
    try {
      const d = await api.interventions()
      setItems(d)
      setSelected(d[0] ?? null)
      setError(null)
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
  }, [])

  const declencher = async () => {
    setTriggering(true)
    setTriggerMsg(null)
    try {
      await api.declencherWorkflow('12345678')
      await load()
      setTriggerMsg('Alerte traitée : nouvelle fiche d’intervention créée.')
    } catch (e) {
      setTriggerMsg(`Échec du traitement : ${e instanceof Error ? e.message : String(e)}`)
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
          <button className="btn primary" onClick={declencher} disabled={triggering}>
            <AlertTriangle size={16} /> {triggering ? 'Traitement en cours…' : 'Simuler une alerte'}
          </button>
        }
      />

      {triggerMsg && <p className="page-hint">{triggerMsg}</p>}

      <div className="intervention-layout">
        <div className="panel intervention-list">
          {loading && <div className="empty">Chargement des interventions…</div>}
          {error && <div className="empty">Erreur de chargement : {error}</div>}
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
                      <b>{s.title}</b>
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

      {api.isDemo && (
        <p className="page-hint">Les données affichées sont fictives en mode démonstration.</p>
      )}
    </>
  )
}