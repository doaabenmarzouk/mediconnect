import {
  Activity, LayoutDashboard, Users, CalendarDays, HeartPulse, FileText,
  ShieldCheck, Settings, Stethoscope, ChevronLeft, Menu, Pill, UserRound,
} from 'lucide-react'
import { api } from '../api/client'
import type { User } from '../api/auth'
import type { Role } from '../types'

type Link = { id: string; label: string; icon: any; group?: string; roles: Role[] }

// Matrice des rôles :
// patient  = REST (RDV, ordonnances, profil) + sa couverture (SOAP)
// medecin  = GraphQL, gRPC, workflow, SOAP
// admin    = tout + paramètres
const links: Link[] = [
  { id: 'overview',      label: 'Vue d’ensemble',     icon: LayoutDashboard, group: 'ESPACE MÉDICAL',   roles: ['medecin', 'admin'] },
  { id: 'patients',      label: 'Patients',           icon: Users,           roles: ['medecin', 'admin'] },
  { id: 'appointments',  label: 'Rendez-vous',        icon: CalendarDays,    roles: ['medecin', 'admin', 'patient'] },
  { id: 'monitoring',    label: 'Surveillance santé', icon: HeartPulse,      group: 'SUIVI À DOMICILE', roles: ['medecin', 'admin'] },
  { id: 'interventions', label: 'Interventions',      icon: FileText,        roles: ['medecin', 'admin'] },
  { id: 'prescriptions', label: 'Mes ordonnances',    icon: Pill,            group: 'MON ESPACE',       roles: ['patient'] },
  { id: 'profile',       label: 'Mon profil',         icon: UserRound,       roles: ['patient'] },
  { id: 'insurance',     label: 'Assurance & soins',  icon: ShieldCheck,     group: 'COUVERTURE',       roles: ['medecin', 'admin', 'patient'] },
]

export const allowedPages = (role: Role): string[] => [
  ...links.filter(l => l.roles.includes(role)).map(l => l.id),
  ...(role === 'admin' ? ['settings'] : []),
]

export const defaultPage = (role: Role) => (role === 'patient' ? 'appointments' : 'overview')

type Props = {
  user: User
  page: string
  setPage: (p: string) => void
  collapsed: boolean
  setCollapsed: (v: boolean) => void
}

export default function Sidebar({ user, page, setPage, collapsed, setCollapsed }: Props) {
  const visible = links.filter(l => l.roles.includes(user.role))
  let lastGroup = ''

  return (
    <aside className={`sidebar ${collapsed ? 'collapsed' : ''}`}>
      <div className="brand">
        <div className="brand-mark"><Activity size={22} /></div>
        {!collapsed && (
          <div>
            <b>MediConnect</b>
            <small>SMART HEALTHCARE</small>
          </div>
        )}
        <button
          className="collapse"
          onClick={() => setCollapsed(!collapsed)}
          title={collapsed ? 'Développer le menu' : 'Réduire le menu'}
          aria-label={collapsed ? 'Développer le menu' : 'Réduire le menu'}
          aria-expanded={!collapsed}
        >
          {collapsed ? <Menu size={17} /> : <ChevronLeft size={17} />}
        </button>
      </div>

      <div className="profile-mini">
        <div className="avatar doctor">{user.initials}</div>
        {!collapsed && (
          <div>
            <b>{user.name}</b>
            <small>{user.title} · En ligne</small>
          </div>
        )}
      </div>

      <nav aria-label="Navigation principale">
        {visible.map(l => {
          const showGroup = l.group && l.group !== lastGroup
          if (l.group) lastGroup = l.group

          return (
            <div key={l.id}>
              {showGroup && <div className="nav-group">{!collapsed && l.group}</div>}
              <button
                className={`nav-link ${page === l.id ? 'active' : ''}`}
                onClick={() => setPage(l.id)}
                title={l.label}
              >
                <l.icon size={18} />
                {!collapsed && <span>{l.label}</span>}
                {!collapsed && l.id === 'monitoring' && <i className="nav-dot" />}
              </button>
            </div>
          )
        })}
      </nav>

      <div className="sidebar-bottom">
        {user.role === 'admin' && (
          <button
            className={`nav-link ${page === 'settings' ? 'active' : ''}`}
            onClick={() => setPage('settings')}
            title="Paramètres"
          >
            <Settings size={18} />
            {!collapsed && <span>Paramètres</span>}
          </button>
        )}

        <div className="side-help">
          <div className="help-icon"><Stethoscope size={18} /></div>
          {!collapsed && (
            <div>
              <b>Besoin d’aide ?</b>
              <small>Centre de support</small>
            </div>
          )}
        </div>
      </div>

      {!collapsed && (
        <div className="sidebar-foot">
          MediConnect v1.0.0
          {api.isDemo && <> <span>•</span> Environnement démo</>}
        </div>
      )}
    </aside>
  )
}