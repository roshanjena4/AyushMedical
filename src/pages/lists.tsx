import { Camera, HandCoins, Pencil, Plus, Trash2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import { BillPhotos } from '@/components/bill-photos'
import { DataTable, type Action, type Column } from '@/components/data-table'
import { RangePicker, useRange } from '@/components/date-range'
import { useConfirm, useToast } from '@/components/feedback'
import { useForm } from '@/components/forms'
import { Meter, Monogram } from '@/components/tone'
import { Button, cx, DUE, PageHead, StatusTag } from '@/components/ui'
import { inRange, useAction, useBackend, useList } from '@/lib/data'
import { friendlyError } from '@/lib/errors'
import { billName, capital, date, modeName, money, STATUS } from '@/lib/format'
import type { Agency, BillImage, Expense, Payment, Purchase, Sale } from '@/lib/types'

/** Asks first, then deletes, then reports. */
export function useDelete() {
  const confirm = useConfirm(), toast = useToast(), { busy, run } = useAction()
  const del = async (what: string, body: string, fn: () => Promise<unknown>) => {
    if (!(await confirm({ title: `Delete ${what}?`, body, confirm: 'Delete' }))) return false
    const failed = await run(fn, 'Deleted')
    if (failed) toast(failed)
    return !failed
  }
  return { busy, del }
}
/** Opens a bill or payment when only its id is known. A payment entered on a bill is opened there. */
export function useOpenRecord() {
  const backend = useBackend(), openForm = useForm(), toast = useToast()
  const find = async <T,>(source: string, id: string) => {
    try { return (await backend.list<T>(source, { filters: [{ col: 'id', op: 'eq', value: id }] })).at(0) } catch (e) { toast(friendlyError(e)) }
  }
  const openBill = async (id: string) => { const record = await find<Purchase>('v_purchases', id); if (record) openForm({ kind: 'purchase', record }) }
  const openPayment = async (id: string) => {
    const record = await find<Payment>('v_agency_payments', id)
    if (record?.is_bill_payment) await openBill(record.purchase_id!)
    else if (record) openForm({ kind: 'payment', record })
  }
  const openAgency = async (id: string) => { const record = await find<Agency>('agencies', id); if (record) openForm({ kind: 'agency', record }) }
  return { openBill, openPayment, openAgency }
}
export const edit = (what: string, onClick: () => void): Action => ({ label: `Edit ${what}`, icon: Pencil, onClick })
export const remove = (what: string, disabled: boolean, onClick: () => void): Action => ({ label: `Delete ${what}`, icon: Trash2, onClick, disabled, danger: true })
const withMark = (name: string) => <span className="flex items-center gap-2.5"><span className="hidden min-[90rem]:block"><Monogram name={name} /></span>{name}</span>

export const saleColumns: Column<Sale>[] = [
  { key: 'date', label: 'Date', value: (r) => r.sale_date, cell: (r) => date(r.sale_date), phone: 'title' },
  { key: 'total', label: 'Total sales', value: (r) => r.total_amount, kind: 'money', phone: 'figure', total: true,
    cell: (r) => <><span className="font-semibold">{money(r.total_amount)}</span>{r.total_amount > 0 && <Meter className="mt-1 ml-auto w-24" parts={[[r.cash_amount / r.total_amount, 'bg-cash'], [r.upi_amount / r.total_amount, 'bg-upi']]} />}</> },
  { key: 'cash', label: 'Cash', value: (r) => r.cash_amount, kind: 'money', total: true },
  { key: 'upi', label: 'UPI', value: (r) => r.upi_amount, kind: 'money', total: true },
  { key: 'note', label: 'Note', value: (r) => r.note },
]
export const expenseColumns: Column<Expense>[] = [
  { key: 'date', label: 'Date', value: (r) => r.expense_date, cell: (r) => date(r.expense_date), phone: 'hide' },
  { key: 'category', label: 'Category', value: (r) => r.category_name, phone: 'title' },
  { key: 'amount', label: 'Amount', value: (r) => r.amount, kind: 'money', phone: 'figure', total: true },
  { key: 'mode', label: 'Mode', value: (r) => modeName(r.payment_mode) },
  { key: 'note', label: 'Note', value: (r) => r.note },
]
export const purchaseColumns: Column<Purchase>[] = [
  { key: 'date', label: 'Bill date', value: (r) => r.bill_date, cell: (r) => date(r.bill_date), phone: 'hide' },
  { key: 'agency', label: 'Agency', value: (r) => r.agency_name, cell: (r) => withMark(r.agency_name), phone: 'title' },
  { key: 'bill', label: 'Bill no.', value: (r) => r.bill_no, cell: (r) => r.bill_no ?? <span className="text-muted">None</span> },
  { key: 'total', label: 'Bill amount', value: (r) => r.total_amount, kind: 'money', phone: 'figure', total: true },
  { key: 'paid', label: 'Paid', value: (r) => r.paid_amount, kind: 'money', phone: 'hide', total: true },
  { key: 'outstanding', label: 'Outstanding', value: (r) => r.outstanding_amount, cell: (r) => <span className={cx('font-semibold', DUE[r.payment_status].text)}>{money(r.outstanding_amount)}</span>, kind: 'money', total: true },
  { key: 'due', label: 'Due', value: (r) => r.due_date, cell: (r) => date(r.due_date) },
  { key: 'status', label: 'Status', value: (r) => STATUS[r.payment_status] + (r.is_overdue ? ', overdue' : ''), cell: (r) => <span className="inline-block"><StatusTag status={r.payment_status} overdue={r.is_overdue} />{r.payment_status === 'partially_paid' && <Meter className="mt-1.5" parts={[[r.paid_amount / r.total_amount, DUE.partially_paid.bar]]} />}</span> },
]
export const paymentColumns: Column<Payment>[] = [
  { key: 'date', label: 'Date', value: (r) => r.payment_date, cell: (r) => date(r.payment_date), phone: 'hide' },
  { key: 'agency', label: 'Agency', value: (r) => r.agency_name, cell: (r) => withMark(r.agency_name), phone: 'title' },
  { key: 'amount', label: 'Amount', value: (r) => r.amount, kind: 'money', phone: 'figure', total: true },
  { key: 'mode', label: 'Mode', value: (r) => modeName(r.payment_mode) },
  { key: 'bill', label: 'Used for', value: (r) => (r.purchase_id ? capital(billName(r)) : 'Oldest dues') },
  { key: 'ref', label: 'Reference', value: (r) => r.reference_no },
  { key: 'note', label: 'Note', value: (r) => r.note },
]

export function SalesPage() {
  const backend = useBackend(), openForm = useForm(), { busy, del } = useDelete()
  const state = useRange()
  const q = useList<Sale>('daily_sales', { filters: inRange('sale_date', state.range), order: [['sale_date', 'desc']] })
  return (
    <>
      <PageHead title="Daily sales" tone="sale"><Button variant="primary" onClick={() => openForm({ kind: 'sale' })}><Plus size={18} aria-hidden />Add sale</Button></PageHead>
      <RangePicker state={state} />
      <DataTable caption="Daily sales" columns={saleColumns} rows={q.data} rowKey={(r) => r.id} loading={q.isPending} stale={q.isPlaceholderData} error={q.error} onRetry={() => void q.refetch()}
        empty="No sales in this period. Add a day’s total with Add sale."
        dateOf={(r) => r.sale_date} onOpen={(r) => openForm({ kind: 'sale', record: r })} actions={(r) => [edit(`sales of ${date(r.sale_date)}`, () => openForm({ kind: 'sale', record: r })), remove(`sales of ${date(r.sale_date)}`, busy, () => void del(`sales of ${date(r.sale_date)}`, `The entry of ${money(r.total_amount)} will be removed from all totals and reports.`, () => backend.remove('daily_sales', r.id)))]} />
    </>
  )
}

export function ExpensesPage() {
  const backend = useBackend(), openForm = useForm(), { busy, del } = useDelete()
  const state = useRange()
  const q = useList<Expense>('v_expenses', { filters: inRange('expense_date', state.range), order: [['expense_date', 'desc'], ['created_at', 'desc'], ['id', 'asc']] })
  return (
    <>
      <PageHead title="Expenses" tone="expense"><Button variant="primary" onClick={() => openForm({ kind: 'expense' })}><Plus size={18} aria-hidden />Add expense</Button></PageHead>
      <RangePicker state={state} />
      <DataTable caption="Expenses" columns={expenseColumns} rows={q.data} rowKey={(r) => r.id} loading={q.isPending} stale={q.isPlaceholderData} error={q.error} onRetry={() => void q.refetch()}
        empty="No expenses in this period. Record one with Add expense."
        dateOf={(r) => r.expense_date} onOpen={(r) => openForm({ kind: 'expense', record: r })} actions={(r) => [edit(`${r.category_name} expense`, () => openForm({ kind: 'expense', record: r })), remove(`${r.category_name} expense`, busy, () => void del('this expense', `${r.category_name}, ${money(r.amount)} on ${date(r.expense_date)} will be removed.`, () => backend.remove('expenses', r.id)))]} />
    </>
  )
}

export function PurchaseTable({ filters, empty }: { filters: ReturnType<typeof inRange>; empty: string }) {
  const backend = useBackend(), openForm = useForm(), { busy, del } = useDelete()
  const [photos, setPhotos] = useState<Purchase | null>(null)
  const q = useList<Purchase>('v_purchases', { filters, order: [['bill_date', 'desc'], ['created_at', 'desc'], ['id', 'asc']] })
  const images = useList<BillImage>('bill_images', { order: [['id', 'asc']] })
  const withPhotos = useMemo(() => new Set(images.data?.map((i) => i.purchase_id)), [images.data])
  const removeBill = (r: Purchase) => del(billName(r), `${r.agency_name}, ${money(r.total_amount)}. The amount paid with this bill and its photos are deleted too. Payments made later are kept as credit with the agency.`, async () => {
    // Read the photo paths first: deleting the bill also deletes the rows that hold them.
    const paths = (await backend.list<BillImage>('bill_images', { filters: [{ col: 'purchase_id', op: 'eq', value: r.id }] })).map((i) => i.storage_path)
    await backend.remove('purchases', r.id)
    await backend.removeImages(paths)
  })
  return (
    <>
      <DataTable caption="Purchase bills" columns={purchaseColumns} rows={q.data} rowKey={(r) => r.id} loading={q.isPending} stale={q.isPlaceholderData} error={q.error} onRetry={() => void q.refetch()} empty={empty}
        dateOf={(r) => r.bill_date} onOpen={(r) => openForm({ kind: 'purchase', record: r })} actions={(r) => [
          ...(withPhotos.has(r.id) ? [{ label: `Photos of ${billName(r)}`, icon: Camera, onClick: () => setPhotos(r) }] : []),
          ...(r.outstanding_amount > 0 ? [{ label: `Pay ${billName(r)}`, icon: HandCoins, onClick: () => openForm({ kind: 'payment', agencyId: r.agency_id, purchaseId: r.id }) }] : []),
          edit(billName(r), () => openForm({ kind: 'purchase', record: r })), remove(billName(r), busy, () => void removeBill(r)),
        ]} />
      {photos && <BillPhotos purchase={photos} onClose={() => setPhotos(null)} />}
    </>
  )
}
export function PurchasesPage() {
  const openForm = useForm(), state = useRange()
  return (
    <>
      <PageHead title="Purchases" tone="purchase"><Button variant="primary" onClick={() => openForm({ kind: 'purchase' })}><Plus size={18} aria-hidden />Add purchase</Button></PageHead>
      <RangePicker state={state} />
      <PurchaseTable filters={inRange('bill_date', state.range)} empty="No bills in this period. Record one with Add purchase." />
    </>
  )
}

export function PaymentTable({ filters, empty }: { filters: ReturnType<typeof inRange>; empty: string }) {
  const backend = useBackend(), openForm = useForm(), { busy, del } = useDelete()
  const q = useList<Payment>('v_agency_payments', { filters, order: [['payment_date', 'desc'], ['created_at', 'desc'], ['id', 'asc']] })
  const { openBill } = useOpenRecord()
  return (
    <DataTable caption="Agency payments" columns={paymentColumns} rows={q.data} rowKey={(r) => r.id} loading={q.isPending} stale={q.isPlaceholderData} error={q.error} onRetry={() => void q.refetch()} empty={empty}
      dateOf={(r) => r.payment_date} onOpen={(r) => (r.is_bill_payment ? void openBill(r.purchase_id!) : openForm({ kind: 'payment', record: r }))} actions={(r) => r.is_bill_payment
        // Entered on the bill form, so it is changed there too.
        ? [edit(`${billName(r)}, where this was entered`, () => void openBill(r.purchase_id!))]
        : [edit(`payment to ${r.agency_name}`, () => openForm({ kind: 'payment', record: r })), remove(`payment to ${r.agency_name}`, busy, () => void del('this payment', `${money(r.amount)} paid to ${r.agency_name} on ${date(r.payment_date)} will be removed, and the outstanding will go up again.`, () => backend.remove('agency_payments', r.id)))]} />
  )
}
export function PaymentsPage() {
  const openForm = useForm(), state = useRange()
  return (
    <>
      <PageHead title="Payments" tone="payment" note="Money paid to agencies"><Button variant="primary" onClick={() => openForm({ kind: 'payment' })}><Plus size={18} aria-hidden />Add payment</Button></PageHead>
      <RangePicker state={state} />
      <PaymentTable filters={inRange('payment_date', state.range)} empty="No agency payments in this period. Record one with Add payment." />
    </>
  )
}
