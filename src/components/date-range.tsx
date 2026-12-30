import { CalendarDays } from 'lucide-react'
import { useEffect, useRef } from 'react'
import { useSearchParams } from 'react-router'
import type { Range } from '@/lib/data'
import { addDays, daysBetween, monthStart, todayIST } from '@/lib/format'

type Preset = 'today' | '7d' | 'month' | 'last' | '90d' | 'fy' | 'all'
const NAMES: Record<Preset, string> = { today: 'Today', '7d': 'Last 7 days', month: 'This month', last: 'Last month', '90d': 'Last 90 days', fy: 'Financial year', all: 'All dates' }

function presetRange(p: Preset): Range {
  const t = todayIST()
  switch (p) {
    case 'today': return { from: t, to: t }
    case '7d': return { from: addDays(t, -6), to: t }
    case 'month': return { from: monthStart(t), to: t }
    case 'last': return { from: monthStart(t, -1), to: addDays(monthStart(t), -1) }
    case '90d': return { from: addDays(t, -89), to: t }
    case 'fy': return { from: `${Number(t.slice(0, 4)) - (t.slice(5, 7) < '04' ? 1 : 0)}-04-01`, to: t }
    case 'all': return { from: '', to: '' }
  }
}

/**
 * The earlier period to compare with, so that like is compared with like:
 * 1 to 12 May with 1 to 12 April, a full month with the full month before,
 * a financial year with the same dates last year, anything else with the days just before.
 */
export function comparableRange({ from, to }: Range): Range {
  const month = monthStart(from)
  if (from === month && monthStart(to) === month) {
    const last = addDays(month, -1), full = to === addDays(monthStart(from, 1), -1)
    const same = `${last.slice(0, 8)}${to.slice(8)}`
    return { from: monthStart(from, -1), to: full || same > last ? last : same }
  }
  if (from.endsWith('-04-01') && daysBetween(from, to) <= 366) {
    const back = (d: string) => `${Number(d.slice(0, 4)) - 1}${d.slice(4) === '-02-29' ? '-02-28' : d.slice(4)}`
    return { from: back(from), to: back(to) }
  }
  return { from: addDays(from, -daysBetween(from, to) - 1), to: addDays(from, -1) }
}

/** The chosen period lives in the URL, so refresh and Back keep it. */
export function useRange(fallback: Preset = 'month') {
  const [params, setParams] = useSearchParams()
  const from = params.get('from'), to = params.get('to')
  const custom = from !== null || to !== null
  const preset = custom ? 'custom' : ((params.get('period') as Preset | null) ?? fallback)
  const range = custom ? { from: from ?? '', to: to ?? '' } : presetRange(preset in NAMES ? (preset as Preset) : fallback)
  const setPreset = (p: string) => setParams((s) => {
    s.delete('from'); s.delete('to'); s.delete('period')
    if (p === 'custom') { s.set('from', range.from); s.set('to', range.to) } else if (p !== fallback) s.set('period', p)
    return s
  }, { replace: true })
  const setCustom = (r: Range) => setParams((s) => { s.delete('period'); s.set('from', r.from); s.set('to', r.to); return s }, { replace: true })
  return { range, preset, setPreset, setCustom, invalid: !!range.from && !!range.to && range.from > range.to }
}

export function RangePicker({ state, allowAll = true }: { state: ReturnType<typeof useRange>; allowAll?: boolean }) {
  const { range, preset, setPreset, setCustom, invalid } = state
  const row = useRef<HTMLDivElement>(null), moved = useRef(false)
  // On a phone the chosen period may be past the edge: bring it into view without moving the page.
  useEffect(() => {
    const el = row.current, on = el?.querySelector<HTMLElement>('[aria-pressed="true"]')
    if (el && on) el.scrollTo({ left: on.offsetLeft - el.offsetLeft - (el.clientWidth - on.offsetWidth) / 2, behavior: moved.current && !matchMedia('(prefers-reduced-motion: reduce)').matches ? 'smooth' : 'instant' })
    moved.current = true
  }, [preset])
  return (
    <div className="no-print mb-4">
      <div ref={row} className="chips" role="group" aria-label="Period">
        {(Object.keys(NAMES) as Preset[]).filter((p) => allowAll || p !== 'all').map((p) => <button key={p} type="button" className="chip" aria-pressed={preset === p} onClick={() => setPreset(p)}>{NAMES[p]}</button>)}
        <button type="button" className="chip inline-flex items-center gap-2" aria-pressed={preset === 'custom'} onClick={() => setPreset('custom')}><CalendarDays size={18} aria-hidden />Choose dates</button>
      </div>
      {preset === 'custom' && (
        <div className="appear mt-3 grid max-w-md grid-cols-2 gap-2">
          <label className="text-sm text-ink-2">From date
            <input type="date" name="from" className="field mt-1 block text-base" value={range.from} onChange={(e) => (e.target.value || allowAll) && setCustom({ ...range, from: e.target.value })} />
          </label>
          <label className="text-sm text-ink-2">To date
            <input type="date" name="to" className="field mt-1 block text-base" value={range.to} onChange={(e) => (e.target.value || allowAll) && setCustom({ ...range, to: e.target.value })} />
          </label>
        </div>
      )}
      {invalid && <p role="alert" className="mt-2 text-error">The From date is after the To date.</p>}
    </div>
  )
}
