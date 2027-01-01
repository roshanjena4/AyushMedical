import { ArrowLeft, Pencil, Phone, Plus, Trash2 } from 'lucide-react'
import { Link, useNavigate, useParams } from 'react-router'
import { DataTable, type Column } from '@/components/data-table'
import { useForm } from '@/components/forms'
import { Monogram } from '@/components/tone'
import { Button, buttonClass, ErrorBox, IconButton, PageHead } from '@/components/ui'
import { useBackend, useList } from '@/lib/data'
import { friendlyError } from '@/lib/errors'
import { date, longDate, timing } from '@/lib/format'
import type { Patient, Visit } from '@/lib/types'
import { useDelete } from './lists'

const years = (n: number | null) => (n === null ? null : `${n} ${n === 1 ? 'year' : 'years'}`)
/** The list stays short: who, what for, and when. Everything else is one tap away. */
const columns: Column<Patient>[] = [
  { key: 'name', label: 'Patient', value: (r) => r.name, phone: 'title', cell: (r) => <Link to={`/patients/${r.id}`} className="inline-flex items-center gap-2.5 font-semibold no-underline md:hover:underline"><span className="max-md:hidden"><Monogram name={r.name} /></span><span>{r.name}</span></Link> },
  { key: 'conditions', label: 'Disease', value: (r) => r.conditions, phone: 'plain', cell: (r) => r.conditions && <span className="line-clamp-2">{r.conditions}</span> },
  { key: 'last', label: 'Last visit', value: (r) => r.last_visit, phone: 'figure', cell: (r) => <span className="font-body text-sm font-normal text-muted md:text-base md:text-ink">{date(r.last_visit)}</span> },
  { key: 'mobile', label: 'Mobile', value: (r) => r.mobile, searchOnly: true },
  { key: 'medicines', label: 'Medicines', value: (r) => r.last_medicines.map((m) => m.name).join(', '), searchOnly: true },
]

export function PatientsPage() {
  const openForm = useForm(), navigate = useNavigate()
  const q = useList<Patient>('v_patients', { order: [['last_visit', 'desc'], ['name', 'asc'], ['id', 'asc']] })
  return (
    <>
      <PageHead title="Patients" tone="patient" note="Patient details, medicines and visits"><Button variant="primary" onClick={() => openForm({ kind: 'patient' })}><Plus size={18} aria-hidden />Add patient</Button></PageHead>
      <DataTable caption="Patients" columns={columns} rows={q.data} rowKey={(r) => r.id} markOf={(r) => r.name} onOpen={(r) => void navigate(`/patients/${r.id}`)} loading={q.isPending} stale={q.isPlaceholderData} error={q.error} onRetry={() => void q.refetch()} empty="No patients yet. Start the register with Add patient." />
    </>
  )
}

export function PatientPage() {
  const { id = '' } = useParams()
  const backend = useBackend(), openForm = useForm(), navigate = useNavigate(), { busy, del } = useDelete()
  const q = useList<Patient>('v_patients', { filters: [{ col: 'id', op: 'eq', value: id }] })
  const visits = useList<Visit>('patient_visits', { filters: [{ col: 'patient_id', op: 'eq', value: id }], order: [['visit_date', 'desc'], ['created_at', 'desc']] })
  const p = q.data?.[0]
  const back = <Link to="/patients" className="mb-2 inline-flex min-h-11 items-center gap-2 text-accent-deep"><ArrowLeft size={18} aria-hidden />All patients</Link>

  if (q.error) return <>{back}<ErrorBox onRetry={() => void q.refetch()}>{friendlyError(q.error)}</ErrorBox></>
  if (q.isPending) return <>{back}<div className="skeleton h-48" role="status" aria-label="Loading" /></>
  if (!p) return <>{back}<p>This patient was not found. The record may have been deleted.</p></>
  const removePatient = async () => {
    if (await del(p.name, 'All visits and medicines of this patient are deleted too. This cannot be undone.', () => backend.remove('patients', id))) void navigate('/patients')
  }

  return (
    <>
      {back}
      <section className="cover mb-6 overflow-hidden rounded-card p-5 sm:p-6">
        <div className="flex items-center gap-4"><Monogram name={p.name} large /><h1 className="min-w-0">{p.name}</h1></div>
        <dl className="mt-4 mb-0 flex flex-wrap gap-x-8 gap-y-2">
          {([['Age', years(p.age)], ['Contact number', p.mobile], ['Disease', p.conditions]] as const).map(([k, v]) => v && <div key={k} className="min-w-0"><dt className="text-sm text-forest-muted">{k}</dt><dd className="m-0 break-words whitespace-pre-line">{v}</dd></div>)}
        </dl>
        <div className="no-print mt-5 flex flex-wrap gap-2">
          <Button variant="primary" onClick={() => openForm({ kind: 'visit', patientId: id })}><Plus size={18} aria-hidden />Add visit</Button>
          {p.mobile && <a href={`tel:${p.mobile.replace(/[^\d+]/g, '')}`} className={buttonClass()}><Phone size={18} aria-hidden />Call</a>}
          <Button onClick={() => openForm({ kind: 'patient', record: p })}><Pencil size={18} aria-hidden />Edit details</Button>
          <Button disabled={busy} onClick={() => void removePatient()}><Trash2 size={18} aria-hidden />Delete</Button>
        </div>
      </section>

      <h2 className="mb-3">Visits and medicines</h2>
      {visits.error ? <ErrorBox onRetry={() => void visits.refetch()}>{friendlyError(visits.error)}</ErrorBox>
        : !visits.data ? <div className="skeleton h-40" role="status" aria-label="Loading" />
        : !visits.data.length ? <div className="rounded-card border-2 border-dashed border-rule px-6 py-12 text-center text-ink-2">No visits yet. Record one with Add visit.</div> : (
          <ol className="m-0 list-none space-y-4 p-0">
            {visits.data.map((v) => (
              <li key={v.id} className="card p-5">
                <div className="flex items-start justify-between gap-3">
                  <div><h3>{date(v.visit_date)}</h3><p className="text-sm text-muted">{longDate(v.visit_date)}</p></div>
                  <div className="no-print -mt-2 -mr-2 flex">
                    <IconButton label={`Edit visit of ${date(v.visit_date)}`} onClick={() => openForm({ kind: 'visit', patientId: id, record: v })}><Pencil size={18} /></IconButton>
                    <IconButton label={`Delete visit of ${date(v.visit_date)}`} disabled={busy} className="hover:text-error" onClick={() => void del('this visit', `The visit of ${date(v.visit_date)} and its medicines will be removed.`, () => backend.remove('patient_visits', v.id))}><Trash2 size={18} /></IconButton>
                  </div>
                </div>
                {v.medicines.length ? (
                  <ul className="mt-3 mb-0 list-none divide-y divide-rule p-0">
                    {v.medicines.map((m, i) => <li key={i} className="grid gap-x-6 py-2.5 sm:grid-cols-3"><span className="min-w-0 font-semibold break-words">{m.name}</span><span className="min-w-0 break-words">{m.dosage}</span><span className="text-ink-2">{timing(m)}</span></li>)}
                  </ul>
                ) : <p className="mt-3 text-muted">No medicines recorded.</p>}
                {v.note && <p className="mt-3 rounded-input bg-paper-2 px-4 py-3 whitespace-pre-line">{v.note}</p>}
              </li>
            ))}
          </ol>
        )}
    </>
  )
}
