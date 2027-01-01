import { Pencil, Plus } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { useForm } from '@/components/forms'
import { CardHerbs } from '@/components/herbs'
import { QUICK_ADD } from '@/components/shell'
import { Meter, ToneIcon, type Tone } from '@/components/tone'
import { Button, cx, DUE, ErrorBox } from '@/components/ui'
import { useList, useSummary } from '@/lib/data'
import { friendlyError } from '@/lib/errors'
import { addDays, date, longDate, money, monthStart, shortDate, todayIST } from '@/lib/format'
import type { AgencyBalance, Expense, Purchase, Sale } from '@/lib/types'
import { DueSplit } from './agencies'
import { Analytics } from './analytics'

// Two amounts share the width, also on a small phone.
const FIGURE = 'font-display text-[clamp(1.4rem,7.4vw,2rem)] leading-none font-bold tabular-nums sm:text-[2.75rem] lg:text-[clamp(2rem,3.4vw,2.9rem)]'

export default function Dashboard() {
  const openForm = useForm()
  const today = todayIST(), yesterday = addDays(today, -1), first = monthStart(today)
  const day = useSummary({ from: today, to: today })
  const month = useSummary({ from: first, to: today })
  const recent = useList<Sale>('daily_sales', { filters: [{ col: 'sale_date', op: 'gte', value: yesterday }, { col: 'sale_date', op: 'lte', value: today }] })
  const balances = useList<AgencyBalance>('v_agency_balances', { order: [['outstanding', 'desc'], ['name', 'asc']] })
  const sales = useList<Sale>('daily_sales', { order: [['sale_date', 'desc']], limit: 5 })
  const expenses = useList<Expense>('v_expenses', { order: [['expense_date', 'desc'], ['created_at', 'desc']], limit: 5 })
  const purchases = useList<Purchase>('v_purchases', { order: [['bill_date', 'desc'], ['created_at', 'desc']], limit: 5 })

  const d = day.data, m = month.data, sale = recent.data?.find((s) => s.sale_date === today), last = recent.data?.find((s) => s.sale_date === yesterday)
  const latest = sales.data?.[0]?.sale_date
  const owing = balances.data?.filter((a) => a.outstanding > 0) ?? []
  const outstanding = (balances.data ?? []).reduce((s, a) => s + Math.round(a.outstanding * 100), 0) / 100
  const error = day.error ?? month.error ?? recent.error ?? balances.error

  const share = (v = 0) => (m?.total_sales ? v / m.total_sales : 0)
  return (
    <>
      {error && <div className="mb-5"><ErrorBox onRetry={() => { void day.refetch(); void month.refetch(); void recent.refetch(); void balances.refetch() }}>{friendlyError(error)}</ErrorBox></div>}
      <h1 className="sr-only">Dashboard</h1>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)]">
        <section className="cover cover-plain flex flex-col overflow-hidden rounded-card" aria-labelledby="overview">
          <div className="relative flex-1 p-5 sm:p-7">
            <CardHerbs />
            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
              <div><h2 id="overview" className="text-xl">Sales overview</h2><p className="text-forest-muted">{longDate(today)}</p></div>
              {recent.data && (sale ? <Button onClick={() => openForm({ kind: 'sale', record: sale })}><Pencil size={16} aria-hidden />Edit today’s sale</Button> : <Button variant="primary" onClick={() => openForm({ kind: 'sale' })}><Plus size={18} aria-hidden />Enter today’s sale</Button>)}
            </div>
            <dl className="mt-6 mb-0 grid grid-cols-2 grid-rows-[auto_auto_auto]">
              <div className="row-span-3 grid min-w-0 grid-rows-subgrid pr-4">
                <dt className="self-end text-forest-muted max-sm:text-sm">Total sales this month</dt>
                <dd className={cx('m-0 mt-1', FIGURE)}>{m ? money(m.total_sales) : <span className="skeleton block h-10 w-28" />}</dd>
                <dd className="m-0 mt-1.5 text-sm text-forest-muted">{latest && latest >= first ? (latest === first ? shortDate(first) : `${shortDate(first)} to ${shortDate(latest)}`) : sales.data && 'No sale entered yet'}</dd>
              </div>
              <div className="row-span-3 grid min-w-0 grid-rows-subgrid border-l border-stitch pl-4 sm:pl-6">
                <dt className="self-end text-forest-muted max-sm:text-sm">Yesterday’s sales</dt>
                <dd className={cx('m-0 mt-1', FIGURE)}>{recent.data ? money(last?.total_amount ?? 0) : <span className="skeleton block h-10 w-28" />}</dd>
                <dd className="m-0 mt-1.5 text-sm text-forest-muted">{recent.data && !last ? <button type="button" className="-my-2 min-h-11 text-left font-semibold text-accent-deep underline" onClick={() => openForm({ kind: 'sale', date: yesterday })}>Not entered. Add it</button> : shortDate(yesterday)}</dd>
              </div>
            </dl>
            <span aria-hidden data-solid className="mt-6 flex h-3 gap-0.5 overflow-hidden rounded-full bg-forest-2">
              {share(m?.cash_sales) > 0 && <span className="bg-cash" style={{ flexBasis: `${share(m?.cash_sales) * 100}%` }} />}{share(m?.upi_sales) > 0 && <span className="flex-1 bg-upi" />}
            </span>
            <dl className="mt-3 mb-0 flex flex-wrap gap-x-8 gap-y-2">
              {([['Cash this month', m?.cash_sales, 'bg-cash'], ['UPI this month', m?.upi_sales, 'bg-upi']] as const).map(([label, v, key]) => <div key={label}><dt className="flex items-center gap-2 text-sm text-forest-muted"><span className={`size-2.5 rounded-[3px] ${key}`} aria-hidden />{label}</dt><dd className="m-0 font-display text-xl font-bold">{money(v ?? 0)}</dd></div>)}
            </dl>
          </div>
          <div className="thread-x" />
          <div className="bg-forest-2 p-5 sm:px-7">
            <h3 className="mb-2">Today so far</h3>
            <dl className="m-0 grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-4">
              {([['Expenses', money(d?.total_expenses ?? 0)], ['Paid to agencies', money(d?.agency_payments ?? 0)], ['Purchases', money(d?.total_purchases ?? 0)], ['Net, not profit', sale ? money(d?.net_amount ?? 0) : 'After sale entry']] as const).map(([label, v]) => <div key={label}><dt className="text-sm text-forest-muted">{label}</dt><dd className={cx('m-0 leading-tight', v.startsWith('After') ? 'text-sm' : 'font-display text-xl font-bold')}>{v}</dd></div>)}
            </dl>
          </div>
        </section>

        <div className="flex flex-col gap-5">
          <section className="card flex-1 p-5" aria-labelledby="owed">
            <div className="flex items-center gap-3"><ToneIcon tone="agency" /><div><h2 id="owed" className="text-base">Agency outstanding</h2><div className="font-display text-3xl leading-tight font-bold">{balances.data ? money(outstanding) : <span className="skeleton block h-8 w-28" />}</div></div></div>
            {balances.data && <div className="mt-4"><DueSplit rows={balances.data} /></div>}
            {owing.length > 0 && (
              <ul className="mt-4 mb-0 list-none border-t border-rule p-0 pt-2">{owing.slice(0, 4).map((a) => <li key={a.agency_id}><Link to={`/ledger?agency=${a.agency_id}`} className="block rounded-input py-2 no-underline hover:underline"><span className="flex justify-between gap-3"><span className="min-w-0 break-words">{a.name}</span><span className="font-semibold tabular-nums">{money(a.outstanding)}</span></span><Meter className="mt-1" parts={[[a.outstanding / owing[0].outstanding, DUE[a.payment_status].bar]]} /></Link></li>)}</ul>
            )}
            {owing.length > 4 && <Link to="/ledger" className="inline-flex min-h-11 items-center text-accent-deep">See all {owing.length} agencies</Link>}
          </section>
        </div>
      </div>
      <div className="mt-5 hidden grid-cols-3 gap-3 md:grid">
        {QUICK_ADD.map(([kind, label, hint]) => <button key={kind} type="button" onClick={() => openForm({ kind })} className="card flex items-center gap-3 p-3 text-left transition-colors duration-[120ms] hover:border-accent hover:bg-paper-2 active:bg-paper-3"><ToneIcon tone={kind} /><span className="min-w-0"><span className="block font-semibold">{label}</span><span className="block text-sm text-muted">{hint}</span></span></button>)}
      </div>

      <Analytics />

      <div className="mt-8 grid items-start gap-5 md:grid-cols-3">
        <Recent tone="sale" title="Recent sales" to="/sales" rows={sales.data?.map((s) => [s.id, date(s.sale_date), money(s.total_amount), '', () => openForm({ kind: 'sale', record: s })])} empty="No sales yet." />
        <Recent tone="expense" title="Recent expenses" to="/expenses" rows={expenses.data?.map((e) => [e.id, e.category_name, money(e.amount), date(e.expense_date), () => openForm({ kind: 'expense', record: e })])} empty="No expenses yet." />
        <Recent tone="purchase" title="Recent purchases" to="/purchases" rows={purchases.data?.map((p) => [p.id, p.agency_name, money(p.total_amount), date(p.bill_date), () => openForm({ kind: 'purchase', record: p })])} empty="No purchase bills yet." />
      </div>
    </>
  )
}

function Recent({ tone, title, to, rows, empty }: { tone: Tone; title: string; to: string; rows?: [id: string, name: string, amount: string, sub: string, open: () => void][]; empty: ReactNode }) {
  return (
    <section className="card p-5">
      <div className="mb-2 flex items-center gap-3"><ToneIcon tone={tone} small /><h2 className="flex-1 text-base">{title}</h2><Link to={to} aria-label={`See all: ${title}`} className="inline-flex min-h-11 items-center text-accent-deep">See all</Link></div>
      {!rows ? <div className="skeleton h-40" role="status" aria-label="Loading" /> : rows.length ? (
        <ul className="m-0 list-none divide-y divide-rule p-0">{rows.map(([id, name, amount, sub, open]) => <li key={id}><button type="button" onClick={open} className="-mx-2 flex min-h-11 w-[calc(100%+1rem)] items-center justify-between gap-3 rounded-input px-2 py-2 text-left hover:bg-paper-2 active:bg-paper-3"><span className="min-w-0"><span className="block break-words">{name}</span>{sub && <span className="text-sm text-muted">{sub}</span>}</span><span className="font-semibold tabular-nums">{amount}</span></button></li>)}</ul>
      ) : <p className="py-4 text-ink-2">{empty}</p>}
    </section>
  )
}
