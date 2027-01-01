import { CircleCheck } from 'lucide-react'
import { AlertDialog } from 'radix-ui'
import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from 'react'
import { useBackCloses } from '@/lib/history'
import { Button } from './ui'

interface Ask { title: string; body: ReactNode; confirm: string }
const ToastContext = createContext<(message: string) => void>(() => {})
const ConfirmContext = createContext<(ask: Ask) => Promise<boolean>>(async () => false)
export const useToast = () => useContext(ToastContext)
export const useConfirm = () => useContext(ConfirmContext)

export function FeedbackProvider({ children }: { children: ReactNode }) {
  const [message, setMessage] = useState('')
  const [leaving, setLeaving] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const toast = useCallback((m: string) => {
    clearTimeout(timer.current)
    setMessage(m)
    setLeaving(false)
    timer.current = setTimeout(() => { setLeaving(true); timer.current = setTimeout(() => setMessage(''), 170) }, 4000)
  }, [])

  const [ask, setAsk] = useState<Ask | null>(null)
  const resolve = useRef<(ok: boolean) => void>(undefined)
  const confirm = useCallback((a: Ask) => new Promise<boolean>((r) => { resolve.current = r; setAsk(a) }), [])
  const last = useRef(ask) // still shown while the box closes
  if (ask) last.current = ask
  const shown = last.current
  const answer = (ok: boolean) => { resolve.current?.(ok); resolve.current = undefined; setAsk(null) }
  useBackCloses(!!ask, () => answer(false))

  return (
    <ToastContext value={toast}>
      <ConfirmContext value={confirm}>
        {children}
        <div role="status" className="pointer-events-none fixed inset-x-4 bottom-24 z-[500] flex justify-center lg:bottom-6">
          {message && <div data-state={leaving ? 'closed' : 'open'} className="sheet flex items-center gap-2 rounded-input bg-ink px-4 py-3 text-paper shadow-lift"><CircleCheck size={18} aria-hidden />{message}</div>}
        </div>
        <AlertDialog.Root open={!!ask} onOpenChange={(o) => !o && answer(false)}>
          <AlertDialog.Portal>
            <AlertDialog.Overlay className="overlay fixed inset-0 z-[400] bg-scrim" />
            <div data-state={ask ? 'open' : 'closed'} className="holder pointer-events-none fixed inset-0 z-[400] flex items-center justify-center p-4">
              <AlertDialog.Content className="sheet pointer-events-auto w-full max-w-sm rounded-card bg-paper p-5 shadow-lift">
                <AlertDialog.Title className="text-lg">{shown?.title}</AlertDialog.Title>
                <AlertDialog.Description className="mt-2 text-ink-2">{shown?.body}</AlertDialog.Description>
                <div className="mt-5 flex justify-end gap-2">
                  <AlertDialog.Cancel asChild><Button>Cancel</Button></AlertDialog.Cancel>
                  <Button variant="danger" onClick={() => answer(true)}>{shown?.confirm}</Button>
                </div>
              </AlertDialog.Content>
            </div>
          </AlertDialog.Portal>
        </AlertDialog.Root>
      </ConfirmContext>
    </ToastContext>
  )
}
