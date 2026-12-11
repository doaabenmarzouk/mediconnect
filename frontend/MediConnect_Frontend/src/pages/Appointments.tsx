import { useEffect, useMemo, useState } from 'react'

import {
  Plus,
  CalendarDays,
  Clock3,
  Trash2,
  Pencil,
  Search,
  X,
  CheckCircle2,
  UserRound,
  Stethoscope,
  ClipboardList,
  AlertTriangle,
  Lock,
} from 'lucide-react'

import { api } from '../api/client'
import type { Doctor } from '../api/client'
import type { User } from '../api/auth'
import type { Appointment, Patient } from '../types'

import Badge from '../components/Badge'
import SectionTitle from '../components/SectionTitle'

// ------------------------------------------------
// CONFIGURATION
// ------------------------------------------------

const pad = (n: number) => String(n).padStart(2, '0')

const today = () => {
  const d = new Date()
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

const nowTime = () => {
  const d = new Date()
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`
}

// Heures de consultation acceptées par le service REST (donnees.HEURES)
const TIME_SLOTS = [
  '09:00', '09:30', '10:00', '10:30', '11:00', '11:30',
  '14:00', '14:30', '15:00', '15:30', '16:00',
]

type StatusFilter =
  | 'Tous'
  | 'En attente'
  | 'Confirmé'
  | 'Urgent'
  | 'Terminé'
  | 'Annulé'

const STATUS_FILTERS: StatusFilter[] = [
  'Tous', 'En attente', 'Confirmé', 'Urgent', 'Terminé', 'Annulé',
]

const isUrgent = (status?: string) =>
  ['urgent', 'urgence'].includes(status?.toLowerCase() ?? '')

const isCancelled = (status?: string) =>
  ['annulé', 'annule', 'cancelled', 'canceled'].includes(
    status?.toLowerCase() ?? ''
  )

const isDone = (status?: string) =>
  ['terminé', 'termine'].includes(status?.toLowerCase() ?? '')

// Le rendez-vous est-il déjà passé (date + heure) ?
const isPast = (a: Appointment) =>
  a.date < today() || (a.date === today() && a.time <= nowTime())

// Retire le préfixe technique « HTTP 409 – » des messages du serveur
const cleanError = (e: unknown, fallback: string) =>
  e instanceof Error ? e.message.replace(/^HTTP \d+\s*[–-]\s*/, '') : fallback

// ------------------------------------------------
// RÈGLES PAR RÔLE (cahier des charges : CRUD du portail patient)
// ------------------------------------------------
//
// patient : crée, modifie (date/heure) et annule SES rendez-vous,
//           sauf urgents, annulés, terminés ou passés.
// medecin : voit SES rendez-vous, en crée pour ses patients, modifie
//           (date/heure/motif) et annule ; une urgence ne se reporte pas,
//           mais il peut l'annuler.
// admin   : voit tous les rendez-vous, mêmes droits que le médecin.
//
// Ces règles masquent les boutons. La Gateway doit les refuser aussi.

type Rights = {
  canEdit: boolean
  canCancel: boolean
  reason: string | null // raison affichée quand l'action est verrouillée
}

function rightsFor(a: Appointment, user: User): Rights {
  const patient = user.role === 'patient'

  if (isCancelled(a.status)) {
    return { canEdit: false, canCancel: false, reason: 'Rendez-vous annulé.' }
  }

  if (isDone(a.status)) {
    return { canEdit: false, canCancel: false, reason: 'Consultation terminée.' }
  }

  // Une urgence est créée à l'instant de l'alerte : son heure est vite « passée »,
  // mais le personnel doit pouvoir la gérer jusqu'à sa clôture.
  if (isPast(a) && !(isUrgent(a.status) && !patient)) {
    return { canEdit: false, canCancel: false, reason: 'Rendez-vous passé.' }
  }

  // Un patient ne gère jamais le rendez-vous d'un autre patient
  if (patient && String(a.patientId) !== String(user.patientId)) {
    return { canEdit: false, canCancel: false, reason: null }
  }

  // Un médecin ne gère que ses propres rendez-vous
  if (
    user.role === 'medecin' &&
    user.medecinId &&
    String(a.medecinId) !== String(user.medecinId)
  ) {
    return { canEdit: false, canCancel: false, reason: null }
  }

  // Les urgences sont gérées par le personnel médical uniquement
  if (isUrgent(a.status) && patient) {
    return {
      canEdit: false,
      canCancel: false,
      reason: 'Rendez-vous urgent géré par le personnel médical.',
    }
  }

  // Urgence côté personnel : on ne la reporte pas (elle est immédiate), on peut l'annuler
  if (isUrgent(a.status)) {
    return { canEdit: false, canCancel: true, reason: null }
  }

  return { canEdit: true, canCancel: true, reason: null }
}

// ------------------------------------------------
// COMPOSANT PRINCIPAL
// ------------------------------------------------

export default function Appointments({ user }: { user: User }) {
  const isPatient = user.role === 'patient'
  const isDoctor = user.role === 'medecin' && Boolean(user.medecinId)

  // Données
  const [items, setItems] = useState<Appointment[]>([])
  const [patients, setPatients] = useState<Patient[]>([])
  const [doctors, setDoctors] = useState<Doctor[]>([])

  // Chargement
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [info, setInfo] = useState<string | null>(null)

  // Filtres
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('Tous')
  const [dateFilter, setDateFilter] = useState('')

  // Modal formulaire
  const [show, setShow] = useState(false)
  const [editId, setEditId] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)

  // Modal d'annulation
  const [toCancel, setToCancel] = useState<Appointment | null>(null)
  const [cancelling, setCancelling] = useState(false)

  // Formulaire
  const [patientId, setPatientId] = useState(user.patientId ?? '')
  const [medecinId, setMedecinId] = useState(user.medecinId ?? '')
  const [date, setDate] = useState(today())
  const [heure, setHeure] = useState('09:00')
  const [motif, setMotif] = useState('Consultation de suivi')

  // Créneaux libres donnés par le serveur
  const [freeSlots, setFreeSlots] = useState<string[]>(TIME_SLOTS)
  const [slotsLoading, setSlotsLoading] = useState(false)

  // ------------------------------------------------
  // CHARGEMENT VIA L'API GATEWAY
  // ------------------------------------------------

  const load = async () => {
    try {
      setLoading(true)
      setItems(await api.appointments())
      setError(null)
    } catch (e) {
      setError(cleanError(e, 'Impossible de charger les rendez-vous.'))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    let active = true

    async function initialize() {
      try {
        const [appointmentsData, patientsData, doctorsData] =
          await Promise.all([
            api.appointments(),
            api.patients(), // renvoie [] pour un patient
            api.doctors(),
          ])

        if (!active) return

        setItems(appointmentsData)
        setPatients(patientsData)
        setDoctors(doctorsData)

        if (!isPatient && patientsData[0]) {
          setPatientId(patientsData[0].id)
        }

        if (!user.medecinId && doctorsData[0]) {
          setMedecinId(doctorsData[0].id)
        }

        setError(null)
      } catch (e) {
        if (active) setError(cleanError(e, 'Erreur de chargement.'))
      } finally {
        if (active) setLoading(false)
      }
    }

    initialize()

    return () => {
      active = false
    }
  }, [isPatient, user.medecinId])

  // ------------------------------------------------
  // RENDEZ-VOUS VISIBLES SELON LE RÔLE
  // ------------------------------------------------

  const visibleItems = useMemo(() => {
    if (isPatient) {
      if (!user.patientId) return []
      return items.filter(a => String(a.patientId) === String(user.patientId))
    }

    if (isDoctor) {
      return items.filter(a => String(a.medecinId) === String(user.medecinId))
    }

    return items // admin : tout
  }, [items, isPatient, isDoctor, user.patientId, user.medecinId])

  const editing = useMemo(
    () => items.find(a => a.id === editId) ?? null,
    [items, editId]
  )

  // ------------------------------------------------
  // CRÉNEAUX : libres, occupés, passés
  // ------------------------------------------------

  useEffect(() => {
    if (!show || !medecinId || !date) return

    if (api.isDemo) {
      // Démo : on déduit les créneaux occupés des rendez-vous connus
      const taken = items
        .filter(
          a =>
            a.id !== editId &&
            a.medecinId === medecinId &&
            a.date === date &&
            !isCancelled(a.status)
        )
        .map(a => a.time)

      setFreeSlots(TIME_SLOTS.filter(h => !taken.includes(h)))
      return
    }

    let active = true
    setSlotsLoading(true)

    api
      .slots(medecinId, date)
      .then(list => {
        if (!active) return

        // En modification, le créneau actuel reste disponible
        const own =
          editing && editing.medecinId === medecinId && editing.date === date
            ? [editing.time]
            : []

        setFreeSlots(
          TIME_SLOTS.filter(h => list.includes(h) || own.includes(h))
        )
      })
      .catch(() => {
        // le serveur tranchera à l'enregistrement
        if (active) setFreeSlots(TIME_SLOTS)
      })
      .finally(() => {
        if (active) setSlotsLoading(false)
      })

    return () => {
      active = false
    }
  }, [show, medecinId, date, editing, editId, items])

  // Un créneau est indisponible s'il est occupé OU déjà passé aujourd'hui
  const slotState = (slot: string): 'free' | 'occupied' | 'past' => {
    if (date === today() && slot <= nowTime()) return 'past'
    return freeSlots.includes(slot) ? 'free' : 'occupied'
  }

  const availableSlots = useMemo(
    () => TIME_SLOTS.filter(s => slotState(s) === 'free'),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [freeSlots, date]
  )

  // Garde une heure valide quand les créneaux changent
  useEffect(() => {
    if (!show) return
    setHeure(h => (availableSlots.includes(h) ? h : availableSlots[0] ?? ''))
  }, [availableSlots, show])

  // ------------------------------------------------
  // STATISTIQUES
  // ------------------------------------------------

  const stats = useMemo(() => {
    const t = today()

    return {
      today: visibleItems.filter(a => a.date === t).length,
      pending: visibleItems.filter(a => a.status === 'En attente').length,
      confirmed: visibleItems.filter(a => a.status === 'Confirmé').length,
      urgent: visibleItems.filter(a => isUrgent(a.status)).length,
    }
  }, [visibleItems])

  // ------------------------------------------------
  // RECHERCHE ET FILTRES
  // ------------------------------------------------

  const filteredItems = useMemo(() => {
    const normalized = search.trim().toLowerCase()

    return [...visibleItems]
      .filter(a => {
        const matchesSearch =
          !normalized ||
          a.patient?.toLowerCase().includes(normalized) ||
          a.doctor?.toLowerCase().includes(normalized) ||
          a.department?.toLowerCase().includes(normalized) ||
          a.motif?.toLowerCase().includes(normalized) ||
          String(a.id).toLowerCase().includes(normalized)

        const s = a.status?.toLowerCase() ?? ''

        const matchesStatus =
          statusFilter === 'Tous' ||
          s === statusFilter.toLowerCase() ||
          (statusFilter === 'Urgent' && s === 'urgence') ||
          (statusFilter === 'Confirmé' &&
            ['confirme', 'confirmé', 'planifie'].includes(s)) ||
          (statusFilter === 'En attente' &&
            ['en attente', 'en_attente'].includes(s)) ||
          (statusFilter === 'Annulé' && isCancelled(s))

        const matchesDate = !dateFilter || a.date === dateFilter

        return matchesSearch && matchesStatus && matchesDate
      })
      .sort((a, b) =>
        `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`)
      )
  }, [visibleItems, search, statusFilter, dateFilter])

  // ------------------------------------------------
  // NOUVEAU RENDEZ-VOUS
  // ------------------------------------------------

  const openCreate = () => {
    setEditId(null)
    setFormError(null)
    setInfo(null)

    setPatientId(user.patientId ?? patients[0]?.id ?? '')
    setMedecinId(user.medecinId ?? doctors[0]?.id ?? '')

    setDate(today())
    setHeure('')
    setMotif('Consultation de suivi')
    setShow(true)
  }

  // ------------------------------------------------
  // MODIFIER UN RENDEZ-VOUS
  // ------------------------------------------------

  const openEdit = (a: Appointment) => {
    const r = rightsFor(a, user)

    if (!r.canEdit) {
      setInfo(r.reason ?? 'Vous ne pouvez pas modifier ce rendez-vous.')
      return
    }

    setEditId(a.id)
    setFormError(null)
    setInfo(null)

    setPatientId(a.patientId ?? '')
    setMedecinId(a.medecinId ?? '')
    setDate(a.date)
    setHeure(a.time)
    setMotif(a.motif ?? '')

    setShow(true)
  }

  // ------------------------------------------------
  // ENREGISTRER
  // ------------------------------------------------

  const save = async (e?: React.FormEvent) => {
    e?.preventDefault()

    const effectivePatientId = isPatient ? user.patientId ?? '' : patientId

    if (!effectivePatientId) {
      setFormError(
        isPatient
          ? 'Patient introuvable. Vérifiez votre profil.'
          : 'Veuillez sélectionner un patient.'
      )
      return
    }

    if (!medecinId) {
      setFormError('Veuillez sélectionner un médecin.')
      return
    }

    if (!date) {
      setFormError('La date est obligatoire.')
      return
    }

    if (date < today()) {
      setFormError('La date doit être aujourd’hui ou ultérieure.')
      return
    }

    if (!heure) {
      setFormError('Aucun créneau disponible à cette date. Choisissez un autre jour.')
      return
    }

    if (!TIME_SLOTS.includes(heure)) {
      setFormError('Veuillez sélectionner un créneau valide.')
      return
    }

    if (slotState(heure) !== 'free') {
      setFormError('Ce créneau n’est plus disponible. Choisissez-en un autre.')
      return
    }

    // Le patient ne modifie jamais le motif d'un rendez-vous existant
    const motifLocked = isPatient && Boolean(editId)

    if (!motifLocked && motif.trim().length < 3) {
      setFormError('Le motif doit contenir au moins 3 caractères.')
      return
    }

    setSaving(true)
    setFormError(null)
    setInfo(null)

    const m = motif.trim()

    const payload = {
      patient_id: effectivePatientId,
      medecin_id: medecinId,
      date,
      heure,
      motif: m,
    }

    try {
      if (api.isDemo) {
        const p = patients.find(x => x.id === effectivePatientId)
        const d = doctors.find(x => x.id === medecinId)
        const old = items.find(x => x.id === editId)

        const row: Appointment = {
          id: editId ?? String(Date.now()),
          patient: p?.name ?? old?.patient ?? user.name,
          doctor: d?.nom ?? old?.doctor ?? medecinId,
          department: d?.specialite ?? old?.department ?? '—',
          date,
          time: heure,
          status: old?.status ?? 'En attente',
          patientId: effectivePatientId,
          medecinId,
          motif: motifLocked ? old?.motif : m,
        }

        setItems(previous =>
          editId
            ? previous.map(x => (x.id === editId ? row : x))
            : [row, ...previous]
        )
      } else {
        if (editId) {
          await api.updateAppointment(editId, payload)
        } else {
          await api.createAppointment(payload)
        }

        await load()
      }

      setShow(false)
      setInfo(
        editId
          ? 'Le rendez-vous a été modifié.'
          : 'Le rendez-vous a été enregistré.'
      )
    } catch (e) {
      setFormError(cleanError(e, 'Erreur lors de l’enregistrement.'))
    } finally {
      setSaving(false)
    }
  }

  // ------------------------------------------------
  // ANNULER UN RENDEZ-VOUS
  // ------------------------------------------------

  const askCancel = (a: Appointment) => {
    const r = rightsFor(a, user)

    if (!r.canCancel) {
      setInfo(r.reason ?? 'Vous ne pouvez pas annuler ce rendez-vous.')
      return
    }

    setToCancel(a)
  }

  const confirmCancel = async () => {
    if (!toCancel) return

    setCancelling(true)

    try {
      if (api.isDemo) {
        setItems(previous =>
          previous.map(x =>
            x.id === toCancel.id ? { ...x, status: 'Annulé' } : x
          )
        )
      } else {
        // Le service REST conserve le rendez-vous avec le statut « Annulé »
        await api.deleteAppointment(toCancel.id)
        await load()
      }

      setInfo('Le rendez-vous a été annulé.')
    } catch (e) {
      setInfo(`Échec de l'annulation : ${cleanError(e, 'erreur inconnue')}`)
    } finally {
      setCancelling(false)
      setToCancel(null)
    }
  }

  // ------------------------------------------------
  // COULEUR DU STATUT
  // ------------------------------------------------

  const tone = (s: Appointment['status']) => {
    if (isUrgent(s)) return 'danger'
    if (isCancelled(s)) return 'neutral'

    switch (s) {
      case 'Confirmé':
        return 'success'
      case 'Terminé':
        return 'neutral'
      default:
        return 'warning'
    }
  }

  // ------------------------------------------------
  // AFFICHAGE
  // ------------------------------------------------

  return (
    <>
      <SectionTitle
        title={
          isPatient
            ? 'Mes rendez-vous'
            : isDoctor
              ? 'Mon planning'
              : 'Gestion des rendez-vous'
        }
        sub={
          isPatient
            ? 'Prenez, modifiez ou annulez vos consultations.'
            : isDoctor
              ? 'Vos consultations et celles de vos patients.'
              : 'Organisez les consultations de tous les médecins.'
        }
        action={
          <button type="button" className="btn primary" onClick={openCreate}>
            <Plus size={17} />
            Nouveau rendez-vous
          </button>
        }
      />

      {info && (
        <div className="page-hint">
          {info}
          <button type="button" onClick={() => setInfo(null)} title="Fermer">
            <X size={14} />
          </button>
        </div>
      )}

      {error && (
        <div className="empty">
          {error}
          <button type="button" className="btn secondary" onClick={load}>
            Réessayer
          </button>
        </div>
      )}

      {/* STATISTIQUES */}

      <div className="stats-grid compact">
        <Mini label="Aujourd'hui" value={String(stats.today)} icon={<CalendarDays />} />
        <Mini label="En attente" value={String(stats.pending)} icon={<Clock3 />} />
        <Mini label="Confirmés" value={String(stats.confirmed)} icon={<CheckCircle2 />} />
        <Mini label="Urgents" value={String(stats.urgent)} icon={<AlertTriangle />} />
      </div>

      {/* LISTE */}

      <section className="panel">
        <div className="panel-head">
          <div>
            <h3>{isPatient ? 'Mes consultations' : 'Planning des consultations'}</h3>
            <p>{filteredItems.length} rendez-vous affichés</p>
          </div>
        </div>

        <div className="appointment-filters">
          <div className="appointment-search">
            <Search size={17} />
            <input
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder={
                isPatient
                  ? 'Rechercher un médecin ou un motif...'
                  : 'Rechercher un patient, médecin ou motif...'
              }
            />
          </div>

          <input
            type="date"
            value={dateFilter}
            onChange={e => setDateFilter(e.target.value)}
            title="Filtrer par date"
          />

          {dateFilter && (
            <button
              type="button"
              className="btn secondary"
              onClick={() => setDateFilter('')}
            >
              <X size={14} />
              Effacer
            </button>
          )}
        </div>

        <div className="appointment-tabs">
          {STATUS_FILTERS.map(status => (
            <button
              type="button"
              key={status}
              className={
                statusFilter === status
                  ? 'appointment-tab active'
                  : 'appointment-tab'
              }
              onClick={() => setStatusFilter(status)}
            >
              {status}
            </button>
          ))}
        </div>

        {loading ? (
          <div className="empty">Chargement des rendez-vous...</div>
        ) : filteredItems.length === 0 ? (
          <div className="empty">
            Aucun rendez-vous ne correspond à votre recherche.
          </div>
        ) : (
          <div className="appointments-list">
            {filteredItems.map(a => {
              const urgent = isUrgent(a.status)
              const r = rightsFor(a, user)

              return (
                <div className="appointment-card" key={a.id}>
                  <div className="date-tile">
                    <b>{a.time}</b>
                    <small>{a.date}</small>
                  </div>

                  <div className="appointment-main">
                    <b>{isPatient ? a.doctor : a.patient}</b>

                    <span>
                      <Stethoscope size={13} />
                      {isPatient
                        ? a.department
                        : isDoctor
                          ? a.department
                          : `${a.department} · ${a.doctor}`}
                    </span>

                    <small>
                      <ClipboardList size={12} />
                      RDV n°{a.id}
                      {a.motif ? ` · ${a.motif}` : ''}
                    </small>

                    {urgent && isPatient && (
                      <small className="urgent-notice">
                        <AlertTriangle size={13} />
                        Rendez-vous urgent géré par le personnel médical
                      </small>
                    )}
                  </div>

                  <Badge tone={tone(a.status)}>{a.status}</Badge>

                  {(r.canEdit || r.canCancel) ? (
                    <div className="appointment-actions">
                      {r.canEdit && (
                        <button
                          type="button"
                          className="kebab"
                          title={
                            isPatient
                              ? 'Modifier la date et l’heure'
                              : 'Modifier le rendez-vous'
                          }
                          onClick={() => openEdit(a)}
                        >
                          <Pencil size={16} />
                        </button>
                      )}

                      {r.canCancel && (
                        <button
                          type="button"
                          className="kebab"
                          title="Annuler le rendez-vous"
                          onClick={() => askCancel(a)}
                        >
                          <Trash2 size={17} />
                        </button>
                      )}
                    </div>
                  ) : (
                    r.reason && (
                      <span className="muted" title={r.reason}>
                        <Lock size={14} />
                      </span>
                    )
                  )}
                </div>
              )
            })}
          </div>
        )}
      </section>

      {/* MODAL FORMULAIRE */}

      {show && (
        <div
          className="modal-backdrop"
          onClick={() => !saving && setShow(false)}
        >
          <form
            onSubmit={save}
            className="modal appointment-modal"
            onClick={e => e.stopPropagation()}
          >
            <div className="modal-head">
              <div>
                <h3>{editId ? 'Modifier le rendez-vous' : 'Nouvelle consultation'}</h3>
                <p>
                  {editId
                    ? isPatient
                      ? 'Modifiez la date et l’heure.'
                      : 'Modifiez la date, l’heure ou le motif.'
                    : 'Choisissez un médecin et un créneau disponible.'}
                </p>
              </div>

              <button
                type="button"
                onClick={() => setShow(false)}
                disabled={saving}
                title="Fermer"
              >
                <X size={19} />
              </button>
            </div>

            {/* PATIENT : choix pour médecin/admin, fixe pour le patient */}

            {!isPatient ? (
              <label>
                <span>Patient</span>
                <select
                  value={patientId}
                  onChange={e => setPatientId(e.target.value)}
                  disabled={!!editId}
                >
                  <option value="">Sélectionner un patient</option>
                  {patients.map(p => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.id})
                    </option>
                  ))}
                </select>
              </label>
            ) : (
              <div className="appointment-user-info">
                <UserRound size={17} />
                Patient connecté : {user.name}
              </div>
            )}

            {/* MÉDECIN : fixe pour un médecin, ou en modification */}

            <label>
              <span>Médecin</span>
              <select
                value={medecinId}
                onChange={e => setMedecinId(e.target.value)}
                disabled={!!editId || isDoctor}
              >
                <option value="">Sélectionner un médecin</option>
                {doctors.map(d => (
                  <option key={d.id} value={d.id}>
                    {d.nom} · {d.specialite}
                  </option>
                ))}
              </select>
            </label>

            {/* DATE */}

            <label>
              <span>Date de consultation</span>
              <input
                type="date"
                value={date}
                min={today()}
                onChange={e => {
                  setDate(e.target.value)
                  setFormError(null)
                }}
              />
            </label>

            {/* CRÉNEAUX */}

            <div className="availability-section">
              <div className="availability-title">
                <Clock3 size={16} />
                <b>Créneaux disponibles</b>
              </div>

              <div className="availability-grid">
                {TIME_SLOTS.map(slot => {
                  const state = slotState(slot)

                  return (
                    <button
                      type="button"
                      key={slot}
                      disabled={state !== 'free' || slotsLoading}
                      className={
                        heure === slot
                          ? 'time-slot selected'
                          : state !== 'free'
                            ? 'time-slot occupied'
                            : 'time-slot'
                      }
                      onClick={() => {
                        setHeure(slot)
                        setFormError(null)
                      }}
                    >
                      {slot}
                      {state === 'occupied' && <span>Occupé</span>}
                      {state === 'past' && <span>Passé</span>}
                    </button>
                  )
                })}
              </div>

              <small className="availability-note">
                {slotsLoading
                  ? 'Vérification des disponibilités...'
                  : 'Les créneaux occupés ou passés sont désactivés.'}
              </small>
            </div>

            {/* MOTIF : modifiable sauf pour un patient en modification */}

            {!(isPatient && editId) ? (
              <label>
                <span>Motif de consultation</span>
                <input
                  value={motif}
                  onChange={e => setMotif(e.target.value)}
                  placeholder="Ex. Consultation de suivi..."
                  maxLength={200}
                />
              </label>
            ) : (
              <div className="appointment-user-info">
                <ClipboardList size={17} />
                Motif conservé : {motif || 'Non renseigné'}
              </div>
            )}

            {formError && <div className="demo-warning">{formError}</div>}

            <div className="modal-actions">
              <button
                type="button"
                className="btn secondary"
                onClick={() => setShow(false)}
                disabled={saving}
              >
                Fermer
              </button>

              <button
                type="submit"
                className="btn primary"
                disabled={saving || slotsLoading}
              >
                {saving
                  ? 'Enregistrement...'
                  : editId
                    ? 'Enregistrer les modifications'
                    : isPatient
                      ? 'Confirmer la demande'
                      : 'Créer le rendez-vous'}
              </button>
            </div>

            {api.isDemo && (
              <small className="demo-warning">
                Mode démonstration : les modifications ne sont pas
                enregistrées dans le backend.
              </small>
            )}
          </form>
        </div>
      )}

      {/* MODAL CONFIRMATION D'ANNULATION */}

      {toCancel && (
        <div
          className="modal-backdrop"
          onClick={() => !cancelling && setToCancel(null)}
        >
          <div className="modal" onClick={e => e.stopPropagation()}>
            <div className="modal-head">
              <div>
                <h3>Annuler le rendez-vous ?</h3>
                <p>
                  {toCancel.date} à {toCancel.time} ·{' '}
                  {isPatient ? toCancel.doctor : toCancel.patient}
                </p>
              </div>
            </div>

            {isUrgent(toCancel.status) && (
              <div className="demo-warning">
                Ce rendez-vous est marqué urgent. Confirmez-vous l’annulation ?
              </div>
            )}

            <div className="modal-actions">
              <button
                type="button"
                className="btn secondary"
                onClick={() => setToCancel(null)}
                disabled={cancelling}
              >
                Garder
              </button>

              <button
                type="button"
                className="btn primary"
                onClick={confirmCancel}
                disabled={cancelling}
              >
                {cancelling ? 'Annulation...' : 'Oui, annuler'}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}

// ------------------------------------------------
// CARTE STATISTIQUE
// ------------------------------------------------

function Mini({
  label,
  value,
  icon,
}: {
  label: string
  value: string
  icon: React.ReactNode
}) {
  return (
    <div className="stat-card mini-stat">
      <div className="stat-top">
        <div className="stat-icon blue">{icon}</div>
      </div>

      <div className="stat-value">{value}</div>
      <div className="stat-label">{label}</div>
    </div>
  )
}