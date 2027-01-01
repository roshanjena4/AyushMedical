import { useLayoutEffect, useState, type ReactNode } from 'react'
import { flushSync } from 'react-dom'
import { createPath, Router, type Location } from 'react-router'
import { currentLocation, listen, navigator } from '@/lib/history'

const calm = matchMedia('(prefers-reduced-motion: reduce)')

/** Same page and same tab: only a filter, search or sort changed. The list fades by itself then. */
const VIEW = ['tab', 'report', 'agency']
const view = ({ pathname, search }: Location) => { const p = new URLSearchParams(search); return [pathname, ...VIEW.map((k) => p.get(k) ?? '')].join('|') }

/** The browser router, with a cross-fade whenever the page or tab changes, also with the Back button. */
export function SmoothRouter({ children }: { children: ReactNode }) {
  const [state, setState] = useState(currentLocation)
  useLayoutEffect(() => {
    let shown = currentLocation().location
    return listen(() => {
      const now = currentLocation(), before = shown
      shown = now.location
      if (createPath(before) === createPath(shown)) return // only a pop-up opened or closed
      if (view(before) === view(shown)) return setState(now)
      // An open menu slides away by itself, so then only the page behind it fades. A cross-fade would show the menu twice.
      const root = document.documentElement, crossFade = !!document.startViewTransition && !calm.matches && !document.hidden && !document.querySelector('[role="dialog"]')
      const change = () => { root.toggleAttribute('data-page-fades', !crossFade); setState(now) }
      if (!crossFade) return change()
      const t = document.startViewTransition(() => flushSync(change))
      t.ready.catch(() => {}) // a faster tap skips the running fade; the page itself still changes
    })
  }, [])
  return <Router location={state.location} navigationType={state.action} navigator={navigator}>{children}</Router>
}
