import { useLayoutEffect, useState, type ReactNode } from 'react'
import { flushSync } from 'react-dom'
import { Router, UNSAFE_createBrowserHistory as createBrowserHistory, type Location } from 'react-router'

const history = createBrowserHistory({ v5Compat: true })
const calm = matchMedia('(prefers-reduced-motion: reduce)')

/** Same page and same tab: only a filter, search or sort changed. The list fades by itself then. */
const VIEW = ['tab', 'report', 'agency']
const view = ({ pathname, search }: Location) => { const p = new URLSearchParams(search); return [pathname, ...VIEW.map((k) => p.get(k) ?? '')].join('|') }

/** The browser router, with a cross-fade whenever the page or tab changes, also with the Back button. */
export function SmoothRouter({ children }: { children: ReactNode }) {
  const [state, setState] = useState({ action: history.action, location: history.location })
  useLayoutEffect(() => {
    let shown = view(history.location)
    return history.listen(({ action, location }) => {
      const next = view(location), same = next === shown
      shown = next
      if (same) return setState({ action, location })
      // An open menu slides away by itself, so then only the page behind it fades. A cross-fade would show the menu twice.
      const root = document.documentElement, crossFade = !!document.startViewTransition && !calm.matches && !document.hidden && !document.querySelector('[role="dialog"]')
      const change = () => { root.toggleAttribute('data-page-fades', !crossFade); setState({ action, location }) }
      if (!crossFade) return change()
      const t = document.startViewTransition(() => flushSync(change))
      t.ready.catch(() => {}) // a faster tap skips the running fade; the page itself still changes
    })
  }, [])
  return <Router location={state.location} navigationType={state.action} navigator={history}>{children}</Router>
}
