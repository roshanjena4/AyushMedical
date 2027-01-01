import { ArrowLeft, Pencil, Plus } from 'lucide-react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router'
import { DataTable, type Column } from '@/components/data-table'
import { RangePicker, useRange } from '@/components/date-range'
import { useForm } from '@/components/forms'
import { Monogram } from '@/components/tone'
import { Button, cx, DUE, ErrorBox, Figures, PageHead, StatusTag } from '@/components/ui'
import { inRange, useBackend, useList } from '@/lib/data'
import { friendlyError } from '@/lib/errors'
import { date, modeName, money, STATUS } from '@/lib/format'
import type { Agency, AgencyBalance, LedgerEntry } from '@/lib/types'
import { PaymentTable, PurchaseTable, useDelete, useOpenRecord } from './lists'

/** What the status tag says for an agency. */
export const agencyStatus = (a: AgencyBalance) => (a.outstanding < 0 ? 'Advance paid' : a.outstanding === 0 ? 'No outstanding' : STATUS[a.payment_status])
const nameCell = (to: (r: AgencyBalance) => string) => (r: AgencyBalance) => <Link to={to(r)} className="inline-flex min-h-9 items-center gap-2.5 font-semibold no-underline hover:underline"><Monogram name={r.name} /><span>{r.name}{!r.is_active && ' (hidden)'}</span></Link>
export const balanceColumns = (to: (r: AgencyBalance) => string): Column<AgencyBalance>[] => [
  { key: 'name', label: 'Agency', value: (r) => r.name, cell: nameCell(to), phone: 'title' },
  { key: 'mobile', label: 'Mobile', value: (r) => r.mobile },
  { key: 'opening', label: 'Opening', value: (r) => r.opening_balance, kind: 'money', phone: 'hide', total: true },
  { key: 'purchases', label: 'Purchases', value: (r) => r.total_purchases, kind: 'money', total: true },
  { key: 'payments', label: 'Payments', value: (r) => r.total_payments, kind: 'money', total: true },
  { key: 'outstanding', label: 'Outstanding', value: (r) => r.outstanding, cell: (r) => <span className={cx('font-semibold', DUE[r.payment_status].text)}>{money(r.outstanding)}</span>, kind: 'money', phone: 'figure', total: true },
  { key: 'status', label: 'Status', value: agencyStatus, cell: (r) => <StatusTag status={r.payment_status} label={agencyStatus(r)} /> },
]

export function AgenciesPage() {
  const openForm = useForm(), navigate = useNavigate()
  const q = useList<AgencyBalance>('v_agency_balances', { order: [['name', 'asc']] })
  return (
    <>
      <PageHead title="Agencies" tone="agency" note="Distributors the shop buys from"><Button variant="primary" onClick={() => openForm({ kind: 'agency' })}><Plus size={18} aria-hidden />Add agency</Button></PageHead>
      <DataTable caption="Agencies" columns={balanceColumns((r) => `/agencies/${r.agency_id}`)} rows={q.data} rowKey={(r) => r.agency_id} onOpen={(r) => void navigate(`/agencies/${r.agency_id}`)} loading={q.isPending} stale={q.isPlaceholderData} error={q.error} onRetry={() => void q.refetch()} empty="No agencies yet. Add the distributors you buy from with Add agency." />
    </>
  )
}

export function AgencyPage() {
  const { id = '' } = useParams()
  const backend = useBackend(), openForm = useForm(), navigate = useNavigate(), { busy, del } = useDelete()
  const [params, setParams] = useSearchParams()
  const agency = useList<Agency>('agencies', { filters: [{ col: 'id', op: 'eq', value: id }] })
  const balance = useList<AgencyBalance>('v_agency_balances', { filters: [{ col: 'agency_id', op: 'eq', value: id }] })
  const a = agency.data?.[0], b = balance.data?.[0]
  const tab = params.get('tab') ?? 'purchases'
  const back = <Link to="/agencies" className="no-print mb-2 inline-flex min-h-11 items-center gap-2 text-accent-deep"><ArrowLeft size={18} aria-hidden />All agencies</Link>

  if (agency.error) return <>{back}<ErrorBox onRetry={() => void agency.refetch()}>{friendlyError(agency.error)}</ErrorBox></>
  if (agency.isPending) return <>{back}<div className="skeleton h-48" role="status" aria-label="Loading" /></>
  if (!a) return <>{back}<p>This agency was not found. It may have been deleted.</p></>
  const unused = b && b.total_purchases === 0 && b.total_payments === 0
  const filter = [{ col: 'agency_id', op: 'eq' as const, value: id }]

  return (
    <>
      {back}
      <section className="cover mb-5 overflow-hidden rounded-card p-5 sm:p-6">
        <div className="flex items-center gap-4"><Monogram name={a.name} large /><h1 className="min-w-0">{a.name}</h1></div>
        <dl className="mt-4 mb-0 flex flex-wrap gap-x-8 gap-y-2">
          {([['Contact', a.contact_person], ['Mobile', a.mobile && <a href={`tel:${a.mobile.replace(/[^\d+]/g, '')}`}>{a.mobile}</a>], ['Address', a.address], ['Payment terms', a.payment_terms_days != null && `${a.payment_terms_days} days`]] as const).map(([k, v]) => v && <div key={k}><dt className="text-sm text-forest-muted">{k}</dt><dd className="m-0">{v}</dd></div>)}
        </dl>
        <div className="no-print mt-5 flex flex-wrap gap-2">
          <Button variant="primary" onClick={() => openForm({ kind: 'payment', agencyId: id })}><Plus size={18} aria-hidden />Add payment</Button>
          <Button onClick={() => openForm({ kind: 'purchase', agencyId: id })}><Plus size={18} aria-hidden />Add purchase</Button>
          <Button onClick={() => openForm({ kind: 'agency', record: a })}><Pencil size={18} aria-hidden />Edit</Button>
          {unused && <Button disabled={busy} onClick={() => void del(a.name, 'This agency has no bills or payments, so it can be deleted safely.', () => backend.remove('agencies', id)).then((ok) => { if (ok) void navigate('/agencies') })}>Delete</Button>}
        </div>
      </section>
      <Figures loading={!b} items={[...(b?.opening_balance ? [['Opening balance', money(b.opening_balance), 'agency'] as [string, string, 'agency']] : []), ['Purchases', money(b?.total_purchases ?? 0), 'purchase'], ['Payments', money(b?.total_payments ?? 0), 'payment'], ['Outstanding', b && <span className={DUE[b.payment_status].text}>{money(b.outstanding)}<span className="mt-1 block font-body font-normal"><StatusTag status={b.payment_status} label={agencyStatus(b)} /></span></span>, 'agency']]} />
      <div className="chips no-print my-4" role="group" aria-label="Show">
        {[['purchases', 'Purchases'], ['payments', 'Payments'], ['ledger', 'Ledger']].map(([k, label]) => <button key={k} type="button" aria-pressed={tab === k} onClick={() => setParams({ tab: k }, { replace: true })} className="chip">{label}</button>)}
      </div>
      {tab === 'ledger' ? <Ledger agencyId={id} /> : tab === 'payments' ? <PaymentTable filters={filter} empty="No payments to this agency yet." /> : <PurchaseTable filters={filter} empty="No bills from this agency yet." />}
    </>
  )
}

const TYPE = { opening: 'Opening balance', bill: 'Bill', payment: 'Payment' }
const ledgerColumns: Column<LedgerEntry>[] = [
  { key: 'date', label: 'Date', value: (r) => r.entry_date, cell: (r) => date(r.entry_date), phone: 'hide' },
  { key: 'type', label: 'Entry', value: (r) => TYPE[r.entry_type] + (r.entry_type === 'bill' ? (r.reference ? ` ${r.reference}` : ', no number') : r.payment_mode ? `, ${modeName(r.payment_mode)}` : ''), phone: 'title' },
  { key: 'ref', label: 'Reference', value: (r) => (r.entry_type === 'payment' ? r.reference : null) },
  { key: 'bill', label: 'Billed', value: (r) => r.increase, cell: (r) => (r.increase ? money(r.increase) : ''), kind: 'money', total: true },
  { key: 'paid', label: 'Paid', value: (r) => r.decrease, cell: (r) => (r.decrease ? money(r.decrease) : ''), kind: 'money', total: true },
  { key: 'balance', label: 'Balance', value: (r) => r.running_balance, kind: 'money', phone: 'figure' },
]
function Ledger({ agencyId }: { agencyId: string }) {
  const state = useRange('all'), open = useOpenRecord()
  const own = { col: 'agency_id', op: 'eq' as const, value: agencyId }
  const q = useList<LedgerEntry>('v_agency_ledger', { filters: [own, ...inRange('entry_date', state.range)], order: [['entry_no', 'asc']] })
  const first = q.data?.[0], last = q.data?.at(-1)
  return (
    <>
      <RangePicker state={state} />
      {first && last && <p className="mb-4 max-w-none">{first.entry_no > 1 && <>Balance before this period <b>{money((Math.round(first.running_balance * 100) - Math.round(first.increase * 100) + Math.round(first.decrease * 100)) / 100)}</b>. </>}Closing balance <b>{money(last.running_balance)}</b>{last.running_balance < 0 && ' (advance with the agency)'}.</p>}
      <DataTable caption="Ledger" dateOf={(r) => r.entry_date} onOpen={(r) => void { opening: open.openAgency, bill: open.openBill, payment: open.openPayment }[r.entry_type](r.entry_id)} search={false} columns={ledgerColumns} rows={q.data} rowKey={(r) => r.entry_id} loading={q.isPending} stale={q.isPlaceholderData} error={q.error} onRetry={() => void q.refetch()} empty="No bills or payments in this period." />
    </>
  )
}

/** Total owed, split into not paid at all and paid in part. */
export function DueSplit({ rows }: { rows: AgencyBalance[] }) {
  const sum = (s: AgencyBalance['payment_status']) => rows.reduce((t, r) => t + (r.outstanding > 0 && r.payment_status === s ? Math.round(r.outstanding * 100) : 0), 0) / 100
  const parts = [['pending', sum('pending')], ['partially_paid', sum('partially_paid')]] as const, total = parts[0][1] + parts[1][1]
  if (!total) return <StatusTag status="paid" label="No outstanding" />
  return (
    <>
      <span aria-hidden className="flex h-2.5 gap-0.5 overflow-hidden rounded-full">{parts.map(([s, v]) => v > 0 && <span key={s} className={DUE[s].bar} style={{ flexGrow: v, flexBasis: 0 }} />)}</span>
      <dl className="mt-3 mb-0 flex flex-wrap gap-x-8 gap-y-3">{parts.map(([s, v]) => v > 0 && <div key={s}><dt><StatusTag status={s} /></dt><dd className={cx('m-0 mt-1 font-display text-xl leading-tight font-bold', DUE[s].text)}>{money(v)}</dd></div>)}</dl>
    </>
  )
}
function OutstandingCard({ rows, name }: { rows: AgencyBalance[]; name?: string }) {
  const total = rows.reduce((t, r) => t + Math.round(r.outstanding * 100), 0) / 100
  const worst = total <= 0 ? 'paid' : rows.some((r) => r.payment_status === 'pending') ? 'pending' : 'partially_paid'
  return (
    <section className="card mb-5 grid gap-x-10 gap-y-4 p-5 sm:grid-cols-[auto_minmax(0,1fr)] sm:items-center" aria-label="Outstanding total">
      <div><div className="text-muted">{name ?? 'Total outstanding'}</div><div className={cx('font-display text-3xl leading-tight font-bold', DUE[worst].text)}>{money(total)}</div></div>
      <div>{name ? <StatusTag status={rows[0].payment_status} label={agencyStatus(rows[0])} /> : <DueSplit rows={rows} />}</div>
    </section>
  )
}

export function LedgerPage() {
  const openForm = useForm(), navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const id = params.get('agency') ?? ''
  const q = useList<AgencyBalance>('v_agency_balances', { order: [['outstanding', 'desc'], ['name', 'asc']] })
  const a = q.data?.find((x) => x.agency_id === id)
  return (
    <>
      <PageHead title="Outstanding" tone="agency" note="What the shop owes each agency">
        {a && <Button variant="primary" onClick={() => openForm({ kind: 'payment', agencyId: id })}><Plus size={18} aria-hidden />Add payment</Button>}
      </PageHead>
      <label className="no-print mb-4 block text-sm text-ink-2 sm:w-80">Agency
        <select name="agency" className="field mt-1 block text-base" value={id} onChange={(e) => setParams(e.target.value ? { agency: e.target.value } : {})}>
          <option value="">All agencies</option>
          {[...(q.data ?? [])].sort((x, y) => x.name.localeCompare(y.name)).map((x) => <option key={x.agency_id} value={x.agency_id}>{x.name}</option>)}
        </select>
      </label>
      {q.data && <OutstandingCard rows={a ? [a] : q.data} name={a?.name} />}
      {id ? <Ledger key={id} agencyId={id} /> : <DataTable caption="Agency outstanding" columns={balanceColumns((r) => `/ledger?agency=${r.agency_id}`)} rows={q.data} rowKey={(r) => r.agency_id} onOpen={(r) => void navigate(`/ledger?agency=${r.agency_id}`)} loading={q.isPending} stale={q.isPlaceholderData} error={q.error} onRetry={() => void q.refetch()} empty="No agencies yet. Add one from the Agencies page." />}
    </>
  )
}
