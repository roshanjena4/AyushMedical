import { BookOpenText, ChartNoAxesColumn, HandCoins, Handshake, House, IndianRupee, LogOut, Menu, Plus, Settings, ShoppingBag, Store, UserRound, Wallet, WifiOff } from 'lucide-react'
import { Fragment, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router'
import { useBackend, useList } from '@/lib/data'
import type { ShopSettings } from '@/lib/types'
import { useForm } from './forms'
import { ToneIcon, type Tone } from './tone'
import { cx, Dialog } from './ui'

const NAV = [
  ['/', 'Dashboard', House], ['/sales', 'Daily sales', IndianRupee], ['/expenses', 'Expenses', Wallet], ['/purchases', 'Purchases', ShoppingBag], ['/payments', 'Payments', HandCoins],
  ['/patients', 'Patients', UserRound], ['/udhar', 'Udhar', Handshake], ['/agencies', 'Agencies', Store], ['/ledger', 'Outstanding', BookOpenText], ['/reports', 'Reports', ChartNoAxesColumn], ['/settings', 'Settings', Settings],
] as const
/** Headings that divide the book: everyday entries, then accounts. */
const SECTIONS: Record<string, string> = { '/sales': 'Daily entries', '/agencies': 'Accounts' }
export const QUICK_ADD: [Exclude<Tone, 'agency'>, string, string][] = [['sale', 'Add sale', 'Today’s total'], ['expense', 'Add expense', 'Rent, electricity'], ['purchase', 'Add purchase', 'Bill from agency'], ['payment', 'Add payment', 'Paid to agency'], ['patient', 'Add patient', 'Details and medicines'], ['udhar', 'Give udhar', 'Money lent']]

const useOnline = () => useSyncExternalStore((cb) => {
  addEventListener('online', cb); addEventListener('offline', cb)
  return () => { removeEventListener('online', cb); removeEventListener('offline', cb) }
}, () => navigator.onLine)

const row = 'flex min-h-11 w-full items-center gap-3 rounded-input px-3 text-left font-medium no-underline transition-colors duration-[120ms] hover:bg-paper-3'

export function Shell({ onSignOut }: { onSignOut: () => void }) {
  const backend = useBackend()
  const openForm = useForm()
  const online = useOnline()
  const { pathname } = useLocation()
  const [sheet, setSheet] = useState<'add' | 'more' | null>(null)
  const shop = useList<ShopSettings>('shop_settings').data?.[0]?.shop_name ?? 'Ayush Ayurvedic'
  const page = NAV.find(([to]) => (to === '/' ? pathname === '/' : pathname.startsWith(to)))?.[1]

  useLayoutEffect(() => { setSheet(null); scrollTo(0, 0) }, [pathname])
  // The open page's tab slides along the spine to the next page.
  const spine = useRef<HTMLElement>(null)
  const [mark, setMark] = useState<number | null>(null)
  useLayoutEffect(() => setMark(spine.current?.querySelector<HTMLElement>('[aria-current="page"]')?.offsetTop ?? null), [pathname])
  useEffect(() => { document.title = page ? `${page}, ${shop}` : shop }, [page, shop])

  const link = ([to, label, Icon]: (typeof NAV)[number]) => (
    <NavLink key={to} to={to} end={to === '/'} className={({ isActive }) => cx(row, isActive ? 'bg-accent font-semibold text-accent-ink hover:bg-accent' : 'text-ink-2')}><Icon size={20} aria-hidden />{label}</NavLink>
  )
  const bookTab = ([to, label, Icon]: (typeof NAV)[number]) => (
    <Fragment key={to}>
      {SECTIONS[to] && <div className="mt-4 mb-1 px-3 text-sm text-forest-muted">{SECTIONS[to]}</div>}
      <NavLink to={to} end={to === '/'} className={({ isActive }) => cx('relative mr-5 flex min-h-11 items-center gap-3 rounded-input px-3 font-medium no-underline transition-colors duration-[220ms]', isActive ? 'text-accent-deep' : 'text-forest-ink hover:bg-forest-2')}><Icon size={20} aria-hidden />{label}</NavLink>
    </Fragment>
  )
  const signOut = <button type="button" className={cx(row, 'text-ink-2')} onClick={onSignOut}><LogOut size={20} aria-hidden />Log out</button>
  const tab = 'flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 text-xs font-semibold no-underline transition-colors duration-[220ms]'
  const icon = 'flex h-8 w-14 items-center justify-center transition-colors duration-[220ms]'
  const inMore = !['/', '/sales', '/purchases'].some((to) => (to === '/' ? pathname === '/' : pathname.startsWith(to)))
  // One highlight for all tabs, so it slides from the old tab to the new one. Slot 2 is the Add button.
  const slot = pathname === '/' ? 0 : pathname.startsWith('/sales') ? 1 : pathname.startsWith('/purchases') ? 3 : 4
  const tabLink = ([to, label, Icon]: readonly [string, string, typeof Plus]) => (
    <NavLink key={to} to={to} end={to === '/'} className={({ isActive }) => cx(tab, 'relative', isActive ? 'text-accent-deep' : 'text-muted')}>{({ isActive }) => <><span className={cx(icon, isActive && 'text-accent-ink')}><Icon size={22} aria-hidden /></span>{label}</>}</NavLink>
  )

  return (
    <div className="appear lg:grid lg:grid-cols-[15rem_minmax(0,1fr)]">
      <a href="#main" className="sr-only z-[600] rounded-input bg-surface px-4 py-3 focus:not-sr-only focus:fixed focus:top-2 focus:left-2">Skip to content</a>
      <aside className="spine vt-side no-print sticky top-0 hidden h-dvh flex-col overflow-y-auto py-4 pl-3 text-forest-ink lg:flex">
        <NavLink to="/" className="mr-5 mb-5 flex items-center gap-3 px-2 font-display text-xl leading-tight font-bold no-underline"><img src="/favicon.svg" alt="" width={40} height={40} className="rounded-input" />{shop}</NavLink>
        <nav ref={spine} aria-label="Main" className="relative flex flex-1 flex-col gap-0.5">{mark !== null && <span aria-hidden className="page-tab" style={{ transform: `translateY(${mark}px)` }} />}{NAV.map(bookTab)}</nav>
        <button type="button" className="mt-4 mr-5 flex min-h-11 items-center gap-3 rounded-input px-3 text-left font-medium text-forest-ink hover:bg-forest-2" onClick={onSignOut}><LogOut size={20} aria-hidden />Log out</button>
      </aside>

      <div className="min-w-0">
        <div className="vt-top no-print sticky top-0 z-[200] bg-forest pt-[env(safe-area-inset-top)] text-forest-ink lg:hidden">
          <NavLink to="/" className="flex min-h-14 items-center gap-2.5 px-4 font-display text-lg font-bold no-underline"><img src="/favicon.svg" alt="" width={32} height={32} className="rounded-[8px]" />{shop}</NavLink>
          <div className="thread-x" />
        </div>
        {backend.demo && <p className="no-print max-w-none bg-warn-soft px-4 py-2 text-center text-sm text-warn">Demo with sample data. Changes disappear when you reload.</p>}
        {!online && <p role="alert" className="no-print flex max-w-none items-center justify-center gap-2 bg-error-soft px-4 py-2 text-sm text-error"><WifiOff size={16} aria-hidden />No internet. New entries cannot be saved until you are back online.</p>}
        <main id="main" tabIndex={-1} className="print-plain mx-auto max-w-[var(--container)] px-[var(--gutter)] pt-5 pb-32 lg:pt-8 outline-none lg:pb-12"><div key={pathname} className="page-in"><Outlet /></div></main>
      </div>

      <nav aria-label="Quick" className="no-print fixed inset-x-0 bottom-0 z-[300] flex border-t border-rule bg-surface pb-[env(safe-area-inset-bottom)] lg:hidden vt-bottom">
        <span aria-hidden data-slot-mark className="nav-mark" style={{ transform: `translateX(${slot * 100}%)` }}><span /></span>
        {tabLink(['/', 'Home', House])}{tabLink(['/sales', 'Sales', IndianRupee])}
        <button type="button" className={cx(tab, 'relative text-ink')} onClick={() => setSheet('add')}><span className="-mt-7 flex size-13 items-center justify-center rounded-full border-4 border-surface bg-turmeric text-turmeric-ink shadow-card"><Plus size={26} aria-hidden /></span>Add</button>
        {tabLink(['/purchases', 'Purchases', ShoppingBag])}
        <button type="button" aria-label={inMore && page ? `More, now on ${page}` : 'More'} className={cx(tab, 'relative', inMore ? 'text-accent-deep' : 'text-muted')} onClick={() => setSheet('more')}><span className={cx(icon, inMore && 'text-accent-ink')}><Menu size={22} aria-hidden /></span>More</button>
      </nav>
      <Dialog open={sheet === 'add'} onClose={() => setSheet(null)} title="Add">
        <div className="grid grid-cols-2 gap-3">{QUICK_ADD.map(([kind, label, hint]) => <button key={kind} type="button" className="flex flex-col items-start gap-3 rounded-card border border-rule bg-surface p-4 text-left last:odd:col-span-2 active:bg-paper-3" onClick={() => { setSheet(null); openForm({ kind }) }}><ToneIcon tone={kind} /><span><span className="block font-semibold">{label}</span><span className="text-sm text-muted">{hint}</span></span></button>)}</div>
      </Dialog>
      <Dialog open={sheet === 'more'} onClose={() => setSheet(null)} title="More">
        <nav aria-label="More" className="space-y-1" onClick={() => setSheet(null)}>{NAV.filter(([to]) => !['/', '/sales', '/purchases'].includes(to)).map(link)}{signOut}</nav>
      </Dialog>
    </div>
  )
}
