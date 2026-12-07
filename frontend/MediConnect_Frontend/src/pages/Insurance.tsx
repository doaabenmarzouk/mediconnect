import { useCallback, useEffect, useState } from 'react'
import { ShieldCheck, FileText, CheckCircle2, AlertTriangle, HelpCircle, RefreshCw } from 'lucide-react'
import { api, friendlyError } from '../api/client'
import type { Coverage } from '../api/client'
import type { User } from '../api/auth'
import type { Intervention } from '../types'
import Badge from '../components/Badge'
import SectionTitle from '../components/SectionTitle'

export default function Insurance({ user }: { user: User }) {
  const [rows, setRows] = useState<Coverage[]>([])
  const [fiches, setFiches] = useState<Intervention[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [checking, setChecking] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  const canVerify = user.role === 'medecin' || user.role === 'admin'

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

  useEffect(() => { load() }, [load])

  const verify = async (patientId: string) => {
    setChecking(patientId)
    setNotice(null)
    try {
      await api.verifierDroits(patientId)   // appel SOAP via la Gateway
      setNotice('Droits vérifiés auprès de la CNAM.')
      await load()
    } catch (e) {
      setError(friendlyError(e))
    } finally {
      setChecking(null)
    }
  }

  const stateBadge = (s: Coverage['state']) =>
    s === 'ouverts' ? (
      <Badge tone="success"><CheckCircle2 size={12} /> Droits ouverts</Badge>
    ) : s === 'non_verifies' ? (
      <Badge tone="warning"><AlertTriangle size={12} /> Non vérifiés</Badge>
    ) : (
      <Badge tone="neutral"><HelpCircle size={12} /> Aucune vérification</Badge>
    )

  return (
    <>
      <SectionTitle
        title="Assurance & soins"
        sub={user.role === 'patient'
          ? 'Votre couverture et vos remboursements.'
          : 'Droits de couverture, remboursements et documents de soins.'}
      />

      <div className="insurance-banner">
        <div className="insurance-icon"><ShieldCheck size={28} /></div>
        <div>
          <b>Gestion des droits de prise en charge</b>
          <p>Vérification des droits CNAM via le service SOAP.</p>
        </div>
        <Badge tone="success">CNAM</Badge>
      </div>

      {notice && <div className="empty">{notice}</div>}
      {error && <div className="empty">Erreur : {error}</div>}

      <div className="panel">
        <div className="panel-head">
          <div>
            <h3>Couverture {user.role === 'patient' ? '' : 'des patients'}</h3>
            <p>Droits et taux de remboursement issus de la dernière vérification</p>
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
                  {canVerify && <th></th>}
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
                    <td className="muted">{r.checkedAt}</td>
                    {canVerify && (
                      <td>
                        <button
                          className="btn"
                          disabled={checking === r.patientId}
                          onClick={() => verify(r.patientId)}
                        >
                          <RefreshCw size={14} />
                          {checking === r.patientId ? ' Vérification…' : ' Vérifier'}
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {user.role !== 'patient' && (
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
      )}

      {api.isDemo && (
        <p className="page-hint">Les données affichées sont fictives en mode démonstration.</p>
      )}
    </>
  )
}