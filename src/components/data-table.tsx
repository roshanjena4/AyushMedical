import { ArrowDown, ArrowUp, EllipsisVertical, Search, type LucideIcon } from 'lucide-react'
import { DropdownMenu } from 'radix-ui'
import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type MouseEvent, type ReactNode } from 'react'
import { useSearchParams } from 'react-router'
import { friendlyError } from '@/lib/errors'
import { money, shortMonth } from '@/lib/format'
import { useBackCloses } from '@/lib/history'
import { Monogram } from './tone'
import { Button, cx, ErrorBox, IconButton } from './ui'

export interface Action { label: string; icon: LucideIcon; onClick: () => void; danger?: boolean; disabled?: boolean }
export interface Column<T> {
  key: string
  label: string
  /** Raw value: used for sorting, search and CSV export. */
  value: (row: T) => string | number | null
  /** How it looks on screen, when different from the raw value. */
  cell?: (row: T) => ReactNode
  kind?: 'money' | 'text'
  /** On phones: the row's heading, its right-hand figure, a line without a label, or hidden. Others become labelled lines. */
  phone?: 'title' | 'figure' | 'plain' | 'hide'
  /** Not shown at all, but the search still finds it. */
  searchOnly?: boolean
  total?: boolean
}

const phoneQuery = window.matchMedia('(max-width: 47.99rem)')
const usePhone = () => useSyncExternalStore((cb) => { phoneQuery.addEventListener('change', cb); return () => phoneQuery.removeEventListener('change', cb) }, () => phoneQuery.matches)
const PAGE = 50

/** A leaf from a tear-off calendar. */
const DateLeaf = ({ d }: { d: string }) => (
  <span aria-hidden className="flex w-11 shrink-0 flex-col items-center overflow-hidden rounded-input border border-rule bg-surface text-center leading-none">
    <span className="w-full bg-forest py-1 text-xs font-medium text-forest-ink">{shortMonth(d)}</span>
    <span className="py-1.5 font-display text-lg leading-none font-bold">{Number(d.slice(8))}</span>
  </span>
)
function RowMenu({ items }: { items: Action[] }) {
  const [open, setOpen] = useState(false)
  useBackCloses(open, () => setOpen(false))
  return (
  <DropdownMenu.Root open={open} onOpenChange={setOpen}>
    <DropdownMenu.Trigger asChild><IconButton label="Actions" className="-mr-3"><EllipsisVertical size={20} /></IconButton></DropdownMenu.Trigger>
    <DropdownMenu.Portal>
      <DropdownMenu.Content align="end" className="overlay z-[350] min-w-52 rounded-input border border-rule bg-surface p-1.5 shadow-lift">
        {items.map(({ label, icon: Icon, onClick, danger, disabled }) => <DropdownMenu.Item key={label} disabled={disabled} onSelect={onClick} className={cx('flex min-h-11 cursor-pointer items-center gap-3 rounded-[8px] px-3 outline-none data-highlighted:bg-paper-3', danger && 'text-error')}><Icon size={18} aria-hidden />{label}</DropdownMenu.Item>)}
      </DropdownMenu.Content>
    </DropdownMenu.Portal>
  </DropdownMenu.Root>
  )
}

/** A tap anywhere on a record opens it, except on the buttons and links inside it. */
const opens = (open?: () => void) => open && {
  onClick: (e: MouseEvent<HTMLElement>) => {
    const at = e.target as Element, row = e.currentTarget, picked = getSelection()
    // Menus and questions of this row are drawn elsewhere on the page. Selecting text is not a tap either.
    if (!row.contains(at) || at.closest('a, button, input') || (picked?.toString() && row.contains(picked.anchorNode))) return
    open()
  },
}

export function DataTable<T>({ columns: all, rows, rowKey, onOpen, actions, dateOf, markOf, loading, stale, error, onRetry, empty, search = true, caption }: {
  columns: Column<T>[]; rows: T[] | undefined; rowKey: (r: T) => string; /** What a tap on the record does. */ onOpen?: (r: T) => void; actions?: (r: T) => Action[]
  /** On phones, at the left of each record: a calendar leaf, or the initials of a name. */
  dateOf?: (r: T) => string; markOf?: (r: T) => string
  loading?: boolean; /** Still showing the earlier filter's rows: dimmed until the new ones arrive. */ stale?: boolean; error?: unknown; onRetry?: () => void; empty: ReactNode; search?: boolean; caption: string
}) {
  const [params, setParams] = useSearchParams()
  const columns = useMemo(() => all.filter((c) => !c.searchOnly), [all])
  const [shown, setShown] = useState(PAGE)
  const phone = usePhone()
  const [waited] = useState(!rows) // fade in only when a loading state was shown first
  const fade = cx('transition-opacity duration-[180ms]', stale && 'opacity-35')
  // New rows after a filter change fade in, even when they come at once. Saving or live sync does not fade.
  const list = useRef<HTMLDivElement>(null)
  const filter = ['period', 'from', 'to'].map((k) => params.get(k)).join()
  const faded = useRef(filter)
  useEffect(() => {
    if (stale || faded.current === filter) return
    faded.current = filter
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) list.current?.animate([{ opacity: 0.2, transform: 'translateY(6px)' }, { opacity: 1, transform: 'none' }], { duration: 260, easing: 'cubic-bezier(0.3, 0.9, 0.3, 1)' })
  }, [filter, stale, rows])
  const q = search ? (params.get('q') ?? '') : ''
  const [sortKey, sortDir] = (params.get('sort') ?? '').split('.')
  const set = (key: string, value: string) => setParams((p) => { if (value) p.set(key, value); else p.delete(key); return p }, { replace: true })
  const show = (c: Column<T>, r: T): ReactNode => c.cell ? c.cell(r) : c.kind === 'money' ? money(Number(c.value(r))) : c.value(r)

  const visible = useMemo(() => {
    const needle = q.trim().toLowerCase()
    // Search matches what is on screen (12/05/2026, UPI) as well as raw values.
    let out = needle ? (rows ?? []).filter((r) => all.some((c) => {
      const cell = c.cell?.(r)
      return `${c.value(r) ?? ''} ${typeof cell === 'string' ? cell : ''}`.toLowerCase().includes(needle)
    })) : (rows ?? [])
    const col = columns.find((c) => c.key === sortKey)
    if (col) {
      const dir = sortDir === 'asc' ? 1 : -1
      out = [...out].sort((a, b) => {
        const x = col.value(a) ?? '', y = col.value(b) ?? ''
        return dir * (typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y), 'en-IN', { numeric: true }))
      })
    }
    return out
  }, [rows, all, columns, q, sortKey, sortDir])

  if (error && !rows) return <ErrorBox onRetry={onRetry}>{friendlyError(error)}</ErrorBox>
  if (loading && !rows) return <div aria-label="Loading" role="status" className="space-y-2">{Array.from({ length: 6 }, (_, i) => <div key={i} className="skeleton h-14" />)}</div>
  if (!rows?.length) return <div className="appear rounded-card border-2 border-dashed border-rule px-6 py-12 text-center text-ink-2">{empty}</div>

  const totals = columns.filter((c) => c.total)
  const sum = (c: Column<T>) => visible.reduce((s, r) => s + Math.round(Number(c.value(r)) * 100), 0) / 100
  const page = visible.slice(0, shown)
  const title = columns.find((c) => c.phone === 'title') ?? columns[0]
  const figure = columns.find((c) => c.phone === 'figure')
  const rest = columns.filter((c) => c !== title && c !== figure && c.phone !== 'hide')

  return (
    <div className={cx('card overflow-hidden', waited && 'appear')}>
      {search && (
        <div className="no-print flex gap-2 border-b border-rule bg-paper-2 p-3">
          <label className="relative block min-w-0 flex-1 sm:max-w-xs">
            <span className="sr-only">Search {caption}</span>
            <Search size={18} className="pointer-events-none absolute top-3.5 left-3 text-muted" aria-hidden />
            <input type="search" name="q" className="field pl-10" placeholder="Search" value={q} onChange={(e) => set('q', e.target.value)} />
          </label>
          {phone && (
            <select aria-label="Sort by" className="field w-auto max-w-40" value={params.get('sort') ?? ''} onChange={(e) => set('sort', e.target.value)}>
              <option value="">Default order</option>
              {columns.flatMap((c) => [['asc', c.kind === 'money' ? 'low to high' : 'ascending'], ['desc', c.kind === 'money' ? 'high to low' : 'descending']].map(([d, n]) => <option key={c.key + d} value={`${c.key}.${d}`}>{c.label}, {n}</option>))}
            </select>
          )}
        </div>
      )}
      <div ref={list} className={fade}>{!visible.length ? <p className="mx-auto px-4 py-10 text-center text-ink-2">Nothing matches “{q}”.</p> : phone ? (
        <>
          {totals.length > 0 && <dl className="m-0 grid grid-cols-3 gap-y-2 border-b border-rule py-3">{totals.filter((c) => c.phone !== 'hide').map((c) => <div key={c.key} className="min-w-0 px-3"><dt className="truncate text-sm text-muted">{c.label}</dt><dd className="m-0 font-display text-lg leading-tight font-bold">{money(sum(c))}</dd></div>)}</dl>}
          <ul className="m-0 list-none divide-y divide-rule p-0" aria-label={caption}>
            {page.map((r) => (
              <li key={rowKey(r)} {...opens(onOpen && (() => onOpen(r)))} className={cx('flex items-start gap-3 px-3 py-3', onOpen && 'cursor-pointer transition-colors duration-[120ms] active:bg-paper-3')}>
                {markOf && <Monogram name={markOf(r)} />}
                {dateOf && <DateLeaf d={dateOf(r)} />}
                <div className="min-w-0 flex-1">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 font-semibold break-words">{show(title, r)}</div>
                  {figure && <div className="shrink-0 font-display text-lg leading-snug font-bold">{show(figure, r)}</div>}
                </div>
                  <dl className="mt-0.5 flex flex-wrap gap-x-3 gap-y-0.5 text-[0.9375rem]">
                    {rest.map((c) => {
                      const v = show(c, r)
                      return v === null || v === '' ? null : c.phone === 'plain' ? <dd key={c.key} className="m-0 min-w-0 basis-full break-words text-ink-2">{v}</dd> : <div key={c.key} className="flex min-w-0 flex-wrap gap-x-1.5"><dt className="text-muted">{c.label}</dt><dd className="m-0 min-w-0 break-words">{v}</dd></div>
                    })}
                  </dl>
                </div>
                {actions && <div className="no-print -mt-2"><RowMenu items={actions(r)} /></div>}
              </li>
            ))}
          </ul>
        </>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left">
            <caption className="sr-only">{caption}</caption>
            <thead>
              <tr className="border-b-2 border-rule text-sm text-ink-2">
                {columns.map((c) => {
                  const active = sortKey === c.key
                  return (
                    <th key={c.key} scope="col" aria-sort={active ? (sortDir === 'asc' ? 'ascending' : 'descending') : undefined} className={cx('p-0 font-medium whitespace-nowrap', c.kind === 'money' && 'text-right')}>
                      <button type="button" className="inline-flex min-h-11 items-center gap-1 px-2 hover:text-ink hover:underline" onClick={() => set('sort', active && sortDir === 'desc' ? `${c.key}.asc` : `${c.key}.desc`)}>
                        {c.label}{active && (sortDir === 'asc' ? <ArrowUp size={14} aria-hidden /> : <ArrowDown size={14} aria-hidden />)}
                      </button>
                    </th>
                  )
                })}
                {actions && <th scope="col" className="no-print sticky right-0 w-px bg-surface px-3 text-right font-medium">Actions</th>}
              </tr>
            </thead>
            <tbody>
              {page.map((r) => (
                <tr key={rowKey(r)} {...opens(onOpen && (() => onOpen(r)))} className={cx('group border-b border-rule last:border-0 hover:bg-paper-2', onOpen && 'cursor-pointer')}>
                  {columns.map((c) => <td key={c.key} className={cx('px-2 py-2.5', c.kind === 'money' ? 'text-right whitespace-nowrap tabular-nums' : 'max-w-72 break-words', c.phone === 'title' && 'min-w-32', c.key === 'bill' && 'whitespace-nowrap')}>{show(c, r)}</td>)}
                  {actions && <td className="no-print sticky right-0 w-px bg-surface px-1 py-1 text-right whitespace-nowrap group-hover:bg-paper-2">{actions(r).map(({ label, icon: Icon, onClick, danger, disabled }) => <IconButton key={label} label={label} disabled={disabled} onClick={onClick} className={danger ? 'hover:text-error' : undefined}><Icon size={18} /></IconButton>)}</td>}
                </tr>
              ))}
            </tbody>
            {totals.length > 0 && (
              <tfoot><tr className="border-t-2 border-rule bg-paper-2 font-bold">{columns.map((c, i) => <td key={c.key} className={cx('px-2 py-3', c.kind === 'money' && 'text-right whitespace-nowrap tabular-nums')}>{c.total ? money(sum(c)) : i === 0 ? 'Total' : ''}</td>)}{actions && <td className="no-print" />}</tr></tfoot>
            )}
          </table>
        </div>
      )}</div>
      {visible.length > shown && <div className="no-print border-t border-rule p-3 text-center"><Button onClick={() => setShown((n) => n + PAGE)}>Show {Math.min(PAGE, visible.length - shown)} more of {visible.length}</Button></div>}
    </div>
  )
}
