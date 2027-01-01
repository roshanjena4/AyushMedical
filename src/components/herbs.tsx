import { useEffect, useRef, useState } from 'react'
import { cx } from './ui'

/** Starts a 3D picture after the page is on screen. Decoration only: without it (old phone, data saver, error) the page is complete. */
export function useHerbs(start: () => Promise<() => void>, wait: number) {
  const [ready, setReady] = useState(false), first = useRef(start)
  useEffect(() => {
    if ((navigator as { connection?: { saveData?: boolean } }).connection?.saveData) return
    let gone = false, stop: (() => void) | undefined
    const timer = setTimeout(() => {
      first.current().then((end) => { if (gone) end(); else { stop = end; setReady(true) } }).catch(() => {})
    }, wait)
    return () => { gone = true; clearTimeout(timer); stop?.() }
  }, [wait])
  return ready
}

/** Floating medicines behind the words of a card. Goes straight inside the part of the card that it fills. */
export function CardHerbs() {
  const host = useRef<HTMLDivElement>(null)
  const ready = useHerbs(async () => (await import('./herb-card')).showCardHerbs(host.current!), 60)
  return <div ref={host} aria-hidden className={cx('no-print pointer-events-none absolute inset-0 -z-1 transition-opacity duration-700', ready ? 'opacity-100' : 'opacity-0')} />
}
