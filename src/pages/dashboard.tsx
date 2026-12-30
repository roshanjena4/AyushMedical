import { Pencil, Plus } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { useForm } from '@/components/forms'
import { QUICK_ADD } from '@/components/shell'
import { Meter, ToneIcon, type Tone } from '@/components/tone'
import { Button, ErrorBox } from '@/components/ui'
import { useList, useSummary } from '@/lib/data'
import { friendlyError } from '@/lib/errors'
import { date, longDate, money, todayIST } from '@/lib/format'
import type { AgencyBalance, Expense, Purchase, Sale } from '@/lib/types'
import { Analytics } from './analytics'

export default function Dashboard() {
  const openForm = useForm()
  const today = todayIST()
  const day = useSummary({ from: today, to: today })
  const todaySale = useList<Sale>('daily_sales', { filters: [{ col: 'sale_date', op: 'eq', value: today }] })
  const balances = useList<AgencyBalance>('v_agency_balances', { order: [['outstanding', 'desc'], ['name', 'asc']] })
  const sales = useList<Sale>('daily_sales', { order: [['sale_date', 'desc']], limit: 5 })
  const expenses = useList<Expense>('v_expenses', { order: [['expense_date', 'desc'], ['created_at', 'desc']], limit: 5 })
  const purchases = useList<Purchase>('v_purchases', { order: [['bill_date', 'desc'], ['created_at', 'desc']], limit: 5 })

  const d = day.data, sale = todaySale.data?.[0]
  const owing = balances.data?.filter((a) => a.outstanding > 0) ?? []
  const outstanding = (balances.data ?? []).reduce((s, a) => s + Math.round(a.outstanding * 100), 0) / 100
  const error = day.error ?? balances.error

  const share = (v = 0) => (d?.total_sales ? v / d.total_sales : 0)
  return (
    <>
      {error && <div className="mb-5"><ErrorBox onRetry={() => { void day.refetch(); void balances.refetch() }}>{friendlyError(error)}</ErrorBox></div>}
      <h1 className="sr-only">Dashboard</h1>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)]">
        <section className="cover flex flex-col overflow-hidden rounded-card" aria-labelledby="today">
          <div className="flex-1 p-5 sm:p-7">
            <h2 id="today" className="text-xl">Today’s khata</h2>
            <p className="text-forest-muted">{longDate(today)}</p>
            <div className="mt-6 flex flex-wrap items-end justify-between gap-4">
              <div>
                <div className="text-forest-muted">Total sales</div>
                <div className="font-display text-[3.5rem] leading-none font-bold sm:text-[4.25rem]">{d ? money(d.total_sales) : <span className="skeleton block h-16 w-48" />}</div>
              </div>
              {todaySale.data && (sale ? <Button onClick={() => openForm({ kind: 'sale', record: sale })}><Pencil size={16} aria-hidden />Edit</Button> : <Button variant="turmeric" onClick={() => openForm({ kind: 'sale' })}><Plus size={18} aria-hidden />Enter today’s sale</Button>)}
            </div>
            <span aria-hidden className="mt-6 flex h-3 gap-0.5 overflow-hidden rounded-full bg-forest-2">
              {share(d?.cash_sales) > 0 && <span className="bg-forest-ink" style={{ flexBasis: `${share(d?.cash_sales) * 100}%` }} />}{share(d?.upi_sales) > 0 && <span className="flex-1 bg-turmeric" />}
            </span>
            <dl className="mt-3 mb-0 flex gap-8">
              {([['Cash', d?.cash_sales, 'bg-forest-ink'], ['UPI', d?.upi_sales, 'bg-turmeric']] as const).map(([label, v, key]) => <div key={label}><dt className="flex items-center gap-2 text-forest-muted"><span className={`size-2.5 rounded-[3px] ${key}`} aria-hidden />{label}</dt><dd className="m-0 font-display text-xl font-bold">{money(v ?? 0)}</dd></div>)}
            </dl>
          </div>
          <div className="thread-x" />
          <dl className="m-0 grid grid-cols-2 gap-x-6 gap-y-3 bg-forest-2 p-5 sm:grid-cols-4 sm:px-7">
            {([['Expenses', d?.total_expenses], ['Paid to agencies', d?.agency_payments], ['Purchases', d?.total_purchases], ['Net, not profit', d?.net_amount]] as const).map(([label, v]) => <div key={label}><dt className="text-sm text-forest-muted">{label}</dt><dd className="m-0 font-display text-xl leading-tight font-bold">{money(v ?? 0)}</dd></div>)}
          </dl>
        </section>

        <div className="flex flex-col gap-5">
          <div className="hidden grid-cols-2 gap-3 md:grid">
            {QUICK_ADD.map(([kind, label, hint]) => <button key={kind} type="button" onClick={() => openForm({ kind })} className="card flex items-center gap-3 p-3 text-left transition-colors duration-[120ms] hover:border-accent hover:bg-paper-2 active:bg-paper-3"><ToneIcon tone={kind} /><span className="min-w-0"><span className="block font-semibold">{label}</span><span className="block text-sm text-muted">{hint}</span></span></button>)}
          </div>
          <section className="card flex-1 p-5" aria-labelledby="owed">
            <div className="flex items-center gap-3"><ToneIcon tone="agency" /><div><h2 id="owed" className="text-base">Agency outstanding</h2><div className="font-display text-2xl leading-tight font-bold">{balances.data ? money(outstanding) : <span className="skeleton block h-8 w-28" />}</div></div></div>
            {balances.data && (owing.length ? (
              <ul className="mt-3 mb-0 list-none p-0">{owing.slice(0, 4).map((a) => <li key={a.agency_id}><Link to={`/ledger?agency=${a.agency_id}`} className="block rounded-input py-2 no-underline hover:underline"><span className="flex justify-between gap-3"><span className="min-w-0 break-words">{a.name}</span><span className="font-semibold tabular-nums">{money(a.outstanding)}</span></span><Meter className="mt-1" parts={[[a.outstanding / owing[0].outstanding, 'bg-agency']]} /></Link></li>)}</ul>
            ) : <p className="mt-3 text-ink-2">Nothing is owed to any agency.</p>)}
            {owing.length > 4 && <Link to="/ledger" className="inline-flex min-h-11 items-center text-accent-deep">See all {owing.length} agencies</Link>}
          </section>
        </div>
      </div>

      <Analytics />

      <div className="mt-8 grid items-start gap-5 md:grid-cols-3">
        <Recent tone="sale" title="Recent sales" to="/sales" rows={sales.data?.map((s) => [s.id, date(s.sale_date), money(s.total_amount), ''])} empty="No sales yet." />
        <Recent tone="expense" title="Recent expenses" to="/expenses" rows={expenses.data?.map((e) => [e.id, e.category_name, money(e.amount), date(e.expense_date)])} empty="No expenses yet." />
        <Recent tone="purchase" title="Recent purchases" to="/purchases" rows={purchases.data?.map((p) => [p.id, p.agency_name, money(p.total_amount), date(p.bill_date)])} empty="No purchase bills yet." />
      </div>
    </>
  )
}

function Recent({ tone, title, to, rows, empty }: { tone: Tone; title: string; to: string; rows?: [id: string, name: string, amount: string, sub: string][]; empty: ReactNode }) {
  return (
    <section className="card p-5">
      <div className="mb-2 flex items-center gap-3"><ToneIcon tone={tone} small /><h2 className="flex-1 text-base">{title}</h2><Link to={to} aria-label={`See all: ${title}`} className="inline-flex min-h-11 items-center text-accent-deep">See all</Link></div>
      {!rows ? <div className="skeleton h-40" role="status" aria-label="Loading" /> : rows.length ? (
        <ul className="m-0 list-none divide-y divide-rule p-0">{rows.map(([id, name, amount, sub]) => <li key={id} className="flex items-center justify-between gap-3 py-2"><span className="min-w-0"><span className="block break-words">{name}</span>{sub && <span className="text-sm text-muted">{sub}</span>}</span><span className="font-semibold tabular-nums">{amount}</span></li>)}</ul>
      ) : <p className="py-4 text-ink-2">{empty}</p>}
    </section>
  )
}
