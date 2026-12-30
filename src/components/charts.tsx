import { useEffect, useId, useRef, useState } from 'react'
import { money, moneyShort } from '@/lib/format'
import { cx } from './ui'

export interface ChartPoint { key: string; /** Full name, for the tooltip and table. */ label: string; /** Axis name. */ short: string; values: (number | null)[] }
export interface Series { name: string; color: string; /** A soft wash under the line. */ area?: boolean }

const H = 230, TOP = 22, BOTTOM = 26, LEFT = 48, RIGHT = 10

function niceStep(span: number) {
  const raw = span / 4, pow = 10 ** Math.floor(Math.log10(raw))
  return [1, 2, 2.5, 5, 10].map((m) => m * pow).find((s) => s >= raw)!
}
/** Column with a rounded top and a square base. */
const column = (x: number, y: number, w: number, h: number, round: boolean) => {
  const r = round ? Math.min(4, w / 2, h) : 0
  return `M${x} ${y + h}V${y + r}q0 ${-r} ${r} ${-r}h${w - 2 * r}q${r} 0 ${r} ${r}V${y + h}Z`
}

/** Money over time. Readable by pointer, arrow keys, or as a table. */
export function Chart({ kind, name, unit, points, series, stale, showTotal, labelMax }: {
  kind: 'stacked' | 'grouped' | 'line'; name: string; unit: string; points: ChartPoint[]; series: Series[]; stale?: boolean
  showTotal?: boolean; /** Print the value above the tallest column. */ labelMax?: boolean
}) {
  const box = useRef<HTMLDivElement>(null)
  const clip = useId()
  const [width, setWidth] = useState(0)
  const [active, setActive] = useState<number | null>(null)
  const [table, setTable] = useState(false)
  useEffect(() => {
    if (!box.current) return
    const ro = new ResizeObserver(([e]) => setWidth(e.contentRect.width))
    ro.observe(box.current)
    return () => ro.disconnect()
  }, [table])

  const total = (p: ChartPoint) => p.values.reduce<number>((s, v) => s + Math.round((v ?? 0) * 100), 0) / 100
  const heights = points.flatMap((p) => (kind === 'stacked' ? [total(p)] : p.values.map((v) => v ?? 0)))
  const max = Math.max(0, ...heights), min = Math.min(0, ...heights)
  const step = max > min ? niceStep(max - min) : 1000
  const top = max > min ? Math.ceil(max / step) * step : 4000
  const low = Math.floor(min / step) * step
  const plot = H - TOP - BOTTOM
  const slot = Math.max(0, width - LEFT - RIGHT) / Math.max(points.length, 1)
  const x = (i: number) => LEFT + slot * (i + 0.5)
  const y = (v: number) => TOP + (plot * (top - v)) / (top - low)
  const every = Math.ceil(54 / Math.max(slot, 1))
  const perSlot = kind === 'grouped' ? series.length : 1
  const bar = Math.min(24, Math.max(2, (slot * 0.8 - 2) / perSlot - (perSlot > 1 ? 2 : 0)))
  const tallest = labelMax && max > 0 ? points.findIndex((p) => p.values.includes(max)) : -1
  const on = active !== null ? points[active] : undefined

  return (
    <figure className={cx('m-0 transition-opacity duration-[120ms]', stale && 'opacity-50')}>
      <figcaption className="mb-1 flex items-center justify-between gap-4">
        <ul className="m-0 flex list-none flex-wrap gap-x-4 gap-y-1 p-0 text-sm text-ink-2">
          {series.length > 1 && series.map((s) => <li key={s.name} className="flex items-center gap-1.5"><span className={kind === 'line' ? 'h-0.5 w-4' : 'size-3 rounded-[3px]'} style={{ background: s.color }} aria-hidden />{s.name}</li>)}
        </ul>
        <button type="button" aria-label={`${name}: ${table ? 'show graph' : 'show as table'}`} className="min-h-11 shrink-0 text-sm text-accent-deep underline hover:text-ink" onClick={() => { setTable(!table); setActive(null) }}>{table ? 'Show graph' : 'Show as table'}</button>
      </figcaption>
      {table ? (
        <div className="max-h-60 overflow-auto" tabIndex={0} role="region" aria-label={name}>
          <table className="w-full text-left tabular-nums">
            <thead><tr className="text-sm text-ink-2"><th className="py-2 font-medium">{unit}</th>{series.map((s) => <th key={s.name} className="py-2 pl-2 text-right font-medium">{s.name}</th>)}{showTotal && <th className="py-2 pl-2 text-right font-medium">Total</th>}</tr></thead>
            <tbody>{points.map((p) => <tr key={p.key} className="border-t border-rule"><td className="py-1.5">{p.label}</td>{p.values.map((v, i) => <td key={i} className="py-1.5 pl-2 text-right">{v === null ? '' : money(v)}</td>)}{showTotal && <td className="py-1.5 pl-2 text-right">{money(total(p))}</td>}</tr>)}</tbody>
          </table>
        </div>
      ) : (
        <div ref={box} className="relative rounded-input" style={{ minHeight: H }} tabIndex={0} role="application"
          aria-label={`${name}, graph with ${points.length} points. Use the left and right arrow keys to read each one.`}
          onKeyDown={(e) => {
            if (e.key === 'Escape') setActive(null)
            const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0
            if (d) { e.preventDefault(); setActive((a) => Math.min(points.length - 1, Math.max(0, a === null ? (d > 0 ? 0 : points.length - 1) : a + d))) }
          }}
          onBlur={() => setActive(null)} onPointerLeave={() => setActive(null)}>
          {width > 0 && (
            <svg width={width} height={H} aria-hidden>
              <clipPath id={clip}><rect x={LEFT} y={0} width={Math.max(0, width - LEFT)} height={H} /></clipPath>
              {Array.from({ length: Math.round((top - low) / step) + 1 }, (_, i) => low + i * step).map((t) => (
                <g key={t}>
                  <line x1={LEFT} x2={width} y1={y(t)} y2={y(t)} stroke={t === 0 ? 'var(--color-muted)' : 'var(--color-rule)'} strokeOpacity={t === 0 ? 0.6 : 1} />
                  <text x={LEFT - 8} y={y(t) + 4} textAnchor="end" fontSize="12" fill="var(--color-muted)" className="tabular-nums">{moneyShort(t)}</text>
                </g>
              ))}
              {points.map((p, i) => i % every === 0 && x(i) < width - 16 && <text key={p.key} x={x(i)} y={H - 8} textAnchor="middle" fontSize="12" fill="var(--color-muted)">{p.short}</text>)}

              {kind !== 'line' && points.map((p, i) => {
                let base = 0
                return (
                  <g key={p.key} opacity={active === null || active === i ? 1 : 0.45}>
                    {p.values.map((v, s) => {
                      if (!v || v <= 0) return null
                      if (kind === 'grouped') return <path key={s} d={column(x(i) + (s - series.length / 2) * (bar + 2) + 1, y(v), bar, y(0) - y(v), true)} fill={series[s].color} />
                      const from = base
                      base += v
                      const h = y(from) - y(base), last = p.values.slice(s + 1).every((n) => !n)
                      const gap = from > 0 && h > 2 ? 2 : 0
                      return <path key={s} d={column(x(i) - bar / 2, y(base), bar, h - gap, last)} fill={series[s].color} />
                    })}
                    {i === tallest && <text x={x(i)} y={y(max) - 7} textAnchor="middle" fontSize="13" fontWeight="600" fill="var(--color-ink)">{money(max)}</text>}
                  </g>
                )
              })}

              {kind === 'line' && (
                <g clipPath={`url(#${clip})`}>
                  {on && <line x1={x(active!)} x2={x(active!)} y1={TOP} y2={H - BOTTOM} stroke="var(--color-muted)" />}
                  {/* The first series is the subject, so it is drawn last, on top. */}
                  {series.map((s, si) => [s, si] as const).reverse().map(([s, si]) => {
                    const xy = points.flatMap((p, i) => (p.values[si] === null ? [] : [[x(i), y(p.values[si]!)] as const]))
                    if (!xy.length) return null
                    const path = 'M' + xy.map(([a, b]) => `${a} ${b}`).join('L'), end = xy.at(-1)!
                    const dot = on ? (on.values[si] === null ? null : [x(active!), y(on.values[si]!)]) : end
                    return (
                      <g key={s.name}>
                        {s.area && <path d={`${path}L${end[0]} ${y(0)}L${xy[0][0]} ${y(0)}Z`} fill={s.color} opacity={0.1} />}
                        <path d={path} fill="none" stroke={s.color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
                        {dot && <circle cx={dot[0]} cy={dot[1]} r={5} fill={s.color} stroke="var(--color-surface)" strokeWidth={2} />}
                      </g>
                    )
                  })}
                </g>
              )}
              {points.map((p, i) => <rect key={p.key} x={LEFT + slot * i} y={0} width={slot} height={H} fill="transparent" onPointerEnter={() => setActive(i)} onPointerDown={() => setActive(i)} />)}
            </svg>
          )}
          {on && (
            <div aria-live="polite" className="pointer-events-none absolute top-0 z-10 w-48 rounded-input border border-rule bg-surface p-3 text-sm shadow-lift" style={{ left: Math.min(Math.max(kind === 'line' && x(active!) > width / 2 ? x(active!) - 206 : x(active!) + (kind === 'line' ? 14 : -96), 0), Math.max(width - 192, 0)) }}>
              <div className="text-muted">{on.label}</div>
              {showTotal && <div className="text-base font-semibold">{money(total(on))}</div>}
              {series.map((s, i) => on.values[i] !== null && <div key={s.name} className="flex flex-wrap items-center gap-x-2"><span className="h-0.5 w-3 shrink-0" style={{ background: s.color }} aria-hidden /><b className="font-semibold">{money(on.values[i]!)}</b>{series.length > 1 && <span className="text-muted">{s.name}</span>}</div>)}
            </div>
          )}
        </div>
      )}
    </figure>
  )
}
