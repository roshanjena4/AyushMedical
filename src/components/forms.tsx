import { ImagePlus, Trash2 } from 'lucide-react'
import { createContext, useContext, useEffect, useRef, useState, type FormEvent, type ReactNode, type RefObject } from 'react'
import { useAction, useBackend, useList } from '@/lib/data'
import { addDays, date, fromPaise, MODES, money, todayIST, toPaise } from '@/lib/format'
import { compressImage } from '@/lib/image'
import type { Agency, AgencyBalance, BillImage, Category, Expense, PaymentMode, Payment, Purchase, Sale } from '@/lib/types'
import { useToast } from './feedback'
import { Button, Dialog, ErrorBox, Field, IconButton } from './ui'

export type FormRequest =
  | { kind: 'sale'; record?: Sale }
  | { kind: 'expense'; record?: Expense }
  | { kind: 'purchase'; record?: Purchase; agencyId?: string }
  | { kind: 'payment'; record?: Payment; agencyId?: string; purchaseId?: string }
  | { kind: 'agency'; record?: Agency }

const FormContext = createContext<(r: FormRequest) => void>(() => {})
export const useForm = () => useContext(FormContext)
const NAMES = { sale: 'daily sale', expense: 'expense', purchase: 'purchase bill', payment: 'agency payment', agency: 'agency' }

export function FormProvider({ children }: { children: ReactNode }) {
  const [req, setReq] = useState<FormRequest | null>(null)
  const close = () => setReq(null)
  return (
    <FormContext value={setReq}>
      {children}
      <Dialog open={!!req} onClose={close} tone={req?.kind} title={req ? `${req.record ? 'Edit' : 'Add'} ${NAMES[req.kind]}` : ''}>
        {req?.kind === 'sale' && <SaleForm key={req.record?.id} record={req.record} done={close} edit={(record) => setReq({ kind: 'sale', record })} />}
        {req?.kind === 'expense' && <ExpenseForm record={req.record} done={close} />}
        {req?.kind === 'purchase' && <PurchaseForm record={req.record} agencyId={req.agencyId} done={close} />}
        {req?.kind === 'payment' && <PaymentForm record={req.record} agencyId={req.agencyId} purchaseId={req.purchaseId} done={close} />}
        {req?.kind === 'agency' && <AgencyForm record={req.record} done={close} />}
      </Dialog>
    </FormContext>
  )
}

/* ------------------------------------------------------------- shared parts */
type Errors = Record<string, string | undefined>
const blank = (s: string) => s.trim() || null
const text = (n: number | null | undefined) => (n == null ? '' : String(n))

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
function ModeField({ value, onChange, error }: { value: string; onChange: (v: PaymentMode) => void; error?: string }) {
  return (
    <fieldset className="m-0 min-w-0 border-0 p-0">
      <legend className="mb-1 p-0 text-sm font-medium text-ink-2">Payment mode</legend>
      <div className="grid grid-cols-4 gap-2">
        {MODES.map(([v, name]) => (
          <label key={v} className="relative flex min-h-11 cursor-pointer items-center justify-center rounded-input border border-rule bg-surface hover:bg-paper-2 has-checked:border-accent has-checked:bg-accent-soft has-checked:font-medium has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent">
            <input type="radio" name="mode" value={v} checked={value === v} aria-invalid={!!error} onChange={() => onChange(v)} className="absolute inset-0 cursor-pointer opacity-0" />{name}
          </label>
        ))}
      </div>
      {error && <p className="mt-1 text-sm text-error">{error}</p>}
    </fieldset>
  )
}
const amountError = (v: string, { zero = false } = {}) => {
  const p = toPaise(v)
  if (p === null) return 'Enter an amount, for example 1500 or 1500.50.'
  return p === 0 && !zero ? 'The amount must be more than zero.' : undefined
}
const dateError = (d: string) => (!d ? 'Choose a date.' : d > todayIST() ? 'This date is in the future.' : undefined)

/* -------------------------------------------------------------------- sales */
function SaleForm({ record, done, edit }: { record?: Sale; done: () => void; edit: (s: Sale) => void }) {
  const backend = useBackend()
  const s = useSubmit(done)
  const [f, setF] = useState({ d: record?.sale_date ?? todayIST(), total: text(record?.total_amount), cash: text(record?.cash_amount), upi: text(record?.upi_amount), note: record?.note ?? '' })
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
      p_agency_id: agency, p_bill_no: f.no, p_bill_date: f.d, p_total_amount: fromPaise(total!), p_amount_paid: fromPaise(paid!),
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
        no: f.no.trim() ? undefined : 'Enter the bill number.', d: dateError(f.d), total: amountError(f.total),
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
      {f.agency === 'new' && <TextField name="new-agency" label="New agency name" value={f.newAgency} onChange={set('newAgency')} error={s.errors.newAgency} />}
      <div className="grid grid-cols-2 gap-3">
        <TextField name="bill-no" label="Bill number" value={f.no} onChange={set('no')} error={s.errors.no} />
        <DateField name="bill-date" label="Bill date" value={f.d} onChange={set('d')} error={s.errors.d} />
        <MoneyField name="total" label="Bill amount" value={f.total} onChange={set('total')} error={s.errors.total} />
        <MoneyField name="paid" label="Paid with bill" optional value={f.paid} onChange={set('paid')} error={s.errors.paid} />
      </div>
      {!!paid && <ModeField value={f.mode} onChange={set('mode')} error={s.errors.mode} />}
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
  const amount = toPaise(f.amount)

  return (
    <FormShell {...s} done={done} onSubmit={s.submit(
      () => ({
        agency: f.agency ? undefined : 'Choose an agency.', d: dateError(f.d),
        amount: amountError(f.amount) ?? (billLeft !== null && amount! > billLeft ? `Only ${money(fromPaise(billLeft))} is due on this bill.` : undefined),
      }),
      () => {
        const row = { agency_id: f.agency, purchase_id: f.bill || null, payment_date: f.d, amount: fromPaise(amount!), payment_mode: f.mode, reference_no: blank(f.ref), note: blank(f.note) }
        return record ? backend.update('agency_payments', record.id, row) : backend.insert('agency_payments', row)
      }, 'Payment saved')}>
      <Field label="Agency" error={s.errors.agency} hint={owed !== null ? `Outstanding: ${money(fromPaise(owed))}` : undefined}>{(p) => (
        <select {...p} name="agency" className="field" value={f.agency} onChange={(e) => setF((x) => ({ ...x, agency: e.target.value, bill: '' }))}>
          <option value="">Choose</option>
          {agencies.data?.filter((a) => a.is_active || a.agency_id === f.agency).map((a) => <option key={a.agency_id} value={a.agency_id}>{a.name}</option>)}
        </select>
      )}</Field>
      <Field label="Use this payment for">{(p) => (
        <select {...p} name="bill" className="field" value={f.bill} disabled={!f.agency} onChange={(e) => set('bill')(e.target.value)}>
          <option value="">Oldest dues first</option>
          {open.map((b) => <option key={b.id} value={b.id}>Bill {b.bill_no}, {date(b.bill_date)}, due {money(b.outstanding_amount)}</option>)}
        </select>
      )}</Field>
      <div className="grid grid-cols-2 gap-3">
        <MoneyField name="amount" label="Amount" value={f.amount} onChange={set('amount')} error={s.errors.amount} />
        <DateField name="date" label="Payment date" value={f.d} onChange={set('d')} error={s.errors.d} />
      </div>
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
