import type { Role } from '../types'

export type User = {
  username: string
  name: string
  initials: string
  role: Role
  title: string
  patientId?: string | null
  medecinId?: string | null
}

type Session = { token: string; user: User; expiresAt: number }

const base = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/+$/, '')
const KEY = 'mediconnect.session'

function read(): Session | null {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return null
    const s = JSON.parse(raw) as Session
    if (!s.token || Date.now() > s.expiresAt) {
      localStorage.removeItem(KEY)
      return null
    }
    return s
  } catch {
    return null
  }
}

export async function login(username: string, password: string): Promise<User> {
  if (!base) throw new Error('VITE_API_BASE_URL n’est pas configurée.')

  let res: Response
  try {
    res = await fetch(`${base}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ username: username.trim().toLowerCase(), password }),
    })
  } catch {
    throw new Error('Gateway injoignable.')
  }

  if (res.status === 401) throw new Error('Identifiant ou mot de passe incorrect.')
  if (!res.ok) throw new Error(`Erreur de connexion (HTTP ${res.status}).`)

  const data = await res.json()
  const session: Session = {
    token: data.access_token,
    user: data.user,
    expiresAt: Date.now() + data.expires_in * 1000,
  }
  try { localStorage.setItem(KEY, JSON.stringify(session)) } catch { /* ignore */ }
  return session.user
}

export const getToken = (): string | null => read()?.token ?? null
export const getSession = (): User | null => read()?.user ?? null

export function logout() {
  try { localStorage.removeItem(KEY) } catch { /* ignore */ }
}