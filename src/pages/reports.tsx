import { Download, Printer } from 'lucide-react'
import { useSearchParams } from 'react-router'
import { DataTable, type Column } from '@/components/data-table'
import { RangePicker, useRange } from '@/components/date-range'
import { ToneIcon } from '@/components/tone'
import { Button, PageHead } from '@/components/ui'
import { inRange, useList, useSeries } from '@/lib/data'
import { downloadCsv } from '@/lib/csv'
import { date, monthName, todayIST } from '@/lib/format'
import type { AgencyBalance, Expense, Payment, Purchase, Sale, SummaryPoint } from '@/lib/types'
import { balanceColumns } from './agencies'
import { expenseColumns, paymentColumns, purchaseColumns, saleColumns } from './lists'

const REPORTS = [
  ['daily-sales', 'Daily sales', 'sale'], ['monthly-sales', 'Monthly sales', 'sale'], ['daily-expenses', 'Daily expenses', 'expense'], ['monthly-expenses', 'Monthly expenses', 'expense'], ['expense-entries', 'Expense entries', 'expense'],
  ['purchases', 'Purchases', 'purchase'], ['payments', 'Agency payments', 'payment'], ['outstanding', 'Agency outstanding', 'agency'], ['summary-day', 'Combined summary by day', 'sale'], ['summary-month', 'Combined summary by month', 'sale'],
] as const
type Id = (typeof REPORTS)[number][0]

type SeriesKey = Exclude<keyof SummaryPoint, 'period'>
const seriesColumns = (grain: 'day' | 'month', cols: [SeriesKey, string][]): Column<SummaryPoint>[] => [
  { key: 'period', label: grain === 'day' ? 'Date' : 'Month', value: (r) => r.period, cell: (r) => (grain === 'day' ? date(r.period) : monthName(r.period)), phone: 'title' },
  ...cols.map(([k, label], i): Column<SummaryPoint> => ({ key: k, label, value: (r) => r[k], kind: 'money', total: true, phone: i === 0 ? 'figure' : undefined })),
]
const SALES: [SeriesKey, string][] = [['total_sales', 'Total sales'], ['cash_sales', 'Cash'], ['upi_sales', 'UPI']]
const EXPENSES: [SeriesKey, string][] = [['total_expenses', 'Expenses']]
const ALL: [SeriesKey, string][] = [['total_sales', 'Sales'], ['cash_sales', 'Cash'], ['upi_sales', 'UPI'], ['total_expenses', 'Expenses'], ['total_purchases', 'Purchases'], ['agency_payments', 'Paid to agencies'], ['net_amount', 'Net']]

export default function ReportsPage() {
  const [params, setParams] = useSearchParams()
  const id = (REPORTS.find(([r]) => r === params.get('report'))?.[0] ?? 'daily-sales') as Id
  const [, name, tone] = REPORTS.find(([r]) => r === id)!
  const state = useRange('month')
  const pick = (r: string) => setParams((p) => { p.set('report', r); p.delete('sort'); p.delete('q'); return p })
  return (
    <>
      <PageHead tone={tone} title={`${name} report`} note={id === 'outstanding' ? `As on ${date(todayIST())}` : `${date(state.range.from)} to ${date(state.range.to)}`} />
      <label className="no-print mb-4 block text-sm text-ink-2 md:hidden">Report
        <select name="report" className="field mt-1 block text-base" value={id} onChange={(e) => pick(e.target.value)}>{REPORTS.map(([r, n]) => <option key={r} value={r}>{n}</option>)}</select>
      </label>
      <div className="no-print mb-5 hidden grid-cols-[repeat(auto-fill,minmax(11.5rem,1fr))] gap-2 md:grid" role="group" aria-label="Report">
        {REPORTS.map(([r, n, t]) => <button key={r} type="button" aria-pressed={r === id} onClick={() => pick(r)} className="flex min-h-14 items-center gap-2.5 rounded-input border border-rule bg-surface p-2 text-left leading-tight font-medium hover:border-accent hover:bg-paper-2 aria-pressed:border-accent aria-pressed:bg-accent aria-pressed:text-accent-ink"><ToneIcon tone={t} small />{n}</button>)}
      </div>
      {id !== 'outstanding' && <RangePicker state={state} allowAll={false} />}
      {!state.invalid && <Report key={id} id={id} name={name} range={state.range} />}
    </>
  )
}

function Report({ id, name, range }: { id: Id; name: string; range: { from: string; to: string } }) {
  const grain = id.includes('month') ? 'month' : 'day'
  const isSeries = id === 'monthly-sales' || id === 'daily-expenses' || id === 'monthly-expenses' || id.startsWith('summary')
  const series = useSeries(range, grain, isSeries)
  const sales = useList<Sale>('daily_sales', { filters: inRange('sale_date', range), order: [['sale_date', 'asc']] }, id === 'daily-sales')
  const expenses = useList<Expense>('v_expenses', { filters: inRange('expense_date', range), order: [['expense_date', 'asc'], ['id', 'asc']] }, id === 'expense-entries')
  const purchases = useList<Purchase>('v_purchases', { filters: inRange('bill_date', range), order: [['bill_date', 'asc'], ['id', 'asc']] }, id === 'purchases')
  const payments = useList<Payment>('v_agency_payments', { filters: inRange('payment_date', range), order: [['payment_date', 'asc'], ['id', 'asc']] }, id === 'payments')
  const balances = useList<AgencyBalance>('v_agency_balances', { order: [['outstanding', 'desc'], ['name', 'asc']] }, id === 'outstanding')

  const table = <T,>(q: { data?: T[]; isPending: boolean; isPlaceholderData: boolean; error: unknown; refetch: () => unknown }, columns: Column<T>[], rowKey: (r: T) => string) => (
    <>
      <div className="no-print mb-4 flex flex-wrap gap-2">
        <Button disabled={!q.data?.length} onClick={() => downloadCsv(`ayush-${id}-${id === 'outstanding' ? todayIST() : `${range.from}-to-${range.to}`}.csv`, [columns.map((c) => c.label), ...q.data!.map((r) => columns.map((c) => c.value(r)))])}><Download size={18} aria-hidden />Excel (CSV)</Button>
        <Button disabled={!q.data?.length} onClick={() => print()}><Printer size={18} aria-hidden />Print or PDF</Button>
      </div>
      <DataTable caption={name} columns={columns} rows={q.data} rowKey={rowKey} loading={q.isPending} stale={q.isPlaceholderData} error={q.error} onRetry={() => void q.refetch()} empty="Nothing recorded in this period." />
      {id.startsWith('summary') && <p className="mt-4 text-sm text-muted">Net is sales less expenses and agency payments. It is not accounting profit.</p>}
    </>
  )
  const seriesTable = (cols: [SeriesKey, string][], keep: SeriesKey[]) => table({ ...series, data: series.data?.filter((r) => keep.some((k) => r[k] !== 0)), refetch: series.refetch }, seriesColumns(grain, cols), (r) => r.period)

  switch (id) {
    case 'daily-sales': return table(sales, saleColumns, (r) => r.id)
    case 'monthly-sales': return seriesTable(SALES, ['total_sales'])
    case 'daily-expenses': case 'monthly-expenses': return seriesTable(EXPENSES, ['total_expenses'])
    case 'expense-entries': return table(expenses, expenseColumns, (r) => r.id)
    case 'purchases': return table(purchases, purchaseColumns, (r) => r.id)
    case 'outstanding': return table(balances, balanceColumns((r) => `/ledger?agency=${r.agency_id}`), (r) => r.agency_id)
    case 'payments': return table(payments, paymentColumns, (r) => r.id)
    default: return seriesTable(ALL, ['total_sales', 'total_expenses', 'total_purchases', 'agency_payments'])
  }
}
