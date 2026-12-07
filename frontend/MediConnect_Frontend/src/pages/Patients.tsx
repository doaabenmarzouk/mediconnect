
import { useEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'

import {
  Search,
  Filter,
  Download,
  HeartPulse,
  MoreHorizontal,
  RefreshCw,
  X,
  UserRound,
  Activity,
  FileText,
  Pill,
  Bell,
  Ambulance,
  CalendarDays,
  Clock,
  AlertTriangle,
  ClipboardList,
  Thermometer,
  Droplets,
  Stethoscope,
} from 'lucide-react'

import { api } from '../api/client'
import type { Doctor } from '../api/client'

import { etatConstantes } from '../api/alertUtils'
import type { Etat } from '../api/alertUtils'

import type { User } from '../api/auth'
import type { Patient } from '../types'

import Badge from '../components/Badge'
import SectionTitle from '../components/SectionTitle'

// =====================================================
// TYPES
// =====================================================

type PatientsProps = {
  user: User
  query: string
}

type PatientDetail = Awaited<
  ReturnType<typeof api.patientDetail>
>

type RecordData = Record<string, any>

const REFRESH_MS = 5000

const riskFilters = [
  'Tous',
  'Critique',
  'Élevé',
  'Modéré',
  'Faible',
]

// =====================================================
// HELPERS
// =====================================================

function getRecord(value: unknown): RecordData {
  if (
    value &&
    typeof value === 'object' &&
    !Array.isArray(value)
  ) {
    return value as RecordData
  }

  return {}
}

function getValue(
  object: RecordData | null | undefined,
  keys: string[],
  fallback = 'Non renseigné'
): string {
  for (const key of keys) {
    const value = object?.[key]

    if (
      value !== undefined &&
      value !== null &&
      value !== ''
    ) {
      if (typeof value === 'object') {
        return fallback
      }

      return String(value)
    }
  }

  return fallback
}

function formatDate(value: unknown): string {
  if (!value) return 'Date non renseignée'

  let date: Date

  if (typeof value === 'number') {
    date = new Date(
      value < 1e11 ? value * 1000 : value
    )
  } else {
    date = new Date(String(value))
  }

  if (Number.isNaN(date.getTime())) {
    return String(value)
  }

  return date.toLocaleString('fr-FR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

function getRiskTone(risk: string) {
  switch (risk) {
    case 'Critique':
      return 'danger'

    case 'Élevé':
      return 'warning'

    case 'Modéré':
      return 'info'

    default:
      return 'success'
  }
}

function getEtatTone(etat: Etat) {
  switch (etat) {
    case 'Critique':
      return 'danger'

    case 'Attention':
      return 'warning'

    default:
      return 'success'
  }
}

function getSeverityTone(severity: string) {
  const value = severity.toLowerCase()

  if (value.includes('critique')) {
    return 'danger'
  }

  if (
    value.includes('élevée') ||
    value.includes('elevee')
  ) {
    return 'warning'
  }

  return 'info'
}

function getStatusTone(status: string) {
  const value = status.toLowerCase()

  if (
    value.includes('critique') ||
    value.includes('urgent') ||
    value.includes('annul')
  ) {
    return 'danger'
  }

  if (
    value.includes('cours') ||
    value.includes('attente') ||
    value.includes('progression')
  ) {
    return 'warning'
  }

  if (
    value.includes('termin') ||
    value.includes('résolu') ||
    value.includes('resolu') ||
    value.includes('confirm') ||
    value.includes('ouvert')
  ) {
    return 'success'
  }

  return 'info'
}

function hasMeasure(patient: Patient) {
  return !(
    patient.heartRate === 0 &&
    patient.oxygen === 0 &&
    patient.temperature === 0
  )
}

function lastActivity(patient: Patient) {
  return patient.lastSeen || 'Non renseignée'
}

function getInitials(name: string) {
  return name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map(part => part[0])
    .join('')
    .toUpperCase()
}

function getMedicationName(item: unknown) {
  if (typeof item === 'string') {
    return item
  }

  return getValue(
    getRecord(item),
    ['nom', 'name', 'medicament', 'libelle']
  )
}

function getMedicationDetails(item: unknown) {
  const medication = getRecord(item)

  return {
    dosage: getValue(
      medication,
      ['dosage', 'dose', 'posologie'],
      ''
    ),

    frequency: getValue(
      medication,
      ['frequence', 'frequency', 'instructions'],
      ''
    ),

    duration: getValue(
      medication,
      ['duree', 'duration'],
      ''
    ),
  }
}

const PROFILE_LABELS: Record<string, string> = {
  nom: 'Nom',
  prenom: 'Prénom',
  date_naissance: 'Date de naissance',
  telephone: 'Téléphone',
  email: 'Email',
  adresse: 'Adresse',
  contact_urgence: "Contact d'urgence",
}

// =====================================================
// REUSABLE COMPONENTS
// =====================================================

function EmptyState({
  children,
}: {
  children: ReactNode
}) {
  return (
    <div className="medical-empty">
      {children}
    </div>
  )
}

function MedicalSection({
  title,
  icon,
  count,
  children,
}: {
  title: string
  icon: ReactNode
  count?: number
  children: ReactNode
}) {
  return (
    <section className="medical-section">
      <h3 className="medical-section-title">
        {icon}

        <span>{title}</span>

        {count !== undefined && (
          <span className="record-count">
            {count}
          </span>
        )}
      </h3>

      {children}
    </section>
  )
}

function VitalCard({
  title,
  value,
  icon,
}: {
  title: string
  value: string
  icon: ReactNode
}) {
  return (
    <div className="vital-card">
      <div className="vital-heading">
        {icon}
        <span>{title}</span>
      </div>

      <strong>{value}</strong>
    </div>
  )
}

// =====================================================
// MAIN PAGE
// =====================================================

export default function Patients({
  query,
}: PatientsProps) {

  const [data, setData] = useState<Patient[]>([])
  const [doctors, setDoctors] = useState<Doctor[]>([])

  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [riskFilter, setRiskFilter] = useState('Tous')
  const [serviceFilter, setServiceFilter] = useState('Tous')
  const [pathologyFilter, setPathologyFilter] = useState('Tous')

  const [selectedPatient, setSelectedPatient] =
    useState<Patient | null>(null)

  const [detail, setDetail] = useState<PatientDetail>(null)

  const [detailLoading, setDetailLoading] =
    useState(false)

  const [detailError, setDetailError] =
    useState<string | null>(null)

  const detailRef = useRef<HTMLElement | null>(null)
  const requestId = useRef(0)

  // ===================================================
  // LOAD PATIENTS
  // ===================================================

  const loadPatients = async () => {
    try {
      setLoading(true)
      setError(null)

      const result = await api.patients()

      setData(result)
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Impossible de charger les patients.'
      )
    } finally {
      setLoading(false)
    }
  }

  // ===================================================
  // AUTOMATIC REFRESH
  // ===================================================

  useEffect(() => {
    let active = true

    const fetchPatients = async (silent: boolean) => {
      try {
        if (!silent) {
          setLoading(true)
          setError(null)
        }

        const result = await api.patients()

        if (!active) return

        setData(result)

        if (silent) {
          setError(null)
        }
      } catch (err) {
        if (active && !silent) {
          setError(
            err instanceof Error
              ? err.message
              : 'Impossible de charger les patients.'
          )
        }
      } finally {
        if (active && !silent) {
          setLoading(false)
        }
      }
    }

    fetchPatients(false)

    api.doctors()
      .then(result => {
        if (active) {
          setDoctors(result)
        }
      })
      .catch(() => {})

    const timer = window.setInterval(() => {
      fetchPatients(true)
    }, REFRESH_MS)

    return () => {
      active = false
      window.clearInterval(timer)
    }
  }, [])

  // ===================================================
  // DOCTOR NAME
  // ===================================================

  const doctorName = (id: string) => {
    if (!id) return 'Non renseigné'

    return (
      doctors.find(doctor => doctor.id === id)?.nom ??
      id
    )
  }

  // ===================================================
  // FILTER OPTIONS
  // ===================================================

  const services = useMemo(() => {
    const values = data
      .map(patient => patient.room)
      .filter(Boolean)

    return [
      'Tous',
      ...Array.from(new Set(values)),
    ] as string[]
  }, [data])

  const pathologies = useMemo(() => {
    const values = data
      .map(patient => patient.condition)
      .filter(Boolean)

    return [
      'Tous',
      ...Array.from(new Set(values)),
    ] as string[]
  }, [data])

  // ===================================================
  // SEARCH AND FILTERS
  // ===================================================

  const shown = useMemo(() => {
    const search = query.trim().toLowerCase()

    return data.filter(patient => {
      const service = patient.room || ''

      const searchable = [
        patient.name,
        patient.condition,
        service,
      ].join(' ').toLowerCase()

      const matchesSearch =
        searchable.includes(search)

      const matchesRisk =
        riskFilter === 'Tous' ||
        patient.risk === riskFilter

      const matchesService =
        serviceFilter === 'Tous' ||
        service === serviceFilter

      const matchesPathology =
        pathologyFilter === 'Tous' ||
        patient.condition === pathologyFilter

      return (
        matchesSearch &&
        matchesRisk &&
        matchesService &&
        matchesPathology
      )
    })
  }, [
    data,
    query,
    riskFilter,
    serviceFilter,
    pathologyFilter,
  ])

  // ===================================================
  // OPEN PATIENT MEDICAL RECORD
  // ===================================================

  const openPatient = async (patient: Patient) => {
    const id = ++requestId.current

    setSelectedPatient(patient)
    setDetail(null)
    setDetailError(null)
    setDetailLoading(true)

    window.setTimeout(() => {
      detailRef.current?.scrollIntoView({
        behavior: 'smooth',
        block: 'start',
      })
    }, 100)

    try {
      const result = await api.patientDetail(patient.id)

      if (id !== requestId.current) return

      if (!result) {
        setDetailError(
          'Aucun dossier médical détaillé disponible pour ce patient.'
        )
        return
      }

      setDetail(result)
    } catch (err) {
      if (id !== requestId.current) return

      setDetailError(
        err instanceof Error
          ? err.message
          : 'Impossible de charger le dossier médical.'
      )
    } finally {
      if (id === requestId.current) {
        setDetailLoading(false)
      }
    }
  }

  // ===================================================
  // CLOSE MEDICAL RECORD
  // ===================================================

  const closePatient = () => {
    requestId.current++

    setSelectedPatient(null)
    setDetail(null)
    setDetailError(null)
    setDetailLoading(false)
  }

  // ===================================================
  // CSV EXPORT
  // ===================================================

  const exportPatients = () => {
    if (shown.length === 0) return

    const headers = [
      'Nom du patient',
      'Age',
      'Pathologie',
      'Service',
      'Frequence cardiaque',
      'SpO2',
      'Temperature',
      'Risque',
      'Etat actuel',
      'Derniere mesure',
    ]

    const escapeCSV = (value: unknown) => {
      const text = String(value ?? '')

      const safe = /^[=+\-@]/.test(text)
        ? `'${text}`
        : text

      return `"${safe.replace(/"/g, '""')}"`
    }

    const rows = shown.map(patient => [
      patient.name,
      patient.age,
      patient.condition,
      patient.room,
      hasMeasure(patient) ? patient.heartRate : '',
      hasMeasure(patient) ? patient.oxygen : '',
      hasMeasure(patient) ? patient.temperature : '',
      patient.risk,
      hasMeasure(patient)
        ? etatConstantes(patient)
        : '',
      patient.lastSeen,
    ])

    const csv = [
      headers.map(escapeCSV).join(';'),
      ...rows.map(row =>
        row.map(escapeCSV).join(';')
      ),
    ].join('\r\n')

    const blob = new Blob(
      ['\uFEFF' + csv],
      { type: 'text/csv;charset=utf-8;' }
    )

    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')

    link.href = url
    link.download = 'liste-patients.csv'

    document.body.appendChild(link)
    link.click()
    link.remove()

    URL.revokeObjectURL(url)
  }

  // ===================================================
  // DETAIL DATA
  // ===================================================

  const patientDetail = detail?.patient

  const treatments = detail?.traitements ?? []
  const prescriptions = detail?.ordonnances ?? []
  const alerts = detail?.alertes ?? []
  const interventions = detail?.interventions ?? []

  // ===================================================
  // RENDER
  // ===================================================

  return (
    <>
      <style>{`

        .patients-page {
          width: 100%;
        }

        .patients-toolbar {
          display: flex;
          justify-content: space-between;
          align-items: center;
          gap: 14px;
          flex-wrap: wrap;
          margin: 22px 0;
        }

        .patients-search {
          display: flex;
          align-items: center;
          gap: 10px;
          min-width: 240px;
          flex: 1;
          max-width: 420px;
          padding: 11px 14px;
          border: 1px solid var(--border, #e5e7eb);
          border-radius: 10px;
          background: var(--surface, #fff);
        }

        .patients-search input {
          width: 100%;
          border: none;
          outline: none;
          background: transparent;
          color: inherit;
          font: inherit;
        }

        .patients-filters {
          display: flex;
          gap: 7px;
          align-items: center;
          flex-wrap: wrap;
        }

        .patients-filters button {
          border: 1px solid var(--border, #e5e7eb);
          border-radius: 8px;
          padding: 8px 11px;
          background: transparent;
          color: inherit;
          cursor: pointer;
          font: inherit;
          font-size: 13px;
        }

        .patients-filters button.filter-active {
          background: var(--primary, #2563eb);
          border-color: var(--primary, #2563eb);
          color: white;
        }

        .filter-select {
          padding: 9px 11px;
          border: 1px solid var(--border, #e5e7eb);
          border-radius: 8px;
          background: var(--surface, #fff);
          color: inherit;
          font: inherit;
          font-size: 13px;
          max-width: 210px;
        }

        .patients-export {
          display: inline-flex;
          align-items: center;
          gap: 8px;
        }

        .patients-table-wrap {
          width: 100%;
          overflow-x: auto;
        }

        .patients-table {
          width: 100%;
          border-collapse: collapse;
          min-width: 900px;
        }

        .patients-table th,
        .patients-table td {
          padding: 14px 12px;
          text-align: left;
          border-bottom: 1px solid var(--border, #e5e7eb);
          white-space: nowrap;
        }

        .patients-table th {
          font-size: 12px;
          color: var(--muted, #64748b);
          font-weight: 600;
        }

        .patients-table tbody tr:hover {
          background: var(--surface-hover, #f8fafc);
        }

        .patient-cell {
          display: flex;
          align-items: center;
          gap: 11px;
        }

        .patient-cell small {
          display: block;
          color: var(--muted, #64748b);
          margin-top: 4px;
        }

        .patient-avatar {
          display: flex;
          align-items: center;
          justify-content: center;
          width: 44px;
          height: 44px;
          flex-shrink: 0;
          border-radius: 50%;
          background: #eff6ff;
          color: #2563eb;
          font-weight: 700;
        }

        .patient-heart {
          display: inline-flex;
          align-items: center;
          gap: 6px;
        }

        .patient-actions {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          border: 1px solid var(--border, #e5e7eb);
          background: transparent;
          color: inherit;
          padding: 7px;
          border-radius: 8px;
          cursor: pointer;
        }

        .patient-actions:hover {
          background: var(--surface, #f1f5f9);
        }

        .patients-empty {
          text-align: center;
          padding: 30px 16px;
          color: var(--muted, #64748b);
        }

        .patients-retry {
          margin-top: 12px;
          display: inline-flex;
          align-items: center;
          gap: 7px;
        }

        .patients-hint {
          color: var(--muted, #64748b);
          font-size: 13px;
          margin-top: 14px;
        }

        .medical-detail {
          margin-top: 24px;
          padding: 22px;
          border: 1px solid var(--border, #e5e7eb);
          border-radius: 14px;
          background: var(--surface, #fff);
          scroll-margin-top: 25px;
        }

        .medical-detail-header {
          display: flex;
          justify-content: space-between;
          align-items: flex-start;
          gap: 16px;
          margin-bottom: 22px;
        }

        .medical-detail-header h2 {
          margin: 0;
          font-size: 21px;
        }

        .medical-detail-header p {
          margin: 6px 0 0;
          color: var(--muted, #64748b);
          font-size: 13px;
        }

        .medical-close {
          display: inline-flex;
          align-items: center;
          gap: 7px;
          border: 1px solid var(--border, #e5e7eb);
          border-radius: 8px;
          padding: 8px 12px;
          background: transparent;
          color: inherit;
          cursor: pointer;
        }

        .medical-profile {
          display: flex;
          align-items: center;
          gap: 15px;
          padding: 18px;
          border: 1px solid var(--border, #e5e7eb);
          border-radius: 12px;
          margin-bottom: 22px;
        }

        .medical-profile h3 {
          margin: 0 0 5px;
        }

        .medical-profile p {
          margin: 0 0 8px;
          color: var(--muted, #64748b);
          font-size: 13px;
        }

        .medical-section {
          margin-top: 25px;
        }

        .medical-section-title {
          display: flex;
          align-items: center;
          gap: 9px;
          margin: 0 0 13px;
          font-size: 16px;
        }

        .record-count {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          min-width: 23px;
          height: 23px;
          padding: 0 6px;
          border-radius: 20px;
          background: var(--surface, #f1f5f9);
          font-size: 12px;
        }

        .medical-vitals {
          display: grid;
          grid-template-columns: repeat(4, minmax(0, 1fr));
          gap: 12px;
        }

        .vital-card {
          border: 1px solid var(--border, #e5e7eb);
          border-radius: 11px;
          padding: 15px;
          min-width: 0;
        }

        .vital-heading {
          display: flex;
          align-items: center;
          gap: 8px;
          color: var(--muted, #64748b);
          font-size: 12px;
          margin-bottom: 12px;
        }

        .vital-card strong {
          font-size: 18px;
          overflow-wrap: anywhere;
        }

        .record-list {
          display: grid;
          gap: 11px;
        }

        .record-card {
          padding: 15px;
          border: 1px solid var(--border, #e5e7eb);
          border-radius: 11px;
          background: var(--surface, #fff);
        }

        .record-main {
          display: flex;
          align-items: center;
          gap: 12px;
          min-width: 0;
        }

        .record-icon {
          width: 40px;
          height: 40px;
          border-radius: 10px;
          display: flex;
          align-items: center;
          justify-content: center;
          flex-shrink: 0;
        }

        .treatment-icon {
          background: #eff6ff;
          color: #2563eb;
        }

        .prescription-icon {
          background: #f1f5f9;
          color: #475569;
        }

        .alert-icon {
          background: #fff7ed;
          color: #c2410c;
        }

        .intervention-icon {
          background: #f0fdf4;
          color: #15803d;
        }

        .record-content {
          flex: 1;
          min-width: 0;
        }

        .record-content h4 {
          margin: 0;
          font-size: 14px;
          font-weight: 650;
        }

        .record-subtitle {
          margin: 5px 0 0;
          color: var(--muted, #64748b);
          font-size: 12px;
        }

        .record-meta {
          display: flex;
          align-items: center;
          gap: 15px;
          flex-wrap: wrap;
          margin: 13px 0 0 52px;
        }

        .meta-item {
          display: flex;
          align-items: center;
          gap: 7px;
          color: var(--muted, #64748b);
          font-size: 12px;
        }

        .record-top {
          display: flex;
          justify-content: space-between;
          align-items: center;
          gap: 12px;
        }

        .medications-block {
          margin-top: 15px;
          padding: 13px;
          border-radius: 9px;
          background: var(--surface, #f8fafc);
        }

        .medications-block h5 {
          display: flex;
          align-items: center;
          gap: 8px;
          margin: 0 0 12px;
          font-size: 13px;
        }

        .medication-list {
          display: grid;
          gap: 11px;
        }

        .medication-item {
          display: flex;
          align-items: flex-start;
          gap: 10px;
        }

        .medication-dot {
          width: 8px;
          height: 8px;
          margin-top: 6px;
          border-radius: 50%;
          background: var(--primary, #2563eb);
          flex-shrink: 0;
        }

        .medication-content {
          display: grid;
          gap: 4px;
        }

        .medication-content strong {
          font-size: 13px;
        }

        .medication-content span {
          color: var(--muted, #64748b);
          font-size: 12px;
        }

        .medical-empty {
          color: var(--muted, #64748b);
          font-size: 13px;
          padding: 12px 0;
        }

        .medical-loading,
        .medical-error {
          padding: 24px;
          text-align: center;
          color: var(--muted, #64748b);
        }

        .medical-error {
          color: #dc2626;
        }

        @media (max-width: 900px) {
          .medical-vitals {
            grid-template-columns: repeat(2, minmax(0, 1fr));
          }
        }

        @media (max-width: 600px) {
          .medical-vitals {
            grid-template-columns: 1fr;
          }

          .medical-detail {
            padding: 14px;
          }

          .medical-detail-header {
            align-items: center;
          }

          .patients-toolbar {
            align-items: stretch;
          }

          .patients-search {
            max-width: none;
          }

          .filter-select {
            max-width: none;
            width: 100%;
          }

          .record-meta {
            margin-left: 0;
          }
        }

      `}</style>

      <div className="patients-page">

        {/* =========================================
            PAGE HEADER
        ========================================= */}

        <SectionTitle
          title="Patients"
          sub="Gestion des patients, suivi des constantes vitales et dossiers médicaux."
          action={
            <button
              type="button"
              className="btn primary patients-export"
              onClick={exportPatients}
              disabled={loading || shown.length === 0}
            >
              <Download size={16} />
              Exporter
            </button>
          }
        />

        {/* =========================================
            SEARCH AND FILTERS
        ========================================= */}

        <div className="patients-toolbar">

          <div className="patients-search">
            <Search size={17} />

            <input
              placeholder="Rechercher un patient..."
              value={query}
              readOnly
              aria-label="Recherche de patients"
            />
          </div>

          <div className="patients-filters">

            <Filter size={16} />

            {riskFilters.map(item => (
              <button
                key={item}
                type="button"
                className={
                  riskFilter === item
                    ? 'filter-active'
                    : ''
                }
                onClick={() => setRiskFilter(item)}
              >
                {item}
              </button>
            ))}

          </div>

          <select
            className="filter-select"
            value={serviceFilter}
            onChange={event =>
              setServiceFilter(event.target.value)
            }
            aria-label="Filtrer par service"
          >
            {services.map(service => (
              <option key={service} value={service}>
                {service === 'Tous'
                  ? 'Tous les services'
                  : service}
              </option>
            ))}
          </select>

          <select
            className="filter-select"
            value={pathologyFilter}
            onChange={event =>
              setPathologyFilter(event.target.value)
            }
            aria-label="Filtrer par pathologie"
          >
            {pathologies.map(pathology => (
              <option key={pathology} value={pathology}>
                {pathology === 'Tous'
                  ? 'Toutes les pathologies'
                  : pathology}
              </option>
            ))}
          </select>

        </div>

        {/* =========================================
            PATIENT TABLE
        ========================================= */}

        <section className="panel">

          <div className="patients-table-wrap">

            <table className="patients-table">

              <thead>
                <tr>
                  <th>Patient</th>
                  <th>Service</th>
                  <th>Pathologie</th>
                  <th>Fréquence cardiaque</th>
                  <th>SpO₂</th>
                  <th>Risque médical</th>
                  <th>État actuel</th>
                  <th>Dernière mesure</th>
                  <th>Action</th>
                </tr>
              </thead>

              <tbody>

                {!loading && !error && shown.map(patient => (

                  <tr key={patient.id}>

                    <td>
                      <div className="patient-cell">

                        <div className="patient-avatar">
                          {patient.initials || getInitials(patient.name)}
                        </div>

                        <div>
                          <b>{patient.name}</b>

                          <small>
                            {patient.age} ans
                          </small>
                        </div>

                      </div>
                    </td>

                    <td>
                      {patient.room || 'Non renseigné'}
                    </td>

                    <td>
                      {patient.condition || 'Non renseignée'}
                    </td>

                    <td>
                      {hasMeasure(patient) ? (
                        <span className="patient-heart">
                          <HeartPulse size={15} />
                          {patient.heartRate} bpm
                        </span>
                      ) : '—'}
                    </td>

                    <td>
                      {hasMeasure(patient)
                        ? `${patient.oxygen}%`
                        : '—'}
                    </td>

                    <td>
                      <Badge tone={getRiskTone(patient.risk)}>
                        {patient.risk}
                      </Badge>
                    </td>

                    <td>
                      {hasMeasure(patient) ? (
                        <Badge
                          tone={getEtatTone(
                            etatConstantes(patient)
                          )}
                        >
                          {etatConstantes(patient)}
                        </Badge>
                      ) : '—'}
                    </td>

                    <td className="muted">
                      {lastActivity(patient)}
                    </td>

                    <td>
                      <button
                        type="button"
                        className="patient-actions"
                        title="Consulter le dossier médical"
                        aria-label={`Consulter le dossier de ${patient.name}`}
                        onClick={() => openPatient(patient)}
                      >
                        <MoreHorizontal size={18} />
                      </button>
                    </td>

                  </tr>

                ))}

              </tbody>

            </table>

            {loading && (
              <div className="patients-empty">
                <RefreshCw size={20} />
                <p>Chargement des patients...</p>
              </div>
            )}

            {!loading && error && (
              <div className="patients-empty">

                <p>Erreur : {error}</p>

                <button
                  type="button"
                  className="btn primary patients-retry"
                  onClick={loadPatients}
                >
                  <RefreshCw size={15} />
                  Réessayer
                </button>

              </div>
            )}

            {!loading && !error && shown.length === 0 && (
              <div className="patients-empty">
                Aucun patient ne correspond aux filtres.
              </div>
            )}

          </div>

        </section>

        {/* =========================================
            FOOTER INFORMATION
        ========================================= */}

        {!loading && !error && (
          <p className="patients-hint">
            {shown.length} patient(s) affiché(s) sur {data.length}.
            Actualisation automatique toutes les 5 secondes.
          </p>
        )}

        {api.isDemo && (
          <p className="patients-hint">
            Mode démonstration : les données affichées peuvent être fictives.
          </p>
        )}

        {/* =========================================
            MEDICAL RECORD
        ========================================= */}

        {selectedPatient && (

          <section
            className="medical-detail"
            ref={detailRef}
          >

            {/* HEADER */}

            <div className="medical-detail-header">

              <div>
                <h2>Dossier médical</h2>

                <p>
                  Patient : {selectedPatient.name}
                </p>
              </div>

              <button
                type="button"
                className="medical-close"
                onClick={closePatient}
              >
                <X size={16} />
                Fermer
              </button>

            </div>

            {detailLoading && (
              <div className="medical-loading">
                <RefreshCw size={20} />
                <p>Chargement du dossier médical...</p>
              </div>
            )}

            {detailError && (
              <div className="medical-error">
                {detailError}
              </div>
            )}

            {/* DETAILS */}

            {detail && patientDetail && (

              <>

                {/* =================================
                    PATIENT PROFILE
                ================================= */}

                <div className="medical-profile">

                  <div className="patient-avatar">
                    {patientDetail.initials ||
                      getInitials(patientDetail.name)}
                  </div>

                  <div>

                    <h3>{patientDetail.name}</h3>

                    <p>
                      {patientDetail.age} ans
                    </p>

                    <Badge
                      tone={getRiskTone(patientDetail.risk)}
                    >
                      Risque médical : {patientDetail.risk}
                    </Badge>

                  </div>

                </div>

                {/* =================================
                    GENERAL INFORMATION
                ================================= */}

                <MedicalSection
                  title="Profil du patient"
                  icon={<UserRound size={18} />}
                >

                  <div className="medical-vitals">

                    <VitalCard
                      title="Pathologie"
                      value={patientDetail.condition}
                      icon={<Stethoscope size={17} />}
                    />

                    <VitalCard
                      title="Service"
                      value={patientDetail.room || 'Non renseigné'}
                      icon={<ClipboardList size={17} />}
                    />

                    <VitalCard
                      title="Âge"
                      value={`${patientDetail.age} ans`}
                      icon={<UserRound size={17} />}
                    />

                    <VitalCard
                      title="Dernière mesure"
                      value={lastActivity(patientDetail)}
                      icon={<Clock size={17} />}
                    />

                  </div>

                </MedicalSection>

                {/* =================================
                    VITAL SIGNS
                ================================= */}

                <MedicalSection
                  title="Dernières constantes vitales"
                  icon={<Activity size={18} />}
                >

                  {hasMeasure(patientDetail) ? (

                    <div className="medical-vitals">

                      <VitalCard
                        title="Fréquence cardiaque"
                        value={`${patientDetail.heartRate} bpm`}
                        icon={<HeartPulse size={17} />}
                      />

                      <VitalCard
                        title="Saturation SpO₂"
                        value={`${patientDetail.oxygen}%`}
                        icon={<Droplets size={17} />}
                      />

                      <VitalCard
                        title="Température"
                        value={`${patientDetail.temperature} °C`}
                        icon={<Thermometer size={17} />}
                      />

                      <VitalCard
                        title="État actuel"
                        value={etatConstantes(patientDetail)}
                        icon={<Activity size={17} />}
                      />

                    </div>

                  ) : (

                    <EmptyState>
                      Aucune mesure reçue des capteurs pour ce patient.
                    </EmptyState>

                  )}

                </MedicalSection>

                {/* =================================
                    CURRENT TREATMENTS
                ================================= */}

                <MedicalSection
                  title="Traitements en cours"
                  icon={<Pill size={18} />}
                  count={treatments.length}
                >

                  {treatments.length > 0 ? (

                    <div className="record-list">

                      {treatments.map((item, index) => {

                        const treatment = getRecord(item)

                        return (

                          <article
                            className="record-card"
                            key={index}
                          >

                            <div className="record-main">

                              <div className="record-icon treatment-icon">
                                <Pill size={19} />
                              </div>

                              <div className="record-content">

                                <h4>
                                  {getValue(
                                    treatment,
                                    ['nom', 'name', 'medicament']
                                  )}
                                </h4>

                                <p className="record-subtitle">
                                  Dosage : {getValue(
                                    treatment,
                                    ['dosage', 'dose', 'posologie']
                                  )}
                                </p>

                              </div>

                            </div>

                            <div className="record-meta">

                              <div className="meta-item">
                                <Clock size={15} />

                                Durée : {getValue(
                                  treatment,
                                  ['duree', 'duration']
                                )}
                              </div>

                            </div>

                          </article>

                        )
                      })}

                    </div>

                  ) : (

                    <EmptyState>
                      Aucun traitement en cours renseigné.
                    </EmptyState>

                  )}

                </MedicalSection>

                {/* =================================
                    RECENT ALERTS
                ================================= */}

                <MedicalSection
                  title="Alertes médicales récentes"
                  icon={<Bell size={18} />}
                  count={alerts.length}
                >

                  {alerts.length > 0 ? (

                    <div className="record-list">

                      {alerts.map((item, index) => {

                        const alert = getRecord(item)

                        const severity = getValue(
                          alert,
                          ['severity', 'niveau', 'gravite'],
                          'Non précisée'
                        )

                        return (

                          <article
                            className="record-card"
                            key={alert.id ?? index}
                          >

                            <div className="record-main">

                              <div className="record-icon alert-icon">
                                <AlertTriangle size={19} />
                              </div>

                              <div className="record-content">

                                <h4>
                                  {getValue(
                                    alert,
                                    ['type', 'titre'],
                                    'Alerte médicale'
                                  )}
                                </h4>

                                <p className="record-subtitle">
                                  {getValue(
                                    alert,
                                    ['detail', 'message', 'description']
                                  )}
                                </p>

                              </div>

                              <Badge
                                tone={getSeverityTone(severity)}
                              >
                                {severity}
                              </Badge>

                            </div>

                            <div className="record-meta">

                              <div className="meta-item">
                                <Clock size={15} />

                                {formatDate(
                                  alert.timestamp ??
                                  alert.horodatage ??
                                  alert.created_at ??
                                  alert.time
                                )}
                              </div>

                            </div>

                          </article>

                        )
                      })}

                    </div>

                  ) : (

                    <EmptyState>
                      Aucune alerte récente pour ce patient.
                    </EmptyState>

                  )}

                </MedicalSection>

                {/* =================================
                    PRESCRIPTIONS
                ================================= */}

                <MedicalSection
                  title="Historique des ordonnances"
                  icon={<FileText size={18} />}
                  count={prescriptions.length}
                >

                  {prescriptions.length > 0 ? (

                    <div className="record-list">

                      {prescriptions.map((item, index) => {

                        const prescription = getRecord(item)

                        const medications = Array.isArray(
                          prescription.medicaments
                        )
                          ? prescription.medicaments
                          : []

                        return (

                          <article
                            className="record-card"
                            key={prescription.id ?? index}
                          >

                            <div className="record-main">

                              <div className="record-icon prescription-icon">
                                <FileText size={19} />
                              </div>

                              <div className="record-content">

                                <h4>
                                  Ordonnance n°{index + 1}
                                </h4>

                                <p className="record-subtitle">
                                  Date : {formatDate(prescription.date)}
                                </p>

                              </div>

                            </div>

                            <div className="record-meta">

                              <div className="meta-item">
                                <UserRound size={15} />

                                Médecin : {doctorName(
                                  getValue(
                                    prescription,
                                    [
                                      'medecin_id',
                                      'medecinId',
                                    ],
                                    ''
                                  )
                                )}
                              </div>

                            </div>

                            <div className="medications-block">

                              <h5>
                                <Pill size={15} />
                                Médicaments prescrits
                              </h5>

                              {medications.length > 0 ? (

                                <div className="medication-list">

                                  {medications.map(
                                    (medication: unknown, medicationIndex: number) => {

                                      const details =
                                        getMedicationDetails(medication)

                                      return (

                                        <div
                                          className="medication-item"
                                          key={medicationIndex}
                                        >

                                          <div className="medication-dot" />

                                          <div className="medication-content">

                                            <strong>
                                              {getMedicationName(medication)}
                                            </strong>

                                            {details.dosage && (
                                              <span>
                                                Dosage : {details.dosage}
                                              </span>
                                            )}

                                            {details.frequency && (
                                              <span>
                                                Posologie : {details.frequency}
                                              </span>
                                            )}

                                            {details.duration && (
                                              <span>
                                                Durée : {details.duration}
                                              </span>
                                            )}

                                          </div>

                                        </div>

                                      )
                                    }
                                  )}

                                </div>

                              ) : (

                                <EmptyState>
                                  Aucun médicament détaillé dans cette ordonnance.
                                </EmptyState>

                              )}

                            </div>

                          </article>

                        )
                      })}

                    </div>

                  ) : (

                    <EmptyState>
                      Aucun historique d'ordonnance disponible.
                    </EmptyState>

                  )}

                </MedicalSection>

                {/* =================================
                    INTERVENTIONS
                ================================= */}

                <MedicalSection
                  title="Fiches d'intervention"
                  icon={<Ambulance size={18} />}
                  count={interventions.length}
                >

                  {interventions.length > 0 ? (

                    <div className="record-list">

                      {interventions.map((item, index) => {

                        const intervention = getRecord(item)

                        const status = getValue(
                          intervention,
                          ['status', 'statut', 'etat'],
                          'Non précisé'
                        )

                        return (

                          <article
                            className="record-card"
                            key={intervention.id ?? index}
                          >

                            <div className="record-top">

                              <div className="record-main">

                                <div className="record-icon intervention-icon">
                                  <Ambulance size={19} />
                                </div>

                                <div className="record-content">

                                  <h4>
                                    Intervention n°{index + 1}
                                  </h4>

                                  <p className="record-subtitle">
                                    {getValue(
                                      intervention,
                                      ['trigger', 'motif', 'alerteDeclenchante']
                                    )}
                                  </p>

                                </div>

                              </div>

                              <Badge tone={getStatusTone(status)}>
                                {status}
                              </Badge>

                            </div>

                            <div className="record-meta">

                              <div className="meta-item">
                                <CalendarDays size={15} />

                                {formatDate(
                                  intervention.createdAt ??
                                  intervention.created_at ??
                                  intervention.creeeLe
                                )}
                              </div>

                              {intervention.coverage && (
                                <div className="meta-item">
                                  Assurance : {String(intervention.coverage)}
                                </div>
                              )}

                              {intervention.details && (
                                <div className="meta-item">
                                  {String(intervention.details)}
                                </div>
                              )}

                            </div>

                          </article>

                        )
                      })}

                    </div>

                  ) : (

                    <EmptyState>
                      Aucune fiche d'intervention disponible.
                    </EmptyState>

                  )}

                </MedicalSection>

                {/* =================================
                    ADDITIONAL PROFILE INFORMATION
                ================================= */}

                {detail.profil && (

                  <MedicalSection
                    title="Informations complémentaires"
                    icon={<ClipboardList size={18} />}
                  >

                    <div className="record-card">

                      {Object.entries(detail.profil)
                        .filter(([key]) => key !== 'id')
                        .map(([key, value]) => (

                          <div
                            className="record-meta"
                            key={key}
                          >

                            <strong>
                              {PROFILE_LABELS[key] ??
                                key.replace(/_/g, ' ')}
                            </strong>

                            <span>
                              {typeof value === 'object'
                                ? 'Information détaillée'
                                : String(value ?? 'Non renseigné')}
                            </span>

                          </div>

                        ))}

                    </div>

                  </MedicalSection>

                )}

              </>

            )}

          </section>

        )}

      </div>
    </>
  )
}
