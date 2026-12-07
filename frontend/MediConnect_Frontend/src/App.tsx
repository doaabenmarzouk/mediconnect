import { Component, useEffect, useState } from 'react'
import type { ErrorInfo, ReactNode } from 'react'
import { Activity } from 'lucide-react'

import Sidebar, {
  allowedPages,
  defaultPage,
} from './components/Sidebar'

import Topbar from './components/Topbar'

import Login from './pages/Login'
import Dashboard from './pages/Dashboard'
import Patients from './pages/Patients'
import Appointments from './pages/Appointments'
import Monitoring from './pages/Monitoring'
import Interventions from './pages/Interventions'
import Insurance from './pages/Insurance'
import Prescriptions from './pages/Prescriptions'
import Profile from './pages/Profile'
import SettingsPage from './pages/Settings'

import { api } from './api/client'
import { getSession, logout } from './api/auth'

import type { User } from './api/auth'


const meta: Record<string, [string, string]> = {
  overview: ['Vue d’ensemble', 'Votre centre de supervision médicale'],
  patients: ['Patients', 'Dossiers et suivi des patients'],
  appointments: ['Rendez-vous', 'Gestion des consultations'],
  monitoring: ['Surveillance santé', 'Télémétrie médicale et alertes'],
  interventions: ['Interventions', 'Prise en charge des urgences'],
  insurance: ['Assurance & soins', 'Droits médicaux et couverture'],
  prescriptions: ['Mes ordonnances', 'Historique de vos prescriptions'],
  profile: ['Mon profil', 'Vos coordonnées'],
  settings: ['Paramètres', 'Configuration de la plateforme'],
}

// Vérification de l'expiration du jeton (toutes les 30 secondes)
const SESSION_CHECK_MS = 30_000


// Une erreur dans une page n'efface plus toute l'application :
// seul le contenu de la page est remplacé par un message.
class PageBoundary extends Component<
  { children: ReactNode },
  { failed: boolean }
> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Erreur dans la page :', error, info.componentStack)
  }

  render() {
    if (this.state.failed) {
      return (
        <div className="empty">
          Cette page a rencontré une erreur.
          <button
            type="button"
            className="btn secondary"
            onClick={() => this.setState({ failed: false })}
          >
            Réessayer
          </button>
        </div>
      )
    }

    return this.props.children
  }
}


export default function App() {

  // Utilisateur connecté
  const [user, setUser] = useState<User | null>(getSession())

  // Page initiale selon le rôle
  const [page, setPage] = useState(() => {
    const u = getSession()
    return u ? defaultPage(u.role) : 'overview'
  })

  const [collapsed, setCollapsed] = useState(false)

  const [query, setQuery] = useState('')


  // Déconnexion
  const onLogout = () => {
    logout()
    setUser(null)
    setPage('overview')
    setQuery('')
  }


  // Si le jeton expire pendant que l'écran reste ouvert, retour à la connexion
  useEffect(() => {
    if (!user) return

    const timer = setInterval(() => {
      if (!getSession()) {
        setUser(null)
        setPage('overview')
        setQuery('')
      }
    }, SESSION_CHECK_MS)

    return () => clearInterval(timer)
  }, [user])


  // Connexion
  const handleLogin = (loggedUser: User) => {
    setUser(loggedUser)
    setPage(defaultPage(loggedUser.role))
    setQuery('')
  }


  // Écran de connexion
  if (!user) {
    return <Login onLogin={handleLogin} />
  }


  // Contrôle des autorisations
  const current = allowedPages(user.role).includes(page)
    ? page
    : defaultPage(user.role)


  const [title, sub] = meta[current] ?? meta.overview


  return (

    <div className="app-shell">

      {/* SIDEBAR */}

      <Sidebar
        user={user}
        page={current}
        setPage={setPage}
        collapsed={collapsed}
        setCollapsed={setCollapsed}
      />


      {/* MAIN */}

      <main className="main-area">

        {/* TOPBAR */}

        <Topbar
          title={title}
          subtitle={sub}
          onSearch={setQuery}
          user={user}
          onLogout={onLogout}
        />


        {/* PAGE CONTENT */}

        <div className="page-content">

          {/* MODE DEMONSTRATION */}

          {api.isDemo && (
            <div className="demo-banner">
              <span>
                <Activity size={15} />
                Mode démonstration — données fictives
              </span>

              <span>
                Définir VITE_API_BASE_URL et VITE_DEMO_MODE=false dans .env
              </span>
            </div>
          )}


          {/* La clé réinitialise le garde-fou à chaque changement de page */}
          <PageBoundary key={current}>

            {current === 'overview' && (
              <Dashboard go={setPage} user={user} />
            )}

            {current === 'patients' && (
              <Patients user={user} query={query} />
            )}

            {current === 'appointments' && (
              <Appointments user={user} />
            )}

            {current === 'monitoring' && (
              <Monitoring user={user} />
            )}

            {current === 'interventions' && (
              <Interventions user={user} />
            )}

            {current === 'insurance' && (
              <Insurance user={user} />
            )}

            {current === 'prescriptions' && (
              <Prescriptions user={user} />
            )}

            {current === 'profile' && (
              <Profile user={user} />
            )}

            {current === 'settings' && (
              <SettingsPage />
            )}

          </PageBoundary>


          {/* FOOTER */}

          <footer className="app-footer">

            <span>
              © 2026 MediConnect · Smart Healthcare
            </span>

            <span>
              Conçu pour une meilleure coordination des soins <b>♥</b>
            </span>

          </footer>

        </div>

      </main>

    </div>

  )
}