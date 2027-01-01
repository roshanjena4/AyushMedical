import { CircleCheck, Download, Moon, Plus, Sun } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useToast } from '@/components/feedback'
import { InstallButton } from '@/components/install'
import { Button, cx, ErrorBox, Field, PageHead } from '@/components/ui'
import { LIVE_TABLES } from '@/lib/backend'
import { download } from '@/lib/csv'
import { useAction, useBackend, useList } from '@/lib/data'
import { friendlyError } from '@/lib/errors'
import { todayIST } from '@/lib/format'
import { setTheme, useTheme } from '@/lib/theme'
import type { Category, ShopSettings } from '@/lib/types'

export default function SettingsPage({ email, onSignOut }: { email: string; onSignOut: () => void }) {
  const shop = useList<ShopSettings>('shop_settings')
  return (
    <>
      <PageHead title="Settings" note={`Logged in as ${email}`}><Button onClick={onSignOut}>Log out</Button></PageHead>
      <div className="gap-5 space-y-5 md:columns-2 md:space-y-0 *:mb-5 *:break-inside-avoid">
        <Appearance />
        <InstallButton />
        {shop.error ? <ErrorBox onRetry={() => void shop.refetch()}>{friendlyError(shop.error)}</ErrorBox> : shop.data?.[0] && <ShopForm shop={shop.data[0]} />}
        <Categories />
        <Backup />
        <Password />
      </div>
    </>
  )
}

function Appearance() {
  const theme = useTheme()
  return (
    <section className="card p-5"><h2>Theme</h2><p className="mt-1 mb-3 text-muted">Dark is easier on the eyes at night. Saved on this device only.</p>
      <div className="grid grid-cols-2 gap-2" role="group" aria-label="Theme">
        {([['light', 'Light', Sun], ['dark', 'Dark', Moon]] as const).map(([k, label, Icon]) => (
          <button key={k} type="button" aria-pressed={theme === k} onClick={(e) => setTheme(k, e.currentTarget)} className={cx('flex min-h-14 items-center gap-3 rounded-input border px-4 font-semibold', theme === k ? 'border-accent bg-accent-soft text-accent-deep' : 'border-rule bg-surface hover:bg-paper-2')}><Icon size={20} aria-hidden /><span className="flex-1 text-left">{label}</span>{theme === k && <CircleCheck size={18} aria-hidden />}</button>
        ))}
      </div>
    </section>
  )
}

function ShopForm({ shop }: { shop: ShopSettings }) {
  const backend = useBackend(), { busy, run } = useAction()
  const [f, setF] = useState({ shop_name: shop.shop_name, mobile: shop.mobile ?? '', address: shop.address ?? '' })
  const [error, setError] = useState<string | null>(null)
  const save = async (e: FormEvent) => {
    e.preventDefault()
    if (!f.shop_name.trim()) return setError('Enter the shop name.')
    setError(await run(() => backend.update('shop_settings', true, { shop_name: f.shop_name.trim(), mobile: f.mobile.trim() || null, address: f.address.trim() || null }), 'Shop details saved'))
  }
  return (
    <section className="card p-5"><h2 className="mb-3">Shop details</h2>
      <form className="space-y-4" onSubmit={(e) => void save(e)} noValidate>
        <Field label="Shop name">{(p) => <input {...p} name="shop" className="field" value={f.shop_name} onChange={(e) => setF({ ...f, shop_name: e.target.value })} />}</Field>
        <Field label="Mobile" optional>{(p) => <input {...p} name="mobile" inputMode="tel" autoComplete="tel" className="field" value={f.mobile} onChange={(e) => setF({ ...f, mobile: e.target.value })} />}</Field>
        <Field label="Address" optional>{(p) => <textarea {...p} name="address" rows={2} className="field" value={f.address} onChange={(e) => setF({ ...f, address: e.target.value })} />}</Field>
        {error && <ErrorBox>{error}</ErrorBox>}
        <Button type="submit" busy={busy}>Save shop details</Button>
      </form>
    </section>
  )
}

function Categories() {
  const backend = useBackend(), toast = useToast(), { busy, run } = useAction()
  const cats = useList<Category>('expense_categories', { order: [['sort_order', 'asc'], ['name', 'asc']] })
  const [name, setName] = useState('')
  const [error, setError] = useState<string | null>(null)
  const add = async (e: FormEvent) => {
    e.preventDefault()
    if (!name.trim()) return setError('Enter a category name.')
    const failed = await run(() => backend.insert('expense_categories', { name: name.trim(), sort_order: 100 }), 'Category added')
    setError(failed)
    if (!failed) setName('')
  }
  const toggle = async (c: Category) => { const failed = await run(() => backend.update('expense_categories', c.id, { is_active: !c.is_active })); if (failed) toast(failed) }
  return (
    <section className="card p-5"><h2>Expense categories</h2><p className="mt-1 mb-2 text-muted">Untick a category to hide it from new expenses. Old entries keep it.</p>
      <ul className="m-0 grid list-none gap-x-6 p-0 sm:grid-cols-2">{cats.data?.map((c) => <li key={c.id}><label className="flex min-h-11 cursor-pointer items-center gap-3"><input type="checkbox" className="size-5 accent-accent" checked={c.is_active} disabled={busy} onChange={() => void toggle(c)} />{c.name}</label></li>)}</ul>
      <form className="mt-2 flex items-start gap-2" onSubmit={(e) => void add(e)} noValidate>
        <div className="flex-1"><input aria-label="New category name" aria-invalid={!!error} name="category" className="field" placeholder="New category" value={name} onChange={(e) => setName(e.target.value)} />{error && <p role="alert" className="mt-1 text-sm text-error">{error}</p>}</div>
        <Button type="submit" disabled={busy}><Plus size={18} aria-hidden />Add</Button>
      </form>
    </section>
  )
}

function Backup() {
  const backend = useBackend(), { busy, run } = useAction()
  const [error, setError] = useState<string | null>(null)
  const save = async () => setError(await run(async () => {
    const tables = await Promise.all(LIVE_TABLES.map(async (t) => [t, await backend.list(t, { order: [['id', 'asc']] })] as const))
    download(`ayush-backup-${todayIST()}.json`, JSON.stringify({ app: 'ayush-business-manager', version: 1, created_at: new Date().toISOString(), tables: Object.fromEntries(tables) }, null, 1), 'application/json')
  }, 'Backup downloaded'))
  return (
    <section className="card p-5"><h2>Backup</h2><p className="mt-1 mb-3 text-muted">Downloads all entries as one file. Bill photos are not included. Keep a copy outside this phone or computer.</p>
      <Button busy={busy} onClick={() => void save()}><Download size={18} aria-hidden />Download backup</Button>{error && <div className="mt-3"><ErrorBox>{error}</ErrorBox></div>}
    </section>
  )
}

function Password() {
  const backend = useBackend(), { busy, run } = useAction()
  const [f, setF] = useState({ current: '', next: '', again: '' })
  const [error, setError] = useState<string | null>(null)
  const save = async (e: FormEvent) => {
    e.preventDefault()
    if (!f.current) return setError('Enter your current password.')
    if (f.next.length < 8) return setError('The new password needs at least 8 characters.')
    if (f.next !== f.again) return setError('The two new passwords do not match.')
    const failed = await run(() => backend.changePassword(f.next, f.current), 'Password changed')
    setError(failed)
    if (!failed) setF({ current: '', next: '', again: '' })
  }
  return (
    <section className="card p-5"><h2 className="mb-3">Change password</h2>
      <form className="space-y-4" onSubmit={(e) => void save(e)} noValidate>
        {([['current', 'Current password', 'current-password'], ['next', 'New password', 'new-password'], ['again', 'New password again', 'new-password']] as const).map(([k, label, ac]) => <Field key={k} label={label}>{(p) => <input {...p} name={k} type="password" autoComplete={ac} className="field" value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} />}</Field>)}
        {error && <ErrorBox>{error}</ErrorBox>}
        <Button type="submit" busy={busy}>Change password</Button>
      </form>
    </section>
  )
}
