import { TrendingDown, TrendingUp } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router'
import { Chart, type ChartPoint } from '@/components/charts'
import { comparableRange, RangePicker, useRange } from '@/components/date-range'
import { Meter, ToneIcon, type Tone } from '@/components/tone'
import { cx, ErrorBox } from '@/components/ui'
import { inRange, useList, useSeries, type Range } from '@/lib/data'
import { friendlyError } from '@/lib/errors'
import { addDays, date, daysBetween, money, monthName, monthStart, shortDate, shortMonth, todayIST } from '@/lib/format'
import type { AgencyBalance, Expense, Purchase, SummaryPoint } from '@/lib/types'

type Amount = Exclude<keyof SummaryPoint, 'period'>
const paise = (n: number) => Math.round(n * 100)
const sum = (rows: SummaryPoint[], key: Amount) => rows.reduce((t, r) => t + paise(r[key]), 0) / 100
/** Shows the year only when it is not this year. */
const rangeName = (r: Range) => {
  const year = r.from.slice(0, 4) === todayIST().slice(0, 4) ? '' : ` ${r.to.slice(0, 4)}`
  return (r.from === r.to ? shortDate(r.from) : `${shortDate(r.from)} to ${shortDate(r.to)}`) + year
}
const within = (r: Range) => (p: SummaryPoint) => p.period >= r.from && p.period <= r.to

export function Analytics() {
  const state = useRange('month')
  return (
    <section aria-labelledby="analytics" className="mt-8">
      <h2 id="analytics" className="mb-3 text-xl">Business analytics</h2>
      <RangePicker state={state} allowAll={false} />
      {!state.invalid && state.range.from && state.range.to && <PeriodCharts range={state.range} />}
      <LongView />
    </section>
  )
}

function PeriodCharts({ range }: { range: Range }) {
  const [params, setParams] = useSearchParams()
  const today = todayIST()
  const before = comparableRange(range)
  // Runs up to today, because past outstanding is worked back from today's balance.
  const now = useSeries({ from: range.from, to: range.to > today ? range.to : today }, 'day')
  const then = useSeries(before, 'day')
  const balances = useList<AgencyBalance>('v_agency_balances', { order: [['outstanding', 'desc'], ['name', 'asc']] })
  const expenses = useList<Expense>('v_expenses', { filters: inRange('expense_date', range), order: [['expense_date', 'desc'], ['id', 'asc']] })

  const [waited] = useState(!now.data || !then.data || !balances.data || !expenses.data)
  const error = now.error ?? then.error ?? balances.error ?? expenses.error
  if (error) return <ErrorBox onRetry={() => { void now.refetch(); void then.refetch(); void balances.refetch(); void expenses.refetch() }}>{friendlyError(error)}</ErrorBox>
  if (!now.data || !then.data || !balances.data || !expenses.data) return <div role="status" aria-label="Loading charts" className="grid gap-5 lg:grid-cols-2">{[0, 1, 2, 3].map((i) => <div key={i} className="skeleton h-72" />)}</div>

  const stale = now.isPlaceholderData || then.isPlaceholderData
  const days = now.data.filter(within(range)), old = then.data
  const oneDay = range.from === range.to
  const oldName = rangeName(before)
  const noSaleToday = days.some((p) => p.period === today && p.total_sales === 0)

  /* Growth: running total of sales, day by day, against the earlier period. */
  let a = 0, b = 0
  const growth: ChartPoint[] = Array.from({ length: Math.max(days.length, old.length) }, (_, i) => {
    const p = days[i], q = old[i]
    if (p) a += paise(p.total_sales)
    if (q) b += paise(q.total_sales)
    const d = p?.period ?? addDays(range.from, i)
    return { key: d, label: p ? date(d) : `Day ${i + 1}`, short: shortDate(d), values: [p && d <= today ? a / 100 : null, q ? b / 100 : null] }
  })

  /* Outstanding: today's balance, minus what was billed later, plus what was paid later. */
  let owed = balances.data.reduce((t, x) => t + paise(x.outstanding), 0)
  const dues: ChartPoint[] = []
  for (const p of [...now.data].reverse()) {
    if (within(range)(p) && p.period <= today) dues.unshift({ key: p.period, label: date(p.period), short: shortDate(p.period), values: [owed / 100] })
    owed -= paise(p.total_purchases) - paise(p.agency_payments)
  }
  const duesNow = dues.at(-1)?.values[0] ?? 0, duesChange = Math.round(duesNow * 100 - owed) / 100

  /* Sales by cash and UPI. */
  const long = days.length > 92 // more daily bars than a phone can show
  const byMonth = long || params.get('by') === 'month'
  const months = new Map<string, [number, number]>()
  for (const p of days) { const m = monthStart(p.period), t = months.get(m) ?? [0, 0]; months.set(m, [t[0] + paise(p.cash_sales), t[1] + paise(p.upi_sales)]) }
  const split: ChartPoint[] = byMonth
    ? [...months].map(([m, [c, u]]) => ({ key: m, label: monthName(m), short: shortMonth(m), values: [c / 100, u / 100] }))
    : days.map((p) => ({ key: p.period, label: date(p.period), short: shortDate(p.period), values: [p.cash_sales, p.upi_sales] }))

  /* Average sale by weekday, only over days with a sale entered. */
  const week = Array.from({ length: 7 }, () => ({ total: 0, count: 0 }))
  for (const p of days) if (p.total_sales > 0) { const w = week[(new Date(`${p.period}T00:00:00Z`).getUTCDay() + 6) % 7]; w.total += paise(p.total_sales); w.count++ }
  const weekdays: ChartPoint[] = week.map((w, i) => ({ key: WEEK[i], label: `${WEEK[i]}, average of ${w.count} ${w.count === 1 ? 'day' : 'days'}`, short: WEEK[i].slice(0, 3), values: [w.count ? Math.round(w.total / w.count / 100) : 0] }))
  const sold = days.filter((p) => p.total_sales > 0).length, sales = sum(days, 'total_sales')

  const categories = [...expenses.data.reduce((t, e) => t.set(e.category_name, (t.get(e.category_name) ?? 0) + paise(e.amount)), new Map<string, number>())].sort((x, y) => y[1] - x[1])
  const spent = categories.reduce((t, [, v]) => t + v, 0)
  const empty = (what: string) => <p className="rounded-input bg-paper-2 px-4 py-10 text-center text-ink-2">{what}</p>

  return (
    <div className={cx('flex flex-col gap-5', waited && 'appear')}>
      <p className="-mb-2 max-w-none text-muted">{rangeName(range)}, compared with {oldName}.{noSaleToday && ' Today’s sale is not entered yet, so today counts as ₹0.'}</p>
      <dl className={cx('card m-0 grid grid-cols-2 gap-px overflow-hidden bg-rule transition-opacity duration-[180ms] lg:grid-cols-5', stale && 'opacity-60')}>
        {KPIS.map(([label, key, tone]) => <Kpi key={key} label={label} tone={tone} value={sum(days, key)} before={sum(old, key)} goodWhen={key === 'total_sales' || key === 'net_amount' ? 'up' : key === 'total_expenses' ? 'down' : undefined} />)}
      </dl>

      <div className="grid gap-5 lg:grid-cols-2">
        <Panel title="Sales growth" figure={money(sales)} note={`Running total against ${oldName}`}>
          {oneDay ? empty('Choose a longer period to see growth.') : <Chart kind="line" name="Sales growth" unit="Date" points={growth} stale={stale} series={[{ name: 'This period', color: 'var(--chart-in)', area: true }, { name: oldName, color: 'var(--chart-before)' }]} />}
        </Panel>
        <Panel title="Outstanding trend" figure={money(duesNow)} note={duesChange === 0 ? 'No change in this period' : `${money(Math.abs(duesChange))} ${duesChange > 0 ? 'more' : 'less'} than at the start of this period`}>
          {oneDay ? empty('Choose a longer period to see the trend.') : <Chart kind="line" name="Outstanding trend" unit="Date" points={dues} stale={stale} series={[{ name: 'Outstanding', color: 'var(--color-agency)', area: true }]} />}
        </Panel>
        <Panel title="Cash and UPI sales" figure={sales ? `${Math.round((sum(days, 'upi_sales') / sales) * 100)}% UPI` : money(0)} note="How customers paid"
          extra={<div className="flex gap-1.5" role="group" aria-label="Group sales by">{(['day', 'month'] as const).map((g) => <button key={g} type="button" disabled={long && g === 'day'} aria-pressed={byMonth === (g === 'month')} className="chip" onClick={() => setParams((p) => { if (g === 'month') p.set('by', g); else p.delete('by'); return p }, { replace: true })}>{g === 'day' ? 'Daily' : 'Monthly'}</button>)}</div>}>
          <Chart kind="stacked" name="Cash and UPI sales" unit={byMonth ? 'Month' : 'Date'} points={split} stale={stale} showTotal series={[{ name: 'Cash', color: 'var(--chart-cash)' }, { name: 'UPI', color: 'var(--chart-upi)' }]} />
        </Panel>
        <Panel title="Best days of the week" figure={money(sold ? Math.round(sales / sold) : 0)} note={`Average sale a day, over ${sold} ${sold === 1 ? 'day' : 'days'} with sales`}>
          {sold ? <Chart kind="grouped" name="Average sale by weekday" unit="Weekday" points={weekdays} stale={stale} labelMax series={[{ name: 'Average sale', color: 'var(--chart-in)' }]} /> : empty('No sales in this period.')}
        </Panel>
      </div>

      <Panel title="Where money was spent" figure={money(spent / 100)} note={`Expenses, ${rangeName(range)}`}>
        {categories.length ? (
          <ul className="m-0 grid list-none gap-x-10 gap-y-3 p-0 md:grid-cols-2">{categories.map(([name, v]) => <li key={name}><div className="flex justify-between gap-3"><span className="min-w-0 break-words">{name}</span><span className="tabular-nums"><b className="font-semibold">{money(v / 100)}</b> <span className="text-sm text-muted">{Math.round((v / spent) * 100)}%</span></span></div><Meter className="mt-1" parts={[[v / spent, 'bg-expense']]} /></li>)}</ul>
        ) : <p className="text-ink-2">No expenses in this period.</p>}
      </Panel>
    </div>
  )
}

const WEEK = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
const KPIS: [string, Amount, Tone][] = [['Sales', 'total_sales', 'sale'], ['Expenses', 'total_expenses', 'expense'], ['Purchases', 'total_purchases', 'purchase'], ['Paid to agencies', 'agency_payments', 'payment'], ['Net, not profit', 'net_amount', 'agency']]

function Kpi({ label, tone, value, before, goodWhen }: { label: string; tone: Tone; value: number; before: number; goodWhen?: 'up' | 'down' }) {
  const change = before > 0 ? Math.round(((value - before) / before) * 100) : null
  const Icon = change !== null && change < 0 ? TrendingDown : TrendingUp
  const good = change !== null && goodWhen ? (change > 0) === (goodWhen === 'up') : undefined
  return (
    <div className="min-w-0 bg-surface p-4 max-lg:last:odd:col-span-2">
      <ToneIcon tone={tone} small />
      <dt className="mt-2 text-sm text-muted">{label}</dt>
      <dd className="m-0">
        <span className="block font-display text-xl leading-tight font-bold break-words">{money(value)}</span>
        {change === null ? <span className="text-sm text-muted">{before ? `Was ${money(before)}` : 'Nothing earlier'}</span>
          : change === 0 ? <span className="text-sm text-muted">No change</span>
          : <span className="text-sm text-muted"><span className={cx('inline-flex items-center gap-1 font-semibold', good === undefined ? 'text-ink-2' : good ? 'text-accent-deep' : 'text-error')}><Icon size={15} aria-hidden />{Math.abs(change)}% {change > 0 ? 'up' : 'down'}</span></span>}
      </dd>
    </div>
  )
}

function Panel({ title, figure, note, extra, children }: { title: string; figure: string; note: ReactNode; extra?: ReactNode; children: ReactNode }) {
  return (
    <section className="card min-w-0 p-5">
      <div className="mb-3 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0"><h3>{title}</h3><div className="font-display text-2xl leading-tight font-bold">{figure}</div><p className="text-sm text-muted">{note}</p></div>
        {extra}
      </div>
      {children}
    </section>
  )
}

/** Not tied to the chosen period: the last six months, and what must be paid next. */
function LongView() {
  const today = todayIST()
  const series = useSeries({ from: monthStart(today, -5), to: today }, 'month')
  const bills = useList<Purchase>('v_purchases', { filters: [{ col: 'outstanding_amount', op: 'gt', value: 0 }], order: [['bill_date', 'asc'], ['id', 'asc']] })
  const months = series.data ?? []
  const points: ChartPoint[] = months.map((p) => ({ key: p.period, label: monthName(p.period), short: shortMonth(p.period), values: [p.total_sales, (paise(p.total_expenses) + paise(p.agency_payments)) / 100] }))
  const error = series.error ?? bills.error

  const group = { late: [0, 0], week: [0, 0], later: [0, 0], none: [0, 0] }
  for (const x of bills.data ?? []) {
    const left = x.due_date ? daysBetween(today, x.due_date) : null
    const g = group[left === null ? 'none' : left < 0 ? 'late' : left <= 7 ? 'week' : 'later']
    g[0] += paise(x.outstanding_amount); g[1]++
  }
  const unpaid = Object.values(group).reduce((t, [v]) => t + v, 0)
  const DUE = [['Overdue', group.late, 'bg-due-bar'], ['Due in 7 days', group.week, 'bg-part-bar'], ['Due later', group.later, 'bg-turmeric'], ['No due date', group.none, 'bg-muted']] as const

  if (error) return <div className="mt-8"><ErrorBox onRetry={() => { void series.refetch(); void bills.refetch() }}>{friendlyError(error)}</ErrorBox></div>
  return (
    <div className="mt-8">
      <h2 className="mb-3">Last six months and coming dues</h2>
      {!series.data || !bills.data ? <div className="skeleton h-72" role="status" aria-label="Loading charts" /> : (
        <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
          <Panel title="Money in and money out" figure={money(sum(months, 'net_amount'))} note="Net over six months: sales less expenses and agency payments. Not profit.">
            <Chart kind="grouped" name="Money in and money out" unit="Month" points={points} series={[{ name: 'Money in (sales)', color: 'var(--chart-in)' }, { name: 'Money out', color: 'var(--chart-out)' }]} />
          </Panel>
          <Panel title="Unpaid bills by due date" figure={money(unpaid / 100)} note="Opening balances and advances are not included">
            {unpaid ? (
              <ul className="m-0 list-none space-y-4 p-0">{DUE.map(([label, [v, n], color]) => <li key={label}><div className="flex justify-between gap-3"><span>{label} <span className="text-sm text-muted">{n} {n === 1 ? 'bill' : 'bills'}</span></span><b className="font-semibold tabular-nums">{money(v / 100)}</b></div><Meter className="mt-1" parts={[[v / unpaid, color]]} /></li>)}</ul>
            ) : <p className="text-ink-2">Every bill is fully paid.</p>}
            <Link to="/ledger" className="mt-3 inline-flex min-h-11 items-center text-accent-deep">See outstanding by agency</Link>
          </Panel>
        </div>
      )}
    </div>
  )
}
