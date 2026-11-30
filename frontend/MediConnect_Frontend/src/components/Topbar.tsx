import { Search, Bell, LogOut } from 'lucide-react'
import type { User } from '../api/auth'

type Props = {
  title: string
  subtitle: string
  onSearch: (q: string) => void
  user: User
  onLogout: () => void
}

export default function Topbar({ title, subtitle, onSearch, user, onLogout }: Props) {
  return (
    <header
      className="topbar"
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 16,
        padding: '14px 28px',
        minHeight: 72,
        background: '#fff',
        borderBottom: '1px solid #edf1f7',
      }}
    >
      <div style={{ minWidth: 0 }}>
        <h1 style={{ margin: 0, fontSize: 20, lineHeight: 1.2, fontWeight: 600 }}>{title}</h1>
        <p style={{ margin: '2px 0 0', fontSize: 13, color: '#8994a8' }}>{subtitle}</p>
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        {user.role !== 'patient' && (
          <div
            style={{
              display: 'flex', alignItems: 'center', gap: 8,
              padding: '8px 12px', border: '1px solid #edf1f7',
              borderRadius: 12, background: '#f6f8fc', width: 260,
            }}
          >
            <Search size={16} color="#8994a8" />
            <input
              placeholder="Rechercher un patient…"
              onChange={e => onSearch(e.target.value)}
              style={{ border: 0, outline: 0, background: 'transparent', font: 'inherit', fontSize: 13, width: '100%' }}
            />
          </div>
        )}

        <button className="icon-btn" aria-label="Notifications"><Bell size={18} /></button>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <div className="avatar doctor">{user.initials}</div>
          <div style={{ display: 'flex', flexDirection: 'column', lineHeight: 1.25 }}>
            <b style={{ fontSize: 13 }}>{user.name}</b>
            <small style={{ fontSize: 11, color: '#8994a8' }}>{user.title}</small>
          </div>
        </div>

        <button className="icon-btn" onClick={onLogout} title="Se déconnecter" aria-label="Se déconnecter">
          <LogOut size={18} />
        </button>
      </div>
    </header>
  )
}