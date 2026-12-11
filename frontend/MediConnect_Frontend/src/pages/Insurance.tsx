import { useCallback, useEffect, useState } from 'react'
import {
  ShieldCheck, FileText, CheckCircle2, AlertTriangle, HelpCircle,
  XCircle, RefreshCw, History, X,
} from 'lucide-react'
import { api, friendlyError } from '../api/client'
import type { Coverage, CertifiedAct, VerificationResult } from '../api/client'
import type { User } from '../api/auth'
import type { Intervention } from '../types'
import Badge from '../components/Badge'
import SectionTitle from '../components/SectionTitle'

// Codes d'acte proposés (le taux de remboursement est décidé par le service SOAP)
const ACTES = [
  { code: 'C', label: 'C · Consultation généraliste' },
  { code: 'CS', label: 'CS · Consultation spécialisée' },
  { code: 'K50', label: 'K50 · Acte de chirurgie courante' },
]

export default function Insurance({ user }: { user: User }) {
  const [rows, setRows] = useState<Coverage[]>([])
  const [fiches, setFiches] = useState<Intervention[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [acte, setActe] = useState('C')
  const [checking, setChecking] = useState<string | null>(null)
  const [result, setResult] = useState<(VerificationResult & { name: string }) | null>(null)

  const [history, setHistory] = useState<{ patient: Coverage; acts: CertifiedAct[] } | null>(null)
  const [historyLoading, setHistoryLoading] = useState(false)
  const [historyError, setHistoryError] = useState<string | null>(null)

  const staff = user.role === 'medecin' || user.role === 'admin'

  const load = useCallback(async () => {
    try {
      const [c, i] = await Promise.all([api.coverage(), api.interventions()])
      setRows(c)
      setFiches(i.slice(0, 5))
      setError(null)
    } catch (e) {
      setError(friendlyError(e))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    // Le service d'assurance n'est pas accessible aux patients : aucun appel
    if (staff) load()
    else setLoading(false)
  }, [staff, load])

  const verify = async (r: Coverage) => {
    setChecking(r.patientId)
    setResult(null)
    setError(null)
    try {
      // SOAP via la Gateway et l'orchestrateur
      const res = await api.verifierDroits(r.patientId, acte)
      if (res) setResult({ ...res, name: r.name })
      await load()
    } catch (e) {
      setError(friendlyError(e))
    } finally {
      setChecking(null)
    }
  }

  const openHistory = async (r: Coverage) => {
    setHistory({ patient: r, acts: [] })
    setHistoryError(null)
    setHistoryLoading(true)
    try {
      const acts = await api.historique(r.patientId)
      setHistory({ patient: r, acts })
    } catch (e) {
      setHistoryError(friendlyError(e))
    } finally {
      setHistoryLoading(false)
    }
  }

  const stateBadge = (s: Coverage['state']) => {
    switch (s) {
      case 'ouverts':
        return <Badge tone="success"><CheckCircle2 size={12} /> Droits ouverts</Badge>
      case 'refuses':
        return <Badge tone="danger"><XCircle size={12} /> Droits refusés</Badge>
      case 'non_verifies':
        return <Badge tone="warning"><AlertTriangle size={12} /> Non vérifiés</Badge>
      default:
        return <Badge tone="neutral"><HelpCircle size={12} /> Aucune vérification</Badge>
    }
  }

  const sourceLabel = (r: Coverage) =>
    r.source === 'verification' ? 'Vérification manuelle'
    : r.source === 'fiche' ? 'Workflow d’urgence'
    : ''

  // Réservé au personnel soignant (règle de la Gateway)
  if (!staff) {
    return (
      <>
        <SectionTitle title="Assurance & soins" sub="Page réservée au personnel soignant." />
        <div className="empty">Cette page n’est pas disponible pour votre profil.</div>
      </>
    )
  }

  return (
    <>
      <SectionTitle
        title="Assurance & soins"
        sub="Droits de couverture, remboursements et historique certifié."
      />

      <div className="insurance-banner">
        <div className="insurance-icon"><ShieldCheck size={28} /></div>
        <div>
          <b>Gestion des droits de prise en charge</b>
          <p>Vérification des droits CNAM via le service SOAP.</p>
        </div>
        <Badge tone="success">CNAM</Badge>
      </div>

      {result && (
        <div className="empty" role="status">
          <b>{result.name}</b> · acte {result.code_acte} :{' '}
          {result.droits_ouverts
            ? `droits ouverts, remboursement à ${result.taux_remboursement} %`
            : 'droits non ouverts'}{' '}
          ({result.message}).
        </div>
      )}
      {error && <div className="empty">Erreur : {error}</div>}

      <div className="panel">
        <div className="panel-head">
          <div>
            <h3>Couverture des patients</h3>
            <p>Droits et taux issus de la dernière vérification</p>
          </div>

          <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
            <select
              value={acte}
              onChange={e => setActe(e.target.value)}
              aria-label="Code de l'acte à vérifier"
              style={{ padding: '8px 10px', borderRadius: 8, border: '1px solid #e5e7eb', font: 'inherit' }}
            >
              {ACTES.map(a => (
                <option key={a.code} value={a.code}>{a.label}</option>
              ))}
            </select>

            <button type="button" className="btn" onClick={load}>
              <RefreshCw size={14} /> Actualiser
            </button>
          </div>
        </div>

        {loading && <div className="empty">Chargement de la couverture…</div>}
        {!loading && !error && rows.length === 0 && (
          <div className="empty">Aucune donnée de couverture.</div>
        )}

        {rows.length > 0 && (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Patient</th>
                  <th>Organisme</th>
                  <th>État des droits</th>
                  <th>Taux de remboursement</th>
                  <th>Dernière vérification</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {rows.map(r => (
                  <tr key={r.patientId}>
                    <td>
                      <div className="patient-cell">
                        <div className="avatar">{r.initials}</div>
                        <div><b>{r.name}</b><small>{r.patientId}</small></div>
                      </div>
                    </td>
                    <td>CNAM</td>
                    <td>{stateBadge(r.state)}</td>
                    <td><b>{r.state === 'ouverts' ? `${r.rate} %` : '—'}</b></td>
                    <td className="muted">
                      {r.checkedAt}
                      {sourceLabel(r) && <small style={{ display: 'block' }}>{sourceLabel(r)}</small>}
                    </td>
                    <td>
                      <div style={{ display: 'flex', gap: 8 }}>
                        <button
                          type="button"
                          className="btn"
                          disabled={checking === r.patientId}
                          onClick={() => verify(r)}
                        >
                          <RefreshCw size={14} />
                          {checking === r.patientId ? ' Vérification…' : ' Vérifier'}
                        </button>
                        <button type="button" className="btn" onClick={() => openHistory(r)}>
                          <History size={14} /> Historique
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {history && (
        <div className="panel">
          <div className="panel-head">
            <div>
              <h3>Historique certifié · {history.patient.name}</h3>
              <p>Actes enregistrés par le système d’assurance (service SOAP)</p>
            </div>
            <button type="button" className="btn" onClick={() => setHistory(null)}>
              <X size={14} /> Fermer
            </button>
          </div>

          {historyLoading && <div className="empty">Chargement de l’historique…</div>}
          {historyError && <div className="empty">Erreur : {historyError}</div>}
          {!historyLoading && !historyError && history.acts.length === 0 && (
            <div className="empty">Aucun acte enregistré pour ce patient.</div>
          )}

          {history.acts.length > 0 && (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>N° de feuille</th>
                    <th>Date</th>
                    <th>Acte</th>
                    <th>Libellé</th>
                    <th>Montant</th>
                    <th>Remboursement</th>
                  </tr>
                </thead>
                <tbody>
                  {history.acts.map(a => (
                    <tr key={a.numero_feuille}>
                      <td><b>{a.numero_feuille}</b></td>
                      <td className="muted">{a.date_acte}</td>
                      <td>{a.code_acte}</td>
                      <td>{a.libelle}</td>
                      <td>{a.montant.toFixed(2)} DT</td>
                      <td>{a.taux_remboursement} %</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      <div className="panel docs-panel">
        <div className="panel-head">
          <div>
            <h3>Dernières prises en charge</h3>
            <p>Fiches générées par le workflow après vérification des droits.</p>
          </div>
        </div>

        {!loading && fiches.length === 0 && <div className="empty">Aucune fiche pour le moment.</div>}

        {fiches.map(f => (
          <div className="doc-row" key={f.id}>
            <div className="doc-icon"><FileText /></div>
            <div>
              <b>{f.id}</b>
              <small>{f.patient} · {f.createdAt}</small>
            </div>
            <Badge tone={f.reimbursement > 0 ? 'success' : 'warning'}>{f.coverage}</Badge>
          </div>
        ))}
      </div>

      {api.isDemo && (
        <p className="page-hint">Les données affichées sont fictives en mode démonstration.</p>
      )}
    </>
  )
}