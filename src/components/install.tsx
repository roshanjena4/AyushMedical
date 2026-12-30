import { Download } from 'lucide-react'
import { useSyncExternalStore } from 'react'
import { useRegisterSW } from 'virtual:pwa-register/react'
import { Button } from './ui'

interface InstallEvent extends Event { prompt(): Promise<unknown> }
let event: InstallEvent | null = null
const listeners = new Set<() => void>()
const update = (e: InstallEvent | null) => { event = e; listeners.forEach((l) => l()) }
// Chrome fires this once, early, so it is caught when the app loads.
addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); update(e as InstallEvent) })
addEventListener('appinstalled', () => update(null))

export function InstallButton() {
  const ready = useSyncExternalStore((cb) => { listeners.add(cb); return () => listeners.delete(cb) }, () => event)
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
  return <div role="status" className="no-print fixed inset-x-4 top-4 z-[500] mx-auto flex max-w-md items-center justify-between gap-3 rounded-card bg-surface p-3 pl-4 shadow-lift"><span>A new version is ready.</span><Button onClick={() => void updateServiceWorker(true)}>Update now</Button></div>
}
