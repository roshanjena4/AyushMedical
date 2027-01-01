import { ArrowLeft, HandCoins, Pencil, Phone, Plus, Trash2 } from 'lucide-react'
import { Link, useNavigate, useParams } from 'react-router'
import { DataTable, type Column } from '@/components/data-table'
import { useForm } from '@/components/forms'
import { Meter, Monogram } from '@/components/tone'
import { Button, buttonClass, DUE, ErrorBox, Figures, PageHead, StatusTag } from '@/components/ui'
import { useBackend, useList } from '@/lib/data'
import { friendlyError } from '@/lib/errors'
import { date, modeName, money, monthsText, udharTerms } from '@/lib/format'
import type { Repayment, Udhar } from '@/lib/types'
import { edit, remove, useDelete } from './lists'

/** In words for money that comes back, where "paid" could mean either side. */
const LABEL = { paid: 'All received', partially_paid: 'Part received', pending: 'Not received' } as const
const Status = ({ u }: { u: Udhar }) => <StatusTag status={u.payment_status} overdue={u.is_overdue} label={LABEL[u.payment_status]} />

const columns: Column<Udhar>[] = [
  { key: 'name', label: 'Person', value: (r) => r.person_name, phone: 'title', cell: (r) => <Link to={`/udhar/${r.id}`} className="inline-flex items-center gap-2.5 font-semibold no-underline md:hover:underline"><span className="max-md:hidden"><Monogram name={r.person_name} /></span><span>{r.person_name}</span></Link> },
  { key: 'given', label: 'Given on', value: (r) => r.given_date, cell: (r) => date(r.given_date), phone: 'hide' },
  { key: 'amount', label: 'Given', value: (r) => r.amount, kind: 'money', phone: 'hide' },
  { key: 'total', label: 'To get back', value: (r) => r.total_amount, kind: 'money', phone: 'hide' },
  { key: 'received', label: 'Received', value: (r) => r.received, kind: 'money', phone: 'hide' },
  { key: 'remaining', label: 'Still to get', value: (r) => r.remaining, kind: 'money', phone: 'figure', cell: (r) => <span className="font-semibold">{money(r.remaining)}</span> },
  { key: 'due', label: 'Due', value: (r) => r.due_date, cell: (r) => date(r.due_date) },
  { key: 'status', label: 'Status', value: (r) => LABEL[r.payment_status] + (r.is_overdue ? ', overdue' : ''), cell: (r) => <Status u={r} />, phone: 'plain' },
  { key: 'mobile', label: 'Mobile', value: (r) => r.mobile, searchOnly: true },
  { key: 'note', label: 'Note', value: (r) => r.note, searchOnly: true },
]
const total = (rows: Udhar[] | undefined, k: 'amount' | 'total_amount' | 'received' | 'remaining') => (rows ?? []).reduce((t, r) => t + Math.round(r[k] * 100), 0) / 100

export function UdharPage() {
  const openForm = useForm(), navigate = useNavigate()
  const q = useList<Udhar>('v_udhar', { order: [['given_date', 'desc'], ['created_at', 'desc'], ['id', 'asc']] })
  // Money still out comes first, the earliest due date on top.
  const rows = q.data && [...q.data].sort((a, b) => Number(a.remaining === 0) - Number(b.remaining === 0) || (a.remaining ? (a.due_date ?? '9999').localeCompare(b.due_date ?? '9999') : 0))
  return (
    <>
      <PageHead title="Udhar" tone="udhar" note="Money you gave to people. Kept apart from the shop’s totals."><Button variant="primary" onClick={() => openForm({ kind: 'udhar' })}><Plus size={18} aria-hidden />Give udhar</Button></PageHead>
      {!!q.data?.length && <div className="mb-5"><Figures items={[['Still to get', money(total(q.data, 'remaining'))], ['Given', money(total(q.data, 'amount'))], ['Extra agreed', money(Math.round((total(q.data, 'total_amount') - total(q.data, 'amount')) * 100) / 100)], ['Received', money(total(q.data, 'received'))]]} /></div>}
      <DataTable caption="Udhar" columns={columns} rows={rows} rowKey={(r) => r.id} markOf={(r) => r.person_name} onOpen={(r) => void navigate(`/udhar/${r.id}`)} loading={q.isPending} stale={q.isPlaceholderData} error={q.error} onRetry={() => void q.refetch()} empty="No udhar yet. Write down money you lend with Give udhar." />
    </>
  )
}

const repaymentColumns: Column<Repayment>[] = [
  { key: 'date', label: 'Date', value: (r) => r.paid_date, cell: (r) => date(r.paid_date), phone: 'title' },
  { key: 'amount', label: 'Received', value: (r) => r.amount, kind: 'money', phone: 'figure', total: true },
  { key: 'mode', label: 'Mode', value: (r) => modeName(r.payment_mode) },
  { key: 'note', label: 'Note', value: (r) => r.note },
]

export function UdharDetailPage() {
  const { id = '' } = useParams()
  const backend = useBackend(), openForm = useForm(), navigate = useNavigate(), { busy, del } = useDelete()
  const q = useList<Udhar>('v_udhar', { filters: [{ col: 'id', op: 'eq', value: id }] })
  const back = useList<Repayment>('udhar_repayments', { filters: [{ col: 'udhar_id', op: 'eq', value: id }], order: [['paid_date', 'desc'], ['created_at', 'desc']] })
  const u = q.data?.[0]
  const all = <Link to="/udhar" className="mb-2 inline-flex min-h-11 items-center gap-2 text-accent-deep"><ArrowLeft size={18} aria-hidden />All udhar</Link>

  if (q.error) return <>{all}<ErrorBox onRetry={() => void q.refetch()}>{friendlyError(q.error)}</ErrorBox></>
  if (q.isPending) return <>{all}<div className="skeleton h-48" role="status" aria-label="Loading" /></>
  if (!u) return <>{all}<p>This udhar was not found. It may have been deleted.</p></>
  const removeUdhar = async () => {
    if (await del(`udhar of ${u.person_name}`, `${money(u.amount)} given on ${date(u.given_date)}, and all money received for it, will be removed. This cannot be undone.`, () => backend.remove('udhar', id))) void navigate('/udhar')
  }
  const lines: [string, string][] = [[`Given on ${date(u.given_date)}, ${modeName(u.payment_mode)}`, money(u.amount)], [udharTerms(u), u.extra_amount ? `+ ${money(u.extra_amount)}` : 'No extra']]

  return (
    <>
      {all}
      <section className="cover mb-5 overflow-hidden rounded-card p-5 sm:p-6">
        <div className="flex items-center gap-4"><Monogram name={u.person_name} large /><div className="min-w-0"><h1>{u.person_name}</h1>{u.mobile && <p className="text-forest-muted">{u.mobile}</p>}</div></div>
        <div className="mt-5 text-forest-muted">Still to get</div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2"><span className="font-display text-3xl leading-tight font-bold">{money(u.remaining)}</span><Status u={u} /></div>
        {u.received > 0 && <Meter className="mt-3 max-w-sm" parts={[[u.received / u.total_amount, DUE.paid.bar]]} />}
        <div className="no-print mt-5 flex flex-wrap gap-2">
          {u.remaining > 0 && <Button variant="primary" onClick={() => openForm({ kind: 'repayment', udhar: u })}><HandCoins size={18} aria-hidden />Money received</Button>}
          {u.mobile && <a href={`tel:${u.mobile.replace(/[^\d+]/g, '')}`} className={buttonClass()}><Phone size={18} aria-hidden />Call</a>}
          <Button onClick={() => openForm({ kind: 'udhar', record: u })}><Pencil size={18} aria-hidden />Edit</Button>
          <Button disabled={busy} onClick={() => void removeUdhar()}><Trash2 size={18} aria-hidden />Delete</Button>
        </div>
      </section>

      <section className="card mb-6 p-5" aria-labelledby="sum"><h2 id="sum" className="mb-2">Calculation</h2>
        <dl className="m-0 tabular-nums">
          {lines.map(([k, v]) => <div key={k} className="flex justify-between gap-4 py-1.5"><dt className="min-w-0 text-ink-2">{k}</dt><dd className="m-0 shrink-0">{v}</dd></div>)}
          <div className="flex justify-between gap-4 border-t border-rule py-2 font-bold"><dt>Total to get back</dt><dd className="m-0">{money(u.total_amount)}</dd></div>
          <div className="flex justify-between gap-4 py-1.5"><dt className="text-ink-2">Received so far</dt><dd className="m-0">{u.received ? `− ${money(u.received)}` : money(0)}</dd></div>
          <div className="flex justify-between gap-4 border-t border-rule pt-2 font-bold"><dt>Still to get</dt><dd className="m-0">{money(u.remaining)}</dd></div>
        </dl>
        <p className="mt-3 text-sm text-muted">{u.due_date ? `Due back on ${date(u.due_date)}, after ${monthsText(u.months!)}.` : 'No due date.'}{u.return_type === 'interest' && ' Interest is for the agreed months only. It does not grow after the due date.'}</p>
        {u.note && <p className="mt-3 rounded-input bg-paper-2 px-4 py-3 whitespace-pre-line">{u.note}</p>}
      </section>

      <h2 className="mb-3">Money received</h2>
      <DataTable caption="Money received" search={false} columns={repaymentColumns} rows={back.data} rowKey={(r) => r.id} loading={back.isPending} stale={back.isPlaceholderData} error={back.error} onRetry={() => void back.refetch()} empty="Nothing received yet."
        onOpen={(r) => openForm({ kind: 'repayment', udhar: u, record: r })}
        actions={(r) => [edit(`${money(r.amount)} received`, () => openForm({ kind: 'repayment', udhar: u, record: r })), remove(`${money(r.amount)} received`, busy, () => void del('this entry', `${money(r.amount)} received on ${date(r.paid_date)} will be removed, and the amount still to get will go up again.`, () => backend.remove('udhar_repayments', r.id)))]} />
    </>
  )
}
