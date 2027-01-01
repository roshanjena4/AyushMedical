import { CircleCheck, ImagePlus, Plus, Trash2 } from 'lucide-react'
import { createContext, useCallback, useContext, useEffect, useRef, useState, type FormEvent, type ReactNode, type RefObject } from 'react'
import { useAction, useBackend, useList } from '@/lib/data'
import { addDays, addMonths, billName, capital, date, FOOD, fromPaise, interest, MODES, money, TIMES, todayIST, toPaise } from '@/lib/format'
import { compressImage } from '@/lib/image'
import type { Agency, AgencyBalance, BillImage, Category, Expense, Medicine, Patient, PaymentMode, Payment, Purchase, Repayment, Sale, Udhar, Visit } from '@/lib/types'
import { useToast } from './feedback'
import { Button, cx, Dialog, DUE, ErrorBox, Field, IconButton, StatusTag } from './ui'

export type FormRequest =
  | { kind: 'sale'; record?: Sale; date?: string }
  | { kind: 'expense'; record?: Expense }
  | { kind: 'purchase'; record?: Purchase; agencyId?: string }
  | { kind: 'payment'; record?: Payment; agencyId?: string; purchaseId?: string }
  | { kind: 'agency'; record?: Agency }
  | { kind: 'patient'; record?: Patient }
  | { kind: 'visit'; record?: Visit; patientId: string }
  | { kind: 'udhar'; record?: Udhar }
  | { kind: 'repayment'; record?: Repayment; udhar: Udhar }

const FormContext = createContext<(r: FormRequest) => void>(() => {})
export const useForm = () => useContext(FormContext)
const NAMES = { sale: 'daily sale', expense: 'expense', purchase: 'purchase bill', payment: 'agency payment', agency: 'agency', patient: 'patient', visit: 'visit', udhar: 'udhar', repayment: 'money received' }
const toneOf = (kind: FormRequest['kind']) => (kind === 'visit' ? 'patient' : kind === 'repayment' ? 'udhar' : kind)

export function FormProvider({ children }: { children: ReactNode }) {
  const [req, setReq] = useState<FormRequest | null>(null)
  const close = () => setReq(null)
  const opened = useRef(0) // a new number for each opening, so no form keeps old text
  const show = useCallback((r: FormRequest) => { opened.current++; setReq(r) }, [])
  return (
    <FormContext value={show}>
      {children}
      <Dialog open={!!req} onClose={close} tone={req ? toneOf(req.kind) : undefined} title={req ? `${req.record ? 'Edit' : 'Add'} ${NAMES[req.kind]}` : ''}>
        {req?.kind === 'sale' && <SaleForm key={opened.current} record={req.record} day={req.date} done={close} edit={(record) => show({ kind: 'sale', record })} />}
        {req?.kind === 'expense' && <ExpenseForm key={opened.current} record={req.record} done={close} />}
        {req?.kind === 'purchase' && <PurchaseForm key={opened.current} record={req.record} agencyId={req.agencyId} done={close} />}
        {req?.kind === 'payment' && <PaymentForm key={opened.current} record={req.record} agencyId={req.agencyId} purchaseId={req.purchaseId} done={close} />}
        {req?.kind === 'agency' && <AgencyForm key={opened.current} record={req.record} done={close} />}
        {req?.kind === 'patient' && <PatientForm key={opened.current} record={req.record} done={close} />}
        {req?.kind === 'visit' && <VisitForm key={opened.current} record={req.record} patientId={req.patientId} done={close} />}
        {req?.kind === 'udhar' && <UdharForm key={opened.current} record={req.record} done={close} />}
        {req?.kind === 'repayment' && <RepaymentForm key={opened.current} record={req.record} udhar={req.udhar} done={close} />}
      </Dialog>
    </FormContext>
  )
}

/* ------------------------------------------------------------- shared parts */
type Errors = Record<string, string | undefined>
const blank = (s: string) => s.trim() || null
const text = (n: number | null | undefined) => (n == null ? '' : Number.isInteger(n) ? String(n) : n.toFixed(2))

function useSubmit(done: () => void) {
  const form = useRef<HTMLFormElement>(null)
  const { busy, run } = useAction()
  const [errors, setErrors] = useState<Errors>({})
  const [failure, setFailure] = useState<string | null>(null)
  const submit = (validate: () => Errors, save: () => Promise<unknown>, message: string) => async (e: FormEvent) => {
    e.preventDefault()
    const found = Object.fromEntries(Object.entries(validate()).filter(([, v]) => v))
    setErrors(found)
    setFailure(null)
    if (Object.keys(found).length) {
      requestAnimationFrame(() => form.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus())
      return
    }
    const failed = await run(save, message)
    if (failed) setFailure(failed)
    else done()
  }
  return { form, busy, errors, failure, submit }
}

function FormShell({ form, onSubmit, busy, failure, done, children }: {
  form: RefObject<HTMLFormElement | null>; onSubmit: (e: FormEvent) => void; busy: boolean; failure: string | null; done: () => void; children: ReactNode
}) {
  return (
    <form ref={form} onSubmit={onSubmit} noValidate className="space-y-4">
      {children}
      {failure && <ErrorBox>{failure}</ErrorBox>}
      <div className="sticky -bottom-5 -mx-5 -mb-5 flex gap-2 border-t border-rule bg-surface px-5 py-4 *:flex-1">
        <Button onClick={done} disabled={busy}>Cancel</Button>
        <Button type="submit" variant="primary" busy={busy}>{busy ? 'Saving' : 'Save'}</Button>
      </div>
    </form>
  )
}

function MoneyField({ big, label, value, onChange, error, hint, optional, name, autoFocus }: {
  big?: boolean; label: string; value: string; onChange: (v: string) => void; error?: string; hint?: ReactNode; optional?: boolean; name: string; autoFocus?: boolean
}) {
  return (
    <Field label={label} error={error} hint={hint} optional={optional}>
      {(p) => (
        <div className="relative">
          <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-muted" aria-hidden>₹</span>
          <input {...p} name={name} autoFocus={autoFocus} inputMode="decimal" autoComplete="off" className={big ? 'field min-h-16 pl-9 font-display text-3xl font-bold' : 'field pl-8'} value={value} onChange={(e) => onChange(e.target.value)} />
        </div>
      )}
    </Field>
  )
}
const DateField = ({ label, value, onChange, error, hint, optional, name }: { label: string; value: string; onChange: (v: string) => void; error?: string; hint?: ReactNode; optional?: boolean; name: string }) => (
  <Field label={label} error={error} hint={hint} optional={optional}>{(p) => <input {...p} name={name} type="date" className="field" value={value} onChange={(e) => onChange(e.target.value)} />}</Field>
)
const TextField = ({ label, value, onChange, error, hint, optional, name, inputMode }: { label: string; value: string; onChange: (v: string) => void; error?: string; hint?: ReactNode; optional?: boolean; name: string; inputMode?: 'tel' | 'numeric' }) => (
  <Field label={label} error={error} hint={hint} optional={optional}>{(p) => <input {...p} name={name} inputMode={inputMode} autoComplete="off" className="field" value={value} onChange={(e) => onChange(e.target.value)} />}</Field>
)
const NoteField = ({ value, onChange }: { value: string; onChange: (v: string) => void }) => (
  <Field label="Note" optional>{(p) => <textarea {...p} name="note" rows={2} className="field" value={value} onChange={(e) => onChange(e.target.value)} />}</Field>
)
function ChoiceField<V extends string>({ label, name: group, options, value, onChange, error }: { label: string; name: string; options: readonly (readonly [V, string])[]; value: string; onChange: (v: V) => void; error?: string }) {
  return (
    <fieldset className="min-w-0 border-0 p-0">
      <legend className="mb-1 p-0 text-sm font-medium text-ink-2">{label}</legend>
      <div className="grid auto-cols-fr grid-flow-col gap-2">
        {options.map(([v, name]) => (
          <label key={v} className="relative flex min-h-11 cursor-pointer items-center justify-center px-1 text-center leading-tight rounded-input border border-rule bg-surface transition-colors duration-[180ms] hover:bg-paper-2 has-checked:border-accent has-checked:bg-accent-soft has-checked:font-medium has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent">
            <input type="radio" name={group} value={v} checked={value === v} aria-invalid={!!error} onChange={() => onChange(v)} className="absolute inset-0 cursor-pointer opacity-0" />{name}
          </label>
        ))}
      </div>
      {error && <p className="mt-1 text-sm text-error">{error}</p>}
    </fieldset>
  )
}
const ModeField = (p: { value: string; onChange: (v: PaymentMode) => void; error?: string }) => <ChoiceField {...p} label="Payment mode" name="mode" options={MODES} />
const amountError = (v: string, { zero = false } = {}) => {
  const p = toPaise(v)
  if (p === null) return 'Enter an amount, for example 1500 or 1500.50.'
  return p === 0 && !zero ? 'The amount must be more than zero.' : undefined
}
const dateError = (d: string) => (!d ? 'Choose a date.' : d > todayIST() ? 'This date is in the future.' : undefined)

/* -------------------------------------------------------------------- sales */
function SaleForm({ record, day, done, edit }: { record?: Sale; day?: string; done: () => void; edit: (s: Sale) => void }) {
  const backend = useBackend()
  const s = useSubmit(done)
  const [f, setF] = useState({ d: record?.sale_date ?? day ?? todayIST(), total: text(record?.total_amount), cash: text(record?.cash_amount), upi: text(record?.upi_amount), note: record?.note ?? '' })
  const set = (k: keyof typeof f) => (v: string) => setF((x) => ({ ...x, [k]: v }))
  const existing = useList<Sale>('daily_sales', { filters: [{ col: 'sale_date', op: 'eq', value: f.d }] }, !!f.d)
  const clash = existing.data?.find((x) => x.sale_date === f.d && x.id !== record?.id)

  const total = toPaise(f.total), cash = toPaise(f.cash), upi = toPaise(f.upi)
  const diff = total !== null && cash !== null && upi !== null ? total - cash - upi : null
  const missing = total !== null && cash !== null && f.upi === '' && total >= cash ? { key: 'upi' as const, name: 'UPI', left: total - cash }
    : total !== null && upi !== null && f.cash === '' && total >= upi ? { key: 'cash' as const, name: 'cash', left: total - upi } : null

  return (
    <FormShell {...s} done={done} onSubmit={s.submit(
      () => ({
        d: dateError(f.d) ?? (clash && 'Sales for this date are already saved.'),
        total: amountError(f.total, { zero: true }), cash: amountError(f.cash, { zero: true }), upi: amountError(f.upi, { zero: true }),
        ...(diff ? { upi: `Cash and UPI must add up to ${money(fromPaise(total!))}.` } : {}),
      }),
      () => {
        const row = { sale_date: f.d, total_amount: fromPaise(total!), cash_amount: fromPaise(cash!), upi_amount: fromPaise(upi!), note: blank(f.note) }
        return record ? backend.update('daily_sales', record.id, row) : backend.insert('daily_sales', row)
      }, `Sales for ${date(f.d)} saved`)}>
      <DateField name="date" label="Date" value={f.d} onChange={set('d')} error={s.errors.d} />
      {clash && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-input bg-warn-soft px-4 py-2 text-warn">
          <span>{date(f.d)} already has sales of {money(clash.total_amount)}.</span>
          <Button onClick={() => edit(clash)}>Edit that entry</Button>
        </div>
      )}
      <MoneyField name="total" big label="Total sales" value={f.total} onChange={set('total')} error={s.errors.total} autoFocus />
      <div className="grid grid-cols-2 gap-3">
        <MoneyField name="cash" label="Cash" value={f.cash} onChange={set('cash')} error={s.errors.cash} />
        <MoneyField name="upi" label="UPI" value={f.upi} onChange={set('upi')} error={s.errors.upi} />
      </div>
      <div aria-live="polite" className="min-h-11">
        {missing ? <Button onClick={() => set(missing.key)(String(fromPaise(missing.left)))}>Put {money(fromPaise(missing.left))} in {missing.name}</Button>
          : diff === 0 ? <p className="py-2.5 text-accent-deep">Cash and UPI match the total.</p>
          : diff !== null ? <p className="py-2.5 text-error">{diff > 0 ? `${money(fromPaise(diff))} is still missing from cash or UPI.` : `Cash and UPI are ${money(fromPaise(-diff))} more than the total.`}</p> : null}
      </div>
      <NoteField value={f.note} onChange={set('note')} />
    </FormShell>
  )
}

/* ----------------------------------------------------------------- expenses */
function ExpenseForm({ record, done }: { record?: Expense; done: () => void }) {
  const backend = useBackend()
  const s = useSubmit(done)
  const cats = useList<Category>('expense_categories', { order: [['sort_order', 'asc'], ['name', 'asc']] })
  const [f, setF] = useState({ d: record?.expense_date ?? todayIST(), cat: record?.category_id ?? '', amount: text(record?.amount), mode: record?.payment_mode ?? 'cash', note: record?.note ?? '' })
  const set = (k: keyof typeof f) => (v: string) => setF((x) => ({ ...x, [k]: v }))
  return (
    <FormShell {...s} done={done} onSubmit={s.submit(
      () => ({ d: dateError(f.d), cat: f.cat ? undefined : 'Choose a category.', amount: amountError(f.amount) }),
      () => {
        const row = { expense_date: f.d, category_id: f.cat, amount: fromPaise(toPaise(f.amount)!), payment_mode: f.mode, note: blank(f.note) }
        return record ? backend.update('expenses', record.id, row) : backend.insert('expenses', row)
      }, 'Expense saved')}>
      <MoneyField name="amount" label="Amount" value={f.amount} onChange={set('amount')} error={s.errors.amount} autoFocus />
      <div className="grid grid-cols-2 gap-3">
        <Field label="Category" error={s.errors.cat}>{(p) => (
          <select {...p} name="category" className="field" value={f.cat} onChange={(e) => set('cat')(e.target.value)}>
            <option value="">Choose</option>
            {cats.data?.filter((c) => c.is_active || c.id === record?.category_id).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        )}</Field>
        <DateField name="date" label="Date" value={f.d} onChange={set('d')} error={s.errors.d} />
      </div>
      <ModeField value={f.mode} onChange={set('mode')} />
      <NoteField value={f.note} onChange={set('note')} />
    </FormShell>
  )
}

/* ---------------------------------------------------------------- purchases */
function PurchaseForm({ record, agencyId, done }: { record?: Purchase; agencyId?: string; done: () => void }) {
  const backend = useBackend()
  const toast = useToast()
  const s = useSubmit(done)
  const agencies = useList<Agency>('agencies', { order: [['name', 'asc']] })
  const images = useList<BillImage>('bill_images', { filters: [{ col: 'purchase_id', op: 'eq', value: record?.id ?? '' }] }, !!record)
  const [f, setF] = useState({
    agency: record?.agency_id ?? agencyId ?? '', newAgency: '', no: record?.bill_no ?? '', d: record?.bill_date ?? todayIST(), total: text(record?.total_amount),
    paid: record?.bill_payment_amount ? text(record.bill_payment_amount) : '', mode: (record?.bill_payment_mode ?? '') as string, due: record?.due_date ?? '', note: record?.note ?? '',
  })
  const set = (k: keyof typeof f) => (v: string) => setF((x) => ({ ...x, [k]: v }))
  const [dueTouched, setDueTouched] = useState(!!record)
  const [photos, setPhotos] = useState<{ blob: Blob; url: string }[]>([])
  const [photoError, setPhotoError] = useState<string | null>(null)
  const [reading, setReading] = useState(false)
  const photosRef = useRef(photos)
  photosRef.current = photos
  useEffect(() => () => photosRef.current.forEach((p) => URL.revokeObjectURL(p.url)), [])

  // Suggest the due date from the agency's payment terms until the user sets one.
  const terms = agencies.data?.find((a) => a.id === f.agency)?.payment_terms_days
  const due = !dueTouched && terms != null && f.d ? addDays(f.d, terms) : f.due

  const total = toPaise(f.total), paid = f.paid.trim() ? toPaise(f.paid) : 0
  const otherPaid = record ? Math.round((record.paid_amount - record.bill_payment_amount) * 100) : 0

  const addPhotos = async (files: FileList | null) => {
    setPhotoError(null)
    setReading(true)
    for (const file of Array.from(files ?? [])) {
      try {
        const blob = await compressImage(file)
        setPhotos((p) => [...p, { blob, url: URL.createObjectURL(blob) }])
      } catch (e) { setPhotoError((e as Error).message) }
    }
    setReading(false)
  }

  const save = async () => {
    let agency = f.agency
    if (agency === 'new') {
      agency = await backend.insert('agencies', { name: f.newAgency.trim() })
      setF((x) => ({ ...x, agency, newAgency: '' })) // a retry must not create it twice
    }
    const id = await backend.rpc<string>('save_purchase', {
      p_agency_id: agency, p_bill_no: blank(f.no), p_bill_date: f.d, p_total_amount: fromPaise(total!), p_amount_paid: fromPaise(paid!),
      p_payment_mode: paid ? f.mode : null, p_due_date: due || null, p_note: blank(f.note), p_id: record?.id ?? null,
    })
    let failed = 0
    for (const { blob } of photos) {
      const path = `${id}/${crypto.randomUUID()}.jpg`
      try {
        await backend.uploadImage(path, blob)
        try { await backend.insert('bill_images', { purchase_id: id, storage_path: path, size_bytes: blob.size }) }
        catch (e) { await backend.removeImages([path]); throw e }
      } catch { failed++ }
    }
    toast(failed ? `Bill saved, but ${failed} photo${failed > 1 ? 's' : ''} did not upload. Edit the bill to add again.` : 'Bill saved')
  }

  return (
    <FormShell {...s} busy={s.busy || reading} done={done} onSubmit={s.submit(
      () => ({
        agency: !f.agency ? 'Choose an agency.' : undefined, newAgency: f.agency === 'new' && !f.newAgency.trim() ? 'Enter the agency name.' : undefined,
        d: dateError(f.d), total: amountError(f.total),
        paid: paid === null ? 'Enter an amount, or leave this empty.' : total !== null && paid > total ? 'Amount paid cannot be more than the bill.' : undefined,
        mode: paid && !f.mode ? 'Choose how it was paid.' : undefined,
        due: due && due < f.d ? 'The due date cannot be before the bill date.' : undefined,
      }), save, '')}>
      <Field label="Agency" error={s.errors.agency}>{(p) => (
        <select {...p} name="agency" className="field" value={f.agency} onChange={(e) => set('agency')(e.target.value)}>
          <option value="">Choose</option>
          {agencies.data?.filter((a) => a.is_active || a.id === f.agency).map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
          <option value="new">Add a new agency</option>
        </select>
      )}</Field>
      {f.agency === 'new' && <div className="appear"><TextField name="new-agency" label="New agency name" value={f.newAgency} onChange={set('newAgency')} error={s.errors.newAgency} /></div>}
      <div className="grid grid-cols-2 gap-3">
        <TextField name="bill-no" label="Bill number" optional value={f.no} onChange={set('no')} />
        <DateField name="bill-date" label="Bill date" value={f.d} onChange={set('d')} error={s.errors.d} />
        <MoneyField name="total" label="Bill amount" value={f.total} onChange={set('total')} error={s.errors.total} />
        <MoneyField name="paid" label="Paid with bill" optional value={f.paid} onChange={set('paid')} error={s.errors.paid} />
      </div>
      {!!paid && <div className="appear"><ModeField value={f.mode} onChange={set('mode')} error={s.errors.mode} /></div>}
      {total !== null && paid !== null && (
        <p className="flex justify-between gap-3 rounded-input bg-paper-2 px-4 py-3" aria-live="polite">
          <span>Outstanding on this bill{otherPaid > 0 && <span className="text-muted"> after {money(fromPaise(otherPaid))} paid later</span>}</span>
          <b>{money(fromPaise(Math.max(0, total - paid - otherPaid)))}</b>
        </p>
      )}
      <DateField name="due" label="Payment due date" optional value={due} onChange={(v) => { setDueTouched(true); set('due')(v) }} error={s.errors.due} hint={!dueTouched && due ? `Set from this agency's ${terms}-day terms.` : undefined} />
      <div>
        <div className="mb-1 text-sm font-medium text-ink-2">Bill photos <span className="font-normal text-muted">(optional)</span></div>
        <div className="flex flex-wrap gap-2">
          {photos.map((p, i) => (
            <div key={p.url} className="relative">
              <img src={p.url} alt={`New bill photo ${i + 1}`} width={80} height={80} className="size-20 rounded-input object-cover" />
              <IconButton label={`Remove photo ${i + 1}`} className="absolute -top-2 -right-2 bg-surface shadow-card" onClick={() => { URL.revokeObjectURL(p.url); setPhotos((x) => x.filter((y) => y !== p)) }}><Trash2 size={16} /></IconButton>
            </div>
          ))}
          <label className="relative inline-flex min-h-20 cursor-pointer items-center gap-2 rounded-input border border-dashed border-muted px-4 hover:bg-paper-2 has-focus-visible:outline-2 has-focus-visible:outline-accent">
            <ImagePlus size={20} aria-hidden />{reading ? 'Preparing photo' : 'Add photo'}
            <input type="file" accept="image/*" multiple disabled={reading} className="absolute inset-0 cursor-pointer opacity-0" onChange={(e) => { void addPhotos(e.target.files).finally(() => { e.target.value = '' }) }} />
          </label>
        </div>
        {photoError && <p role="alert" className="mt-1 text-sm text-error">{photoError}</p>}
        {!!images.data?.length && <p className="mt-1 text-sm text-muted">{images.data.length} already saved. Open them from the purchase list.</p>}
      </div>
      <NoteField value={f.note} onChange={set('note')} />
    </FormShell>
  )
}

/* ----------------------------------------------------------------- payments */
function PaymentForm({ record, agencyId, purchaseId, done }: { record?: Payment; agencyId?: string; purchaseId?: string; done: () => void }) {
  const backend = useBackend()
  const s = useSubmit(done)
  const agencies = useList<AgencyBalance>('v_agency_balances', { order: [['name', 'asc']] })
  const [f, setF] = useState({ agency: record?.agency_id ?? agencyId ?? '', bill: record?.purchase_id ?? purchaseId ?? '', d: record?.payment_date ?? todayIST(), amount: text(record?.amount), mode: record?.payment_mode ?? 'cash', ref: record?.reference_no ?? '', note: record?.note ?? '' })
  const set = (k: keyof typeof f) => (v: string) => setF((x) => ({ ...x, [k]: v }))
  const bills = useList<Purchase>('v_purchases', { filters: [{ col: 'agency_id', op: 'eq', value: f.agency }], order: [['bill_date', 'asc']] }, !!f.agency)
  const open = bills.data?.filter((b) => b.agency_id === f.agency && (b.outstanding_amount > 0 || b.id === f.bill)) ?? []

  const agency = agencies.data?.find((a) => a.agency_id === f.agency)
  const own = (same: boolean) => (record && same ? Math.round(record.amount * 100) : 0)
  const owed = agency ? Math.round(agency.outstanding * 100) + own(agency.agency_id === record?.agency_id) : null
  const bill = open.find((b) => b.id === f.bill)
  const billLeft = bill ? Math.round(bill.outstanding_amount * 100) + own(bill.id === record?.purchase_id) : null
  // Full payment follows the outstanding, also when the bill or agency is changed afterwards.
  const [full, setFull] = useState(false)
  const target = billLeft ?? (owed === null || (f.bill && !bill) ? null : Math.max(owed, 0))
  const typed = full && target !== null ? text(fromPaise(target)) : f.amount
  const amount = toPaise(typed)
  const after = target !== null && amount ? Math.max(0, target - amount) : null
  const setAmount = (v: string) => { setFull(false); set('amount')(v) }

  return (
    <FormShell {...s} done={done} onSubmit={s.submit(
      () => ({
        agency: f.agency ? undefined : 'Choose an agency.', d: dateError(f.d),
        amount: amountError(typed) ?? (billLeft !== null && amount! > billLeft ? `Only ${money(fromPaise(billLeft))} is due on this bill.` : undefined),
      }),
      () => {
        const row = { agency_id: f.agency, purchase_id: f.bill || null, payment_date: f.d, amount: fromPaise(amount!), payment_mode: f.mode, reference_no: blank(f.ref), note: blank(f.note) }
        return record ? backend.update('agency_payments', record.id, row) : backend.insert('agency_payments', row)
      }, bill && after === 0 ? `Payment saved. ${capital(billName(bill))} is fully paid` : 'Payment saved')}>
      <Field label="Agency" error={s.errors.agency} hint={owed !== null ? `Total outstanding: ${money(fromPaise(owed))}` : undefined}>{(p) => (
        <select {...p} name="agency" className="field" value={f.agency} onChange={(e) => setF((x) => ({ ...x, agency: e.target.value, bill: '' }))}>
          <option value="">Choose</option>
          {agencies.data?.filter((a) => a.is_active || a.agency_id === f.agency).map((a) => <option key={a.agency_id} value={a.agency_id}>{a.name}</option>)}
        </select>
      )}</Field>
      <Field label="Use this payment for">{(p) => (
        <select {...p} name="bill" className="field" value={f.bill} disabled={!f.agency} onChange={(e) => set('bill')(e.target.value)}>
          <option value="">Oldest dues first</option>
          {open.map((b) => <option key={b.id} value={b.id}>{b.bill_no ? `Bill ${b.bill_no}, ${date(b.bill_date)}` : capital(billName(b))}, due {money(b.outstanding_amount)}</option>)}
        </select>
      )}</Field>
      {target !== null && (target > 0 ? (
        <div className="appear rounded-input border border-rule bg-paper-2 p-4">
          <div className="text-sm text-ink-2">{bill ? `Outstanding on ${billName(bill)}` : 'Outstanding to this agency'}</div>
          <div className={cx('font-display text-3xl leading-tight font-bold', DUE[bill?.payment_status === 'partially_paid' ? 'partially_paid' : 'pending'].text)}>{money(fromPaise(target))}</div>
          <div className="mt-3 grid grid-cols-2 gap-2" role="group" aria-label="How much to pay">
            <Button variant={full ? 'primary' : 'outline'} aria-pressed={full} className="px-2" onClick={() => setFull(true)}>{full && <CircleCheck size={18} aria-hidden />}Full payment</Button>
            <Button variant={full ? 'outline' : 'primary'} aria-pressed={!full} className="px-2" onClick={() => { if (full) setAmount(''); requestAnimationFrame(() => s.form.current?.querySelector<HTMLElement>('[name=amount]')?.focus()) }}>{!full && <CircleCheck size={18} aria-hidden />}Part payment</Button>
          </div>
        </div>
      ) : <div><StatusTag status="paid" label={bill ? 'Fully paid' : 'No outstanding'} /></div>)}
      <div className="grid grid-cols-2 gap-3">
        <MoneyField name="amount" label="Amount" value={typed} onChange={setAmount} error={s.errors.amount} />
        <DateField name="date" label="Payment date" value={f.d} onChange={set('d')} error={s.errors.d} />
      </div>
      {target !== null && target > 0 && after !== null && amount! <= target && <p className="flex flex-wrap items-center justify-between gap-2" aria-live="polite"><span>Left after this payment <b className="tabular-nums">{money(fromPaise(after))}</b></span><StatusTag status={after ? 'partially_paid' : 'paid'} label={after ? undefined : 'Fully paid'} /></p>}
      {!f.bill && owed !== null && amount !== null && amount > Math.max(owed, 0) && <p className="rounded-input bg-warn-soft px-4 py-3 text-warn">This is {money(fromPaise(amount - Math.max(owed, 0)))} more than the outstanding. The extra will be kept as an advance.</p>}
      <ModeField value={f.mode} onChange={set('mode')} />
      <TextField name="reference" label="Reference number" optional value={f.ref} onChange={set('ref')} />
      <NoteField value={f.note} onChange={set('note')} />
    </FormShell>
  )
}

/* ----------------------------------------------------------------- agencies */
function AgencyForm({ record, done }: { record?: Agency; done: () => void }) {
  const backend = useBackend()
  const s = useSubmit(done)
  const [f, setF] = useState({
    name: record?.name ?? '', person: record?.contact_person ?? '', mobile: record?.mobile ?? '', address: record?.address ?? '', terms: text(record?.payment_terms_days),
    opening: record?.opening_balance ? text(Math.abs(record.opening_balance)) : '', side: (record?.opening_balance ?? 0) < 0 ? 'advance' : 'owed', openingDate: record?.opening_balance_date ?? todayIST(), active: record?.is_active ?? true,
  })
  const set = (k: keyof typeof f) => (v: string) => setF((x) => ({ ...x, [k]: v }))
  const opening = f.opening.trim() ? toPaise(f.opening) : 0
  return (
    <FormShell {...s} done={done} onSubmit={s.submit(
      () => ({
        name: f.name.trim() ? undefined : 'Enter the agency name.',
        mobile: f.mobile.trim() && !/^\+?[\d\s-]{10,16}$/.test(f.mobile.trim()) ? 'Enter a 10-digit mobile number.' : undefined,
        terms: f.terms.trim() && !(/^\d{1,3}$/.test(f.terms.trim()) && Number(f.terms) <= 365) ? 'Enter days from 0 to 365.' : undefined,
        opening: opening === null ? 'Enter an amount, or leave this empty.' : undefined, openingDate: dateError(f.openingDate),
      }),
      () => {
        const row = {
          name: f.name.trim(), contact_person: blank(f.person), mobile: blank(f.mobile), address: blank(f.address), payment_terms_days: f.terms.trim() ? Number(f.terms) : null,
          opening_balance: fromPaise(opening!) * (f.side === 'advance' && opening ? -1 : 1), opening_balance_date: f.openingDate, is_active: f.active,
        }
        return record ? backend.update('agencies', record.id, row) : backend.insert('agencies', row)
      }, 'Agency saved')}>
      <TextField name="name" label="Agency name" value={f.name} onChange={set('name')} error={s.errors.name} />
      <div className="grid grid-cols-2 gap-3">
        <TextField name="person" label="Contact person" optional value={f.person} onChange={set('person')} />
        <TextField name="mobile" label="Mobile" optional inputMode="tel" value={f.mobile} onChange={set('mobile')} error={s.errors.mobile} />
      </div>
      <Field label="Address" optional>{(p) => <textarea {...p} name="address" rows={2} className="field" value={f.address} onChange={(e) => set('address')(e.target.value)} />}</Field>
      <TextField name="terms" label="Payment terms in days" optional inputMode="numeric" value={f.terms} onChange={set('terms')} error={s.errors.terms} hint="Used to suggest the due date on new bills." />
      <div className="grid grid-cols-2 gap-3">
        <MoneyField name="opening" label="Opening balance" optional value={f.opening} onChange={set('opening')} error={s.errors.opening} />
        <Field label="This amount is">{(p) => <select {...p} name="side" className="field" value={f.side} onChange={(e) => set('side')(e.target.value)}><option value="owed">Owed by the shop</option><option value="advance">Paid in advance</option></select>}</Field>
      </div>
      {!!opening && <DateField name="opening-date" label="Balance as on" value={f.openingDate} onChange={set('openingDate')} error={s.errors.openingDate} />}
      {record && (
        <label className="flex min-h-11 items-center gap-3"><input type="checkbox" name="active" className="size-5 accent-accent" checked={f.active} onChange={(e) => setF((x) => ({ ...x, active: e.target.checked }))} />Show this agency when adding bills and payments</label>
      )}
    </FormShell>
  )
}

/* ----------------------------------------------------------------- patients */
const emptyMedicine = (): Medicine => ({ name: '', dosage: '', times: [], food: '' })
/** Rows left completely empty are ignored. */
const filled = (list: Medicine[]) => list.filter((m) => m.name.trim() || m.dosage.trim() || m.times.length || m.food).map((m) => ({ ...m, name: m.name.trim(), dosage: m.dosage.trim() }))
const medicineError = (list: Medicine[]) => (filled(list).some((m) => !m.name) ? 'Enter the medicine name, or remove that medicine.' : undefined)

function MedicinesField({ value, onChange, error }: { value: Medicine[]; onChange: (v: Medicine[]) => void; error?: string }) {
  const change = (i: number, part: Partial<Medicine>) => onChange(value.map((m, j) => (j === i ? { ...m, ...part } : m)))
  return (
    <fieldset className="min-w-0 space-y-3 border-0 p-0">
      <legend className="mb-1 p-0 text-sm font-medium text-ink-2">Medicines given <span className="font-normal text-muted">(optional)</span></legend>
      {value.map((m, i) => (
        <div key={i} role="group" aria-label={`Medicine ${i + 1}`} className="space-y-3 rounded-input border border-rule bg-paper-2 p-3">
          <div className="flex items-end gap-1">
            <div className="flex-1"><Field label="Medicine name" error={error && !m.name.trim() && filled([m]).length ? error : undefined}>{(p) => <input {...p} name={`medicine-${i}`} autoComplete="off" className="field" value={m.name} onChange={(e) => change(i, { name: e.target.value })} />}</Field></div>
            {(value.length > 1 || filled([m]).length > 0) && <IconButton label={`Remove medicine ${i + 1}`} onClick={() => onChange(value.length > 1 ? value.filter((_, j) => j !== i) : [emptyMedicine()])}><Trash2 size={18} /></IconButton>}
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Dosage">{(p) => <input {...p} name={`dosage-${i}`} autoComplete="off" placeholder="1 tablet, 5 ml" className="field" value={m.dosage} onChange={(e) => change(i, { dosage: e.target.value })} />}</Field>
            <Field label="Food">{(p) => <select {...p} name={`food-${i}`} className="field" value={m.food} onChange={(e) => change(i, { food: e.target.value })}>{FOOD.map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select>}</Field>
          </div>
          <div role="group" aria-label="When to take" className="grid grid-cols-2 gap-2 min-[26rem]:grid-cols-4">
            {TIMES.map(([k, n]) => (
              <label key={k} className="relative flex min-h-11 cursor-pointer items-center justify-center rounded-input border border-rule bg-surface transition-colors duration-[180ms] text-sm has-checked:border-accent has-checked:bg-accent has-checked:font-medium has-checked:text-accent-ink has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent">
                <input type="checkbox" checked={m.times.includes(k)} onChange={(e) => change(i, { times: e.target.checked ? [...m.times, k] : m.times.filter((t) => t !== k) })} className="absolute inset-0 cursor-pointer opacity-0" />{n}
              </label>
            ))}
          </div>
        </div>
      ))}
      <Button onClick={() => onChange([...value, emptyMedicine()])}><Plus size={18} aria-hidden />Add another medicine</Button>
    </fieldset>
  )
}

/** A new patient is saved with the first visit. Later visits are added from the patient's page. */
function PatientForm({ record, done }: { record?: Patient; done: () => void }) {
  const backend = useBackend()
  const s = useSubmit(done)
  const [f, setF] = useState({ name: record?.name ?? '', age: text(record?.age), mobile: record?.mobile ?? '', conditions: record?.conditions ?? '', d: todayIST(), note: '' })
  const [medicines, setMedicines] = useState([emptyMedicine()])
  const set = (k: keyof typeof f) => (v: string) => setF((x) => ({ ...x, [k]: v }))
  return (
    <FormShell {...s} done={done} onSubmit={s.submit(
      () => ({
        name: f.name.trim() ? undefined : 'Enter the patient name.',
        age: f.age.trim() && !(/^\d{1,3}$/.test(f.age.trim()) && Number(f.age) <= 120) ? 'Enter an age from 0 to 120.' : undefined,
        mobile: f.mobile.trim() && !/^\+?[\d\s-]{10,16}$/.test(f.mobile.trim()) ? 'Enter a 10-digit mobile number.' : undefined,
        ...(record ? {} : { d: dateError(f.d), medicines: medicineError(medicines) }),
      }),
      () => {
        const name = f.name.trim(), age = f.age.trim() ? Number(f.age) : null, mobile = blank(f.mobile), conditions = blank(f.conditions)
        return record ? backend.update('patients', record.id, { name, age, mobile, conditions })
          : backend.rpc('add_patient', { p_name: name, p_age: age, p_mobile: mobile, p_conditions: conditions, p_visit_date: f.d, p_medicines: filled(medicines), p_note: blank(f.note) })
      }, 'Patient saved')}>
      <TextField name="name" label="Patient name" value={f.name} onChange={set('name')} error={s.errors.name} />
      <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,2fr)] gap-3">
        <TextField name="age" label="Age" inputMode="numeric" value={f.age} onChange={set('age')} error={s.errors.age} />
        <TextField name="mobile" label="Contact number" optional inputMode="tel" value={f.mobile} onChange={set('mobile')} error={s.errors.mobile} />
      </div>
      <Field label="Existing diseases or conditions" optional>{(p) => <textarea {...p} name="conditions" rows={2} className="field" value={f.conditions} onChange={(e) => set('conditions')(e.target.value)} />}</Field>
      {!record && <>
        <DateField name="date" label="Visit or purchase date" value={f.d} onChange={set('d')} error={s.errors.d} />
        <MedicinesField value={medicines} onChange={setMedicines} error={s.errors.medicines} />
        <NoteField value={f.note} onChange={set('note')} />
      </>}
    </FormShell>
  )
}

function VisitForm({ record, patientId, done }: { record?: Visit; patientId: string; done: () => void }) {
  const backend = useBackend()
  const s = useSubmit(done)
  const [f, setF] = useState({ d: record?.visit_date ?? todayIST(), note: record?.note ?? '' })
  const [medicines, setMedicines] = useState(record?.medicines.length ? record.medicines : [emptyMedicine()])
  return (
    <FormShell {...s} done={done} onSubmit={s.submit(
      () => ({ d: dateError(f.d), medicines: medicineError(medicines) }),
      () => {
        const row = { patient_id: patientId, visit_date: f.d, medicines: filled(medicines), note: blank(f.note) }
        return record ? backend.update('patient_visits', record.id, row) : backend.insert('patient_visits', row)
      }, 'Visit saved')}>
      <DateField name="date" label="Visit or purchase date" value={f.d} onChange={(d) => setF({ ...f, d })} error={s.errors.d} />
      <MedicinesField value={medicines} onChange={setMedicines} error={s.errors.medicines} />
      <NoteField value={f.note} onChange={(note) => setF({ ...f, note })} />
    </FormShell>
  )
}

/* ------------------------------------------------------------------- udhar */
const RETURNS = [['same', 'Same amount'], ['interest', 'With interest'], ['fixed', 'Fixed amount']] as const
function UdharForm({ record, done }: { record?: Udhar; done: () => void }) {
  const backend = useBackend()
  const s = useSubmit(done)
  const [f, setF] = useState({
    name: record?.person_name ?? '', mobile: record?.mobile ?? '', amount: text(record?.amount), d: record?.given_date ?? todayIST(), months: record ? text(record.months) : '1',
    type: record?.return_type ?? 'same', rate: text(record?.interest_rate), per: record?.rate_per ?? 'month', back: text(record?.return_amount), mode: record?.payment_mode ?? 'cash', note: record?.note ?? '',
  })
  const set = (k: keyof typeof f) => (v: string) => setF((x) => ({ ...x, [k]: v }))
  const amount = toPaise(f.amount), rate = toPaise(f.rate), back = toPaise(f.back)
  const months = /^\d{1,3}$/.test(f.months.trim()) && Number(f.months) >= 1 && Number(f.months) <= 120 ? Number(f.months) : null
  const total = !amount ? null : f.type === 'same' ? amount : f.type === 'fixed' ? (back !== null && back >= amount ? back : null) : rate && months ? amount + interest(amount, rate, f.per, months) : null
  const extra = total !== null ? total - amount! : 0
  const monthly = extra && months ? Number(((extra / amount! / months) * 100).toFixed(2)) : 0
  const received = record ? Math.round(record.received * 100) : 0

  return (
    <FormShell {...s} done={done} onSubmit={s.submit(
      () => ({
        name: f.name.trim() ? undefined : 'Enter the person’s name.',
        mobile: f.mobile.trim() && !/^\+?[\d\s-]{10,16}$/.test(f.mobile.trim()) ? 'Enter a 10-digit mobile number.' : undefined,
        amount: amountError(f.amount), d: dateError(f.d),
        months: !f.months.trim() ? (f.type === 'interest' ? 'Enter the number of months, to work out the interest.' : undefined) : months ? undefined : 'Enter months from 1 to 120.',
        rate: f.type !== 'interest' ? undefined : !rate || rate > 10_000 ? 'Enter a rate up to 100, for example 2 or 1.5.' : undefined,
        back: f.type !== 'fixed' ? undefined : amountError(f.back) ?? (amount && back! < amount ? 'This is less than the amount given.' : undefined),
      }),
      () => {
        const row = {
          person_name: f.name.trim(), mobile: blank(f.mobile), amount: fromPaise(amount!), given_date: f.d, months, return_type: f.type,
          interest_rate: f.type === 'interest' ? rate! / 100 : null, rate_per: f.type === 'interest' ? f.per : null, return_amount: f.type === 'fixed' ? fromPaise(back!) : null,
          payment_mode: f.mode, note: blank(f.note),
        }
        return record ? backend.update('udhar', record.id, row) : backend.insert('udhar', row)
      }, 'Udhar saved')}>
      <div className="grid grid-cols-2 gap-3">
        <TextField name="name" label="Given to" value={f.name} onChange={set('name')} error={s.errors.name} />
        <TextField name="mobile" label="Mobile" optional inputMode="tel" value={f.mobile} onChange={set('mobile')} error={s.errors.mobile} />
      </div>
      <MoneyField name="amount" big label="Amount given" value={f.amount} onChange={set('amount')} error={s.errors.amount} />
      <div className="grid grid-cols-2 gap-3">
        <DateField name="date" label="Given on" value={f.d} onChange={set('d')} error={s.errors.d} />
        <TextField name="months" label="Months" optional={f.type !== 'interest'} inputMode="numeric" value={f.months} onChange={set('months')} error={s.errors.months} />
      </div>
      <ChoiceField name="return" label="What will come back" options={RETURNS} value={f.type} onChange={set('type')} />
      {f.type === 'interest' && (
        <div className="appear grid grid-cols-2 gap-3">
          <Field label="Interest rate" error={s.errors.rate}>{(p) => <div className="relative"><input {...p} name="rate" inputMode="decimal" autoComplete="off" className="field pr-9" value={f.rate} onChange={(e) => set('rate')(e.target.value)} /><span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-muted" aria-hidden>%</span></div>}</Field>
          <Field label="Rate is for">{(p) => <select {...p} name="per" className="field" value={f.per} onChange={(e) => set('per')(e.target.value)}><option value="month">Each month</option><option value="year">Each year</option></select>}</Field>
        </div>
      )}
      {f.type === 'fixed' && <div className="appear"><MoneyField name="back" label="Total amount to get back" value={f.back} onChange={set('back')} error={amount && back !== null && back >= amount ? undefined : s.errors.back} /></div>}
      <div aria-live="polite">{total !== null && (
        <dl className="appear m-0 rounded-input border border-rule bg-paper-2 p-4 tabular-nums">
          {extra > 0 && <div className="mb-1 flex justify-between gap-3"><dt className="text-ink-2">{f.type === 'interest' ? 'Interest' : 'Extra'}{monthly > 0 && <span className="text-muted"> ({monthly}% a month)</span>}</dt><dd className="m-0">+ {money(fromPaise(extra))}</dd></div>}
          <div className="flex items-baseline justify-between gap-3"><dt className="font-semibold">You get back</dt><dd className="m-0 font-display text-2xl leading-tight font-bold">{money(fromPaise(total))}</dd></div>
          {months && f.d && <div className="mt-1 text-sm text-muted"><dt className="inline">Due on </dt><dd className="m-0 inline">{date(addMonths(f.d, months))}</dd></div>}
          {received > 0 && <div className="mt-1 text-sm text-muted"><dt className="inline">Already received </dt><dd className="m-0 inline">{money(fromPaise(received))}</dd></div>}
        </dl>
      )}</div>
      <ModeField value={f.mode} onChange={set('mode')} />
      <NoteField value={f.note} onChange={set('note')} />
    </FormShell>
  )
}

function RepaymentForm({ record, udhar, done }: { record?: Repayment; udhar: Udhar; done: () => void }) {
  const backend = useBackend()
  const s = useSubmit(done)
  const left = Math.round(udhar.remaining * 100) + Math.round((record?.amount ?? 0) * 100)
  const [f, setF] = useState({ amount: text(record?.amount), d: record?.paid_date ?? todayIST(), mode: record?.payment_mode ?? 'cash', note: record?.note ?? '' })
  const set = (k: keyof typeof f) => (v: string) => setF((x) => ({ ...x, [k]: v }))
  const amount = toPaise(f.amount), after = amount ? left - amount : null
  return (
    <FormShell {...s} done={done} onSubmit={s.submit(
      () => ({
        amount: amountError(f.amount) ?? (after! < 0 ? `Only ${money(fromPaise(left))} is still to come.` : undefined),
        d: dateError(f.d) ?? (f.d < udhar.given_date ? `The udhar was given on ${date(udhar.given_date)}.` : undefined),
      }),
      () => {
        const row = { udhar_id: udhar.id, paid_date: f.d, amount: fromPaise(amount!), payment_mode: f.mode, note: blank(f.note) }
        return record ? backend.update('udhar_repayments', record.id, row) : backend.insert('udhar_repayments', row)
      }, after === 0 ? `All money from ${udhar.person_name} is received` : 'Money received is saved')}>
      <div className="flex flex-wrap items-end justify-between gap-3 rounded-input border border-rule bg-paper-2 p-4">
        <div><div className="text-sm text-ink-2">Still to get from {udhar.person_name}</div><div className="font-display text-3xl leading-tight font-bold">{money(fromPaise(left))}</div></div>
        <Button onClick={() => set('amount')(text(fromPaise(left)))}>Full amount</Button>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <MoneyField name="amount" label="Amount received" value={f.amount} onChange={set('amount')} error={s.errors.amount} />
        <DateField name="date" label="Received on" value={f.d} onChange={set('d')} error={s.errors.d} />
      </div>
      {after !== null && after >= 0 && <p aria-live="polite">Left after this <b className="tabular-nums">{money(fromPaise(after))}</b></p>}
      <ModeField value={f.mode} onChange={set('mode')} />
      <NoteField value={f.note} onChange={set('note')} />
    </FormShell>
  )
}
