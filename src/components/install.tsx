import { Download } from 'lucide-react'
import { useState, useSyncExternalStore } from 'react'
import { useRegisterSW } from 'virtual:pwa-register/react'
import { Button } from './ui'

interface InstallEvent extends Event { prompt(): Promise<{ outcome: 'accepted' | 'dismissed' }> }
let event: InstallEvent | null = null
const listeners = new Set<() => void>()
const update = (e: InstallEvent | null) => { event = e; listeners.forEach((l) => l()) }
// Chrome fires this once, early, so it is caught when the app loads.
addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); update(e as InstallEvent) })
addEventListener('appinstalled', () => update(null))

const useInstallEvent = () => useSyncExternalStore((cb) => { listeners.add(cb); return () => listeners.delete(cb) }, () => event)

const SNOOZE_KEY = 'install-not-now', SNOOZE_DAYS = 14
const snoozed = () => Date.now() - Number(localStorage.getItem(SNOOZE_KEY) ?? 0) < SNOOZE_DAYS * 86_400_000

/** Offers the install on phones as soon as the browser allows it. "Not now" hides it for two weeks. */
export function InstallPrompt() {
  const ready = useInstallEvent()
  const [hidden, setHidden] = useState(snoozed)
  const [leaving, setLeaving] = useState(false)
  if (!ready || hidden) return null
  const later = () => { localStorage.setItem(SNOOZE_KEY, String(Date.now())); setLeaving(true); setTimeout(() => setHidden(true), 170) }
  const install = async () => {
    const { outcome } = await ready.prompt()
    if (outcome === 'dismissed') later()
    update(null) // the browser allows each event to be used once
  }
  return (
    <section aria-labelledby="install-title" data-state={leaving ? 'closed' : 'open'} className="sheet no-print install-pop fixed inset-x-3 z-[250] mx-auto max-w-md rounded-card border border-rule bg-surface p-4 shadow-lift lg:hidden">
      <div className="flex items-center gap-3">
        <img src="/icon-192.png" alt="" width={48} height={48} className="rounded-input" />
        <div className="min-w-0"><h2 id="install-title" className="text-lg">Install the Ayush app</h2><p className="text-sm text-muted">Open it from your home screen, full screen.</p></div>
      </div>
      <div className="mt-3 flex gap-2 *:flex-1"><Button onClick={later}>Not now</Button><Button variant="primary" onClick={() => void install()}><Download size={18} aria-hidden />Install</Button></div>
    </section>
  )
}

export function InstallButton() {
  const ready = useInstallEvent()
  if (matchMedia('(display-mode: standalone)').matches) return null
  return (
    <section className="card p-5"><h2>Install on this device</h2>
      <p className="mt-1 mb-3 text-muted">{ready ? 'Adds an app icon that opens full screen.' : 'On Android, open this site in Chrome, tap the menu, then “Install app” or “Add to Home screen”.'}</p>
      {ready && <Button onClick={() => void ready.prompt().then(() => update(null))}><Download size={18} aria-hidden />Install app</Button>}
    </section>
  )
}

/** Never reloads by itself: the owner may be halfway through an entry. */
export function UpdatePrompt() {
  const { needRefresh: [ready], updateServiceWorker } = useRegisterSW()
  if (!ready) return null
  return <div role="status" className="sheet no-print fixed inset-x-4 top-4 z-[500] mx-auto flex max-w-md items-center justify-between gap-3 rounded-card bg-surface p-3 pl-4 shadow-lift"><span>A new version is ready.</span><Button onClick={() => void updateServiceWorker(true)}>Update now</Button></div>
}
