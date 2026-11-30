import { useEffect, useState } from 'react'
import { ShieldCheck, FileText, CheckCircle2, AlertTriangle, HelpCircle } from 'lucide-react'
import { api } from '../api/client'
import type { Coverage } from '../api/client'
import type { Intervention } from '../types'
import Badge from '../components/Badge'
import SectionTitle from '../components/SectionTitle'

export default function Insurance() {
  const [rows, setRows] = useState<Coverage[]>([])
  const [fiches, setFiches] = useState<Intervention[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    Promise.all([api.coverage(), api.interventions()])
      .then(([c, i]) => {
        if (!active) return
        setRows(c)
        setFiches(i.slice(0, 5))
        setError(null)
      })
      .catch(e => { if (active) setError(e instanceof Error ? e.message : String(e)) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [])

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
        sub="Droits de couverture, remboursements et documents de soins."
      />

      <div className="insurance-banner">
        <div className="insurance-icon"><ShieldCheck size={28} /></div>
        <div>
          <b>Gestion des droits de prise en charge</b>
          <p>Dernier résultat de vérification CNAM (service SOAP) pour chaque patient.</p>
        </div>
        <Badge tone="success">Service SOAP</Badge>
      </div>

      <div className="panel">
        <div className="panel-head">
          <div>
            <h3>Couverture des patients</h3>
            <p>Droits et taux de remboursement issus de la dernière prise en charge</p>
          </div>
        </div>

        {loading && <div className="empty">Chargement de la couverture…</div>}
        {error && <div className="empty">Erreur de chargement : {error}</div>}

        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Patient</th>
                <th>Organisme</th>
                <th>État des droits</th>
                <th>Taux de remboursement</th>
                <th>Dernière vérification</th>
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
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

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