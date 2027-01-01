import { useSyncExternalStore } from 'react'
import { flushSync } from 'react-dom'

export type Theme = 'light' | 'dark'
const root = document.documentElement
const listeners = new Set<() => void>()
/** index.html sets the saved theme before the first paint, so the page never flashes. */
const current = (): Theme => (root.dataset.theme === 'dark' ? 'dark' : 'light')
export const useTheme = () => useSyncExternalStore((cb) => { listeners.add(cb); return () => listeners.delete(cb) }, current)

function apply(theme: Theme) {
  if (theme === 'dark') root.dataset.theme = 'dark'
  else delete root.dataset.theme
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', getComputedStyle(root).getPropertyValue('--bar-color').trim())
  flushSync(() => listeners.forEach((l) => l()))
}

/** The new theme opens as a growing circle from the button that was pressed. */
export function setTheme(theme: Theme, from: Element) {
  if (theme === current()) return
  try { localStorage.setItem('theme', theme) } catch { /* private browsing: kept until the app closes */ }
  if (!document.startViewTransition || matchMedia('(prefers-reduced-motion: reduce)').matches) return apply(theme)
  const box = from.getBoundingClientRect(), x = box.x + box.width / 2, y = box.y + box.height / 2
  const radius = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y))
  root.toggleAttribute('data-theme-changes', true)
  const t = document.startViewTransition(() => apply(theme))
  t.ready.then(() => root.animate({ clipPath: [`circle(0 at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`] }, { duration: 650, easing: 'cubic-bezier(0.45, 0, 0.2, 1)', fill: 'both', pseudoElement: '::view-transition-new(root)' })).catch(() => {})
  t.finished.finally(() => root.removeAttribute('data-theme-changes')).catch(() => {})
}
