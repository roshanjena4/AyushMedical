import { useEffect, useRef } from 'react'
import { parsePath, UNSAFE_createBrowserHistory as createBrowserHistory, type NavigateOptions, type Navigator, type To } from 'react-router'

/**
 * What the Back button does, as in an installed app:
 *   - an open form, menu or question closes first;
 *   - a detail page goes back to its list, and any other page goes to Home;
 *   - on Home, Back leaves the app.
 * So menu pages never pile up: each entry in the browser's history is one level deeper than the one below it.
 */
const history = createBrowserHistory({ v5Compat: true })

/** `up` holds the levels of the pages underneath; `layer` counts the pop-ups open on top of this page. */
interface Place { up: number[]; layer: number }
const place = (): Place => ({ up: [], layer: 0, ...(history.location.state as Partial<Place> | null) })

/** 0 = Home, 1 = a page from the menu, 2 = one record opened from it. */
const level = (pathname: string, search: string) =>
  pathname === '/' ? 0 : pathname.split('/').filter(Boolean).length > 1 || (pathname === '/ledger' && new URLSearchParams(search).has('agency')) ? 2 : 1
const path = (to: To) => {
  const { pathname = history.location.pathname, search = '', hash = '' } = typeof to === 'string' ? parsePath(to) : to
  return { pathname, search, hash }
}

// The browser steps back a moment later, so whatever comes next waits for it.
let waiting: (() => void) | undefined
let slow: ReturnType<typeof setTimeout>
const arrived = () => { const next = waiting; waiting = undefined; clearTimeout(slow); next?.() }
const stepBack = (steps: number, then: () => void) => { waiting = then; slow = setTimeout(arrived, 600); history.go(-steps) }
const later = (fn: () => void) => { const first = waiting!; waiting = () => { first(); if (waiting) later(fn); else fn() } }

function push(to: To) {
  if (waiting) return later(() => push(to))
  const { up, layer } = place(), here = history.location, next = path(to)
  const pages = [...up, level(here.pathname, here.search)], target = level(next.pathname, next.search)
  let keep = pages.length
  while (keep > 0 && pages[keep - 1] >= target) keep--
  const state: Place = { up: pages.slice(0, keep), layer: 0 }
  const steps = pages.length - keep + layer - 1
  if (steps < 0) history.push(next, state)
  else if (steps === 0) history.replace(next, state)
  else stepBack(steps, () => {
    // Back on the list this record was opened from: leave its search and dates as they were.
    if (history.location.pathname !== next.pathname || next.search || place().layer) history.replace(next, state)
  })
  settle()
}
function replace(to: To) {
  if (waiting) return later(() => replace(to))
  history.replace(path(to), place())
}
export const navigator: Navigator = {
  createHref: history.createHref, encodeLocation: history.encodeLocation, go: history.go,
  push: (to: To, _state?: unknown, _options?: NavigateOptions) => push(to),
  replace: (to: To, _state?: unknown, _options?: NavigateOptions) => replace(to),
}

/* ---------------------------------------------------------------- pop-ups */
const open: (() => void)[] = []
let timer: ReturnType<typeof setTimeout>
/** Gives every open pop-up its own step in the history. Waits a moment, so a menu that opens a form counts once. */
const settle = () => { clearTimeout(timer); timer = setTimeout(match) }
function match() {
  if (waiting) return later(match)
  const at = place()
  if (at.layer > open.length) stepBack(at.layer - open.length, () => {})
  else for (let layer = at.layer + 1; layer <= open.length; layer++) history.push(path(history.location), { ...at, layer })
}
/** While `isOpen`, the phone's Back button closes this pop-up instead of leaving the page. */
export function useBackCloses(isOpen: boolean, close: () => void) {
  const latest = useRef(close)
  useEffect(() => { latest.current = close })
  useEffect(() => {
    if (!isOpen) return
    const closeThis = () => latest.current()
    open.push(closeThis)
    settle()
    return () => { open.splice(open.indexOf(closeThis), 1); settle() }
  }, [isOpen])
}

export const currentLocation = () => ({ action: history.action, location: history.location })
/** Calls `show` after every move that the screen should follow. */
export function listen(show: () => void) {
  settle() // after a reload nothing is open any more
  return history.listen(({ action }) => {
    if (action === 'POP') {
      if (waiting) arrived()
      else { for (const close of open.slice(place().layer).reverse()) close(); settle() }
      if (waiting) return // still on the way
    }
    show()
  })
}
