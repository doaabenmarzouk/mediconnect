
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
  CalendarClock,
  UserRound,
  Stethoscope,
  ClipboardList,
} from 'lucide-react'

import { api } from '../api/client'
import type { Doctor } from '../api/client'

import type { User } from '../api/auth'

import type {
  Appointment,
  Patient,
} from '../types'

import Badge from '../components/Badge'
import SectionTitle from '../components/SectionTitle'


// Date locale au format YYYY-MM-DD
const today = () => {
  const d = new Date()
  const p = (n: number) => String(n).padStart(2, '0')

  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}


// Créneaux proposés : toutes les 30 minutes
const TIME_SLOTS = Array.from({ length: 20 }, (_, i) => {
  const minutes = 8 * 60 + i * 30

  const hours = Math.floor(minutes / 60)
  const mins = minutes % 60

  return `${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}`
})


type StatusFilter =
  | 'Tous'
  | 'En attente'
  | 'Confirmé'
  | 'Urgent'
  | 'Terminé'


export default function Appointments({ user }: { user: User }) {

  const isPatient = user.role === 'patient'
  const isDoctor = Boolean(user.medecinId)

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
  const [statusFilter, setStatusFilter] =
    useState<StatusFilter>('Tous')

  const [dateFilter, setDateFilter] = useState('')

  // Modal
  const [show, setShow] = useState(false)
  const [editId, setEditId] = useState<string | null>(null)

  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)

  // Formulaire
  const [patientId, setPatientId] = useState(
    user.patientId ?? ''
  )

  const [medecinId, setMedecinId] = useState(
    user.medecinId ?? ''
  )

  const [date, setDate] = useState(today())
  const [heure, setHeure] = useState('09:00')
  const [motif, setMotif] = useState(
    'Consultation de suivi'
  )

  // ------------------------------------------------
  // CHARGEMENT DES DONNÉES REST
  // ------------------------------------------------

  const load = async () => {
    try {
      setLoading(true)

      const data = await api.appointments()

      setItems(data)
      setError(null)

    } catch (e) {

      setError(
        e instanceof Error
          ? e.message
          : 'Impossible de charger les rendez-vous.'
      )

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
            api.patients(),
            api.doctors(),
          ])

        if (!active) return

        setItems(appointmentsData)
        setPatients(patientsData)
        setDoctors(doctorsData)

        if (!isPatient && !user.medecinId && patientsData[0]) {
          setPatientId(patientsData[0].id)
        }

        if (!user.medecinId && doctorsData[0]) {
          setMedecinId(doctorsData[0].id)
        }

        setError(null)

      } catch (e) {

        if (!active) return

        setError(
          e instanceof Error
            ? e.message
            : 'Erreur de chargement.'
        )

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
  // STATISTIQUES
  // ------------------------------------------------

  const stats = useMemo(() => {

    const t = today()

    const todayItems = items.filter(
      a => a.date === t
    )

    return {
      today: todayItems.length,

      pending: items.filter(
        a => a.status === 'En attente'
      ).length,

      confirmed: items.filter(
        a => a.status === 'Confirmé'
      ).length,

      urgent: items.filter(
        a => a.status === 'Urgent'
      ).length,
    }

  }, [items])


  // ------------------------------------------------
  // RECHERCHE ET FILTRES
  // ------------------------------------------------

  const filteredItems = useMemo(() => {

    const normalized = search.trim().toLowerCase()

    return [...items]
      .filter(a => {

        const matchesSearch =
          !normalized ||
          a.patient?.toLowerCase().includes(normalized) ||
          a.doctor?.toLowerCase().includes(normalized) ||
          a.department?.toLowerCase().includes(normalized) ||
          a.motif?.toLowerCase().includes(normalized) ||
          String(a.id).toLowerCase().includes(normalized)

        const matchesStatus =
          statusFilter === 'Tous' ||
          a.status === statusFilter

        const matchesDate =
          !dateFilter || a.date === dateFilter

        return (
          matchesSearch &&
          matchesStatus &&
          matchesDate
        )
      })
      .sort((a, b) =>
        `${a.date} ${a.time}`.localeCompare(
          `${b.date} ${b.time}`
        )
      )

  }, [items, search, statusFilter, dateFilter])


  // ------------------------------------------------
  // DISPONIBILITÉS
  // ------------------------------------------------

  const occupiedSlots = useMemo(() => {

    return items
      .filter(a =>
        a.date === date &&
        a.medecinId === medecinId &&
        a.status !== 'Terminé' &&
        a.id !== editId
      )
      .map(a => a.time)

  }, [items, date, medecinId, editId])


  const availableSlots = TIME_SLOTS.filter(
    slot => !occupiedSlots.includes(slot)
  )


  // ------------------------------------------------
  // CRÉATION
  // ------------------------------------------------

  const openCreate = () => {

    setEditId(null)
    setFormError(null)
    setInfo(null)

    setPatientId(user.patientId ?? (
      patients[0]?.id ?? ''
    ))

    setMedecinId(user.medecinId ?? (
      doctors[0]?.id ?? ''
    ))

    setDate(today())
    setHeure('09:00')
    setMotif('Consultation de suivi')

    setShow(true)
  }


  // ------------------------------------------------
  // MODIFICATION
  // ------------------------------------------------

  const openEdit = (a: Appointment) => {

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
  // ENREGISTREMENT
  // ------------------------------------------------

  const save = async () => {

    const m = motif.trim()

    if (!patientId) {
      setFormError('Veuillez sélectionner un patient.')
      return
    }

    if (!medecinId) {
      setFormError('Veuillez sélectionner un médecin.')
      return
    }

    if (!date || !heure) {
      setFormError('Date et heure obligatoires.')
      return
    }

    if (date < today()) {
      setFormError('La date doit être aujourd’hui ou ultérieure.')
      return
    }

    if (m.length < 3) {
      setFormError('Le motif doit contenir au moins 3 caractères.')
      return
    }

    if (!TIME_SLOTS.includes(heure)) {
      setFormError('Veuillez sélectionner un créneau valide.')
      return
    }

    if (occupiedSlots.includes(heure)) {
      setFormError('Ce créneau semble déjà occupé. Choisissez-en un autre.')
      return
    }

    setSaving(true)
    setFormError(null)
    setInfo(null)

    const payload = {
      patient_id: patientId,
      medecin_id: medecinId,
      date,
      heure,
      motif: m,
    }

    try {

      if (api.isDemo) {

        const p = patients.find(x => x.id === patientId)
        const d = doctors.find(x => x.id === medecinId)

        const row: Appointment = {
          id: editId ?? String(Date.now()),

          patient: p?.name ?? patientId,
          doctor: d?.nom ?? medecinId,
          department: d?.specialite ?? '—',

          date,
          time: heure,
          status: 'En attente',

          patientId,
          medecinId,
          motif: m,
        }

        setItems(previous =>
          editId
            ? previous.map(x =>
                x.id === editId ? row : x
              )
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
          ? 'Rendez-vous modifié avec succès.'
          : 'Demande de rendez-vous créée avec succès.'
      )

    } catch (e) {

      setFormError(
        e instanceof Error
          ? e.message
          : 'Erreur lors de l’enregistrement.'
      )

    } finally {

      setSaving(false)

    }
  }


  // ------------------------------------------------
  // ANNULATION
  // ------------------------------------------------

  const cancel = async (a: Appointment) => {

    if (
      !window.confirm(
        `Voulez-vous vraiment annuler le rendez-vous n°${a.id} avec ${a.patient} ?`
      )
    ) return

    try {

      if (api.isDemo) {

        setItems(previous =>
          previous.filter(x => x.id !== a.id)
        )

      } else {

        await api.deleteAppointment(a.id)
        await load()

      }

      setInfo(`Rendez-vous n°${a.id} supprimé.`)

    } catch (e) {

      setInfo(
        `Échec de l'annulation : ${
          e instanceof Error ? e.message : String(e)
        }`
      )

    }
  }


  // ------------------------------------------------
  // STATUTS
  // ------------------------------------------------

  const tone = (s: Appointment['status']) => {

    switch (s) {

      case 'Urgent':
        return 'danger'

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

      {/* EN-TÊTE */}

      <SectionTitle
        title="Gestion des rendez-vous"
        sub={
          isPatient
            ? 'Consultez et gérez vos consultations médicales.'
            : 'Organisez les consultations et gérez votre planning médical.'
        }
        action={
          <button
            className="btn primary"
            onClick={openCreate}
          >
            <Plus size={17} />
            Nouveau rendez-vous
          </button>
        }
      />


      {/* NOTIFICATIONS */}

      {info && (
        <div className="page-hint">
          {info}
          <button
            onClick={() => setInfo(null)}
            title="Fermer"
          >
            <X size={14} />
          </button>
        </div>
      )}

      {error && (
        <div className="empty">
          {error}
          <button className="btn secondary" onClick={load}>
            Réessayer
          </button>
        </div>
      )}


      {/* STATISTIQUES */}

      <div className="stats-grid compact">

        <Mini
          label="Aujourd'hui"
          value={String(stats.today)}
          icon={<CalendarDays />}
        />

        <Mini
          label="En attente"
          value={String(stats.pending)}
          icon={<Clock3 />}
        />

        <Mini
          label="Confirmés"
          value={String(stats.confirmed)}
          icon={<CheckCircle2 />}
        />

        <Mini
          label="Urgents"
          value={String(stats.urgent)}
          icon={<AlertTriangleIcon />}
        />

      </div>


      {/* PLANNING */}

      <section className="panel">

        <div className="panel-head">

          <div>
            <h3>Planning des consultations</h3>
            <p>
              {filteredItems.length} rendez-vous affichés
            </p>
          </div>

        </div>


        {/* RECHERCHE ET FILTRES */}

        <div className="appointment-filters">

          <div className="appointment-search">
            <Search size={17} />

            <input
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Rechercher un patient, médecin ou motif..."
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
              className="btn secondary"
              onClick={() => setDateFilter('')}
            >
              <X size={14} />
              Effacer
            </button>
          )}

        </div>


        {/* FILTRES PAR STATUT */}

        <div className="appointment-tabs">

          {(
            [
              'Tous',
              'En attente',
              'Confirmé',
              'Urgent',
              'Terminé',
            ] as StatusFilter[]
          ).map(status => (

            <button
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


        {/* LISTE */}

        {loading ? (

          <div className="empty">
            Chargement des rendez-vous...
          </div>

        ) : filteredItems.length === 0 ? (

          <div className="empty">
            Aucun rendez-vous ne correspond à votre recherche.
          </div>

        ) : (

          <div className="appointments-list">

            {filteredItems.map(a => (

              <div
                className="appointment-card"
                key={a.id}
              >

                <div className="date-tile">
                  <b>{a.time}</b>
                  <small>{a.date}</small>
                </div>


                <div className="appointment-main">

                  <b>{a.patient}</b>

                  <span>
                    <Stethoscope size={13} />
                    {a.department} · {a.doctor}
                  </span>

                  <small>
                    <ClipboardList size={12} />
                    RDV n°{a.id}
                    {a.motif ? ` · ${a.motif}` : ''}
                  </small>

                </div>


                <Badge tone={tone(a.status)}>
                  {a.status}
                </Badge>


                {/* ACTIONS */}

                {a.status !== 'Terminé' && (

                  <div className="appointment-actions">

                    <button
                      className="kebab"
                      title="Modifier le rendez-vous"
                      onClick={() => openEdit(a)}
                    >
                      <Pencil size={16} />
                    </button>

                    <button
                      className="kebab"
                      title="Annuler le rendez-vous"
                      onClick={() => cancel(a)}
                    >
                      <Trash2 size={17} />
                    </button>

                  </div>

                )}

              </div>

            ))}

          </div>

        )}

      </section>


      {/* MODAL DE CRÉATION / MODIFICATION */}

      {show && (

        <div
          className="modal-backdrop"
          onClick={() => !saving && setShow(false)}
        >

          <div
            className="modal appointment-modal"
            onClick={e => e.stopPropagation()}
          >

            <div className="modal-head">

              <div>

                <h3>
                  {editId
                    ? 'Modifier le rendez-vous'
                    : 'Nouvelle consultation'}
                </h3>

                <p>
                  {editId
                    ? `Modification du rendez-vous n°${editId}`
                    : 'Choisissez un médecin et un créneau disponible.'}
                </p>

              </div>

              <button
                onClick={() => setShow(false)}
                disabled={saving}
                title="Fermer"
              >
                <X size={19} />
              </button>

            </div>


            {/* PATIENT */}

            {!isPatient ? (

              <label>
                <span>Patient</span>

                <select
                  value={patientId}
                  onChange={e => setPatientId(e.target.value)}
                  disabled={!!editId}
                >

                  <option value="">
                    Sélectionner un patient
                  </option>

                  {patients.map(p => (

                    <option
                      key={p.id}
                      value={p.id}
                    >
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


            {/* MÉDECIN */}

            <label>
              <span>Médecin</span>

              <select
                value={medecinId}
                onChange={e => setMedecinId(e.target.value)}
                disabled={!!editId || isDoctor}
              >

                <option value="">
                  Sélectionner un médecin
                </option>

                {doctors.map(d => (

                  <option
                    key={d.id}
                    value={d.id}
                  >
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


            {/* CRÉNEAUX DISPONIBLES */}

            <div className="availability-section">

              <div className="availability-title">
                <Clock3 size={16} />
                <b>Créneaux disponibles</b>
              </div>

              <div className="availability-grid">

                {TIME_SLOTS.map(slot => {

                  const occupied = occupiedSlots.includes(slot)

                  return (

                    <button
                      type="button"
                      key={slot}
                      disabled={occupied}
                      className={
                        heure === slot
                          ? 'time-slot selected'
                          : occupied
                          ? 'time-slot occupied'
                          : 'time-slot'
                      }
                      onClick={() => {
                        setHeure(slot)
                        setFormError(null)
                      }}
                    >
                      {slot}
                      {occupied && <span>Occupé</span>}
                    </button>

                  )

                })}

              </div>

              <small className="availability-note">
                Les horaires occupés sont désactivés.
                La réservation reste soumise à la validation du serveur.
              </small>

            </div>


            {/* MOTIF */}

            <label>
              <span>Motif de consultation</span>

              <input
                value={motif}
                onChange={e => setMotif(e.target.value)}
                placeholder="Ex. Consultation de suivi..."
                maxLength={200}
              />

            </label>


            {/* ERREUR */}

            {formError && (
              <div className="demo-warning">
                {formError}
              </div>
            )}


            {/* ACTIONS */}

            <div className="modal-actions">

              <button
                className="btn secondary"
                onClick={() => setShow(false)}
                disabled={saving}
              >
                Annuler
              </button>

              <button
                className="btn primary"
                onClick={save}
                disabled={saving}
              >
                {saving
                  ? 'Enregistrement...'
                  : editId
                  ? 'Enregistrer les modifications'
                  : 'Confirmer la demande'}
              </button>

            </div>


            {api.isDemo && (

              <small className="demo-warning">
                Mode démonstration : les modifications ne sont pas
                enregistrées dans le backend.
              </small>

            )}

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

        <div className="stat-icon blue">
          {icon}
        </div>

      </div>

      <div className="stat-value">
        {value}
      </div>

      <div className="stat-label">
        {label}
      </div>

    </div>

  )
}


// Icône d'urgence
function AlertTriangleIcon() {
  return <CalendarClock />
}
