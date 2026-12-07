import { useState } from 'react'
import type { FormEvent } from 'react'
import { Activity, LogIn } from 'lucide-react'
import { login } from '../api/auth'
import type { User } from '../api/auth'

export default function Login({ onLogin }: { onLogin: (u: User) => void }) {
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setError(null)
    try {
      onLogin(await login(username, password))
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="login-page">
      <form className="login-card" onSubmit={submit}>
        <div className="login-brand">
          <div className="brand-mark"><Activity size={22} /></div>
          <div>
            <b>MediConnect</b>
            <small>SMART HEALTHCARE</small>
          </div>
        </div>

        <h2>Connexion</h2>
        <p>Accédez à votre espace médecin, patient ou administrateur.</p>

        <label>Identifiant
          <input value={username} onChange={e => setUsername(e.target.value)} autoComplete="username" placeholder="dr.mansour" />
        </label>
        <label>Mot de passe
          <input type="password" value={password} onChange={e => setPassword(e.target.value)} autoComplete="current-password" placeholder="••••••••" />
        </label>

        {error && <small className="login-error">{error}</small>}

        <button className="btn primary" type="submit" disabled={loading}>
          <LogIn size={16} /> {loading ? 'Connexion…' : 'Se connecter'}
        </button>

        <div className="login-hint">
          <b>Comptes de démonstration</b>
          <span>Médecin : dr.mansour / demo123</span>
          <span>Urgences : dr.jebali / demo123</span>
          <span>Patient : mohamed / demo123</span>
          <span>Admin : admin / admin123</span>
        </div>
      </form>
    </div>
  )
}