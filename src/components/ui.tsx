import { CircleAlert, CircleCheck, CircleDashed, Clock, LoaderCircle, X } from 'lucide-react'
import { Dialog as RDialog } from 'radix-ui'
import { useId, useRef, type ButtonHTMLAttributes, type ReactNode } from 'react'
import type { PaymentStatus } from '@/lib/types'
import { STATUS } from '@/lib/format'
import { useBackCloses } from '@/lib/history'
import { ToneIcon, type Tone } from './tone'

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ')

const VARIANTS = {
  primary: 'bg-accent text-accent-ink hover:bg-accent-deep active:bg-accent-deep',
  outline: 'border border-rule bg-surface text-ink hover:border-accent hover:bg-paper-2 active:bg-paper-3',
  ghost: 'text-ink-2 hover:bg-paper-3 active:bg-paper-3',
  danger: 'bg-error text-accent-ink hover:opacity-90 active:opacity-80',
}
export const buttonClass = (variant: keyof typeof VARIANTS = 'outline', extra?: string) =>
  cx('inline-flex min-h-11 items-center justify-center gap-2 rounded-input px-4 font-semibold whitespace-nowrap no-underline transition-colors duration-[120ms] disabled:cursor-not-allowed disabled:opacity-55', VARIANTS[variant], extra)

export function Button({ variant, busy, className, children, ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: keyof typeof VARIANTS; busy?: boolean }) {
  return (
    <button type="button" {...p} disabled={p.disabled || busy} aria-busy={busy || undefined} className={buttonClass(variant, className)}>
      {busy && <LoaderCircle size={18} className="animate-spin" aria-hidden />}
      {children}
    </button>
  )
}
export function IconButton({ label, children, className, ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return (
    <button type="button" aria-label={label} title={label} {...p}
      className={cx('inline-flex size-11 shrink-0 md:in-[td]:size-9 items-center justify-center rounded-input text-muted transition-colors duration-[120ms] hover:bg-paper-3 hover:text-ink active:bg-paper-3 disabled:opacity-55', className)}>
      {children}
    </button>
  )
}

export function Field({ label, error, hint, optional, children }: {
  label: string; error?: string | null; hint?: ReactNode; optional?: boolean
  children: (p: { id: string; 'aria-invalid': boolean; 'aria-describedby': string }) => ReactNode
}) {
  const id = useId()
  return (
    <div className="min-w-0">
      <label htmlFor={id} className="mb-1 block text-sm font-medium text-ink-2">
        {label}{optional && <span className="font-normal text-muted"> (optional)</span>}
      </label>
      {children({ id, 'aria-invalid': !!error, 'aria-describedby': `${id}-help` })}
      <div id={`${id}-help`} className={cx('text-sm', error ? 'mt-1 text-error' : hint ? 'mt-1 text-muted' : '')}>{error || hint}</div>
    </div>
  )
}

export function Dialog({ open, onClose, ...now }: {
  tone?: Tone; open: boolean; onClose: () => void; title: string; description?: string; children: ReactNode
}) {
  useBackCloses(open, onClose)
  // While it closes, keep showing what was in it.
  const last = useRef(now)
  if (open) last.current = now
  const { title, description, tone, children } = last.current
  return (
    <RDialog.Root open={open} onOpenChange={(o) => !o && onClose()}>
      <RDialog.Portal>
        <RDialog.Overlay className="overlay fixed inset-0 z-[400] bg-scrim" />
        <div data-state={open ? 'open' : 'closed'} className="holder pointer-events-none fixed inset-0 z-[400] flex items-end justify-center sm:items-center sm:p-6">
          {/* A tap outside must not throw away what was typed. */}
          <RDialog.Content inert={!open} onInteractOutside={(e) => e.preventDefault()} {...(description ? {} : { 'aria-describedby': undefined })}
            className="sheet pointer-events-auto flex max-h-[94dvh] w-full flex-col overflow-hidden rounded-t-card bg-surface shadow-lift sm:max-w-lg sm:rounded-card">
            <div className="flex items-center gap-3 bg-paper-2 py-3 pr-2 pl-5">
              {tone && <ToneIcon tone={tone} />}
              <div className="min-w-0 flex-1 py-1">
                <RDialog.Title className="text-lg">{title}</RDialog.Title>
                {description && <RDialog.Description className="mt-1 text-sm text-muted">{description}</RDialog.Description>}
              </div>
              <RDialog.Close asChild><IconButton label="Close"><X size={20} /></IconButton></RDialog.Close>
            </div>
            <div className="thread-x shrink-0" />
            <div className="overflow-y-auto p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">{children}</div>
          </RDialog.Content>
        </div>
      </RDialog.Portal>
    </RDialog.Root>
  )
}

export function PageHead({ title, note, tone, children }: { title: string; note?: ReactNode; tone?: Tone; children?: ReactNode }) {
  return (
    <header className="mb-5 flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
      <div className="flex min-w-0 items-center gap-3">
        {tone && <span className="hidden sm:block"><ToneIcon tone={tone} /></span>}
        <div className="min-w-0">
          <h1>{title}</h1>
          {note && <p className="mt-0.5 text-muted">{note}</p>}
        </div>
      </div>
      {children && <div className="no-print flex flex-wrap gap-2">{children}</div>}
    </header>
  )
}

export function ErrorBox({ children, onRetry }: { children: ReactNode; onRetry?: () => void }) {
  return (
    <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-input bg-error-soft px-4 py-3 text-error">
      <span>{children}</span>
      {onRetry && <Button onClick={onRetry}>Try again</Button>}
    </div>
  )
}

/** Green, sand and clay for payment status. Always shown with words, never colour alone. */
export const DUE = {
  paid: { text: 'text-paid', soft: 'bg-paid-soft', bar: 'bg-paid-bar' },
  partially_paid: { text: 'text-part', soft: 'bg-part-soft', bar: 'bg-part-bar' },
  pending: { text: 'text-due', soft: 'bg-due-soft', bar: 'bg-due-bar' },
} as const
const ICON = { paid: CircleCheck, partially_paid: Clock, pending: CircleDashed } as const
export function StatusTag({ status, overdue, label }: { status: PaymentStatus; overdue?: boolean; label?: string }) {
  const Icon = ICON[status], tone = cx(DUE[status].soft, DUE[status].text)
  const tag = 'inline-flex items-center gap-1 rounded-full py-0.5 pr-2.5 pl-1.5 text-sm font-medium whitespace-nowrap'
  return <span className="inline-flex flex-wrap gap-1"><span className={cx(tag, tone)}><Icon size={15} aria-hidden />{label ?? STATUS[status]}</span>{overdue && <span className={cx(tag, 'bg-due text-accent-ink')}><CircleAlert size={15} aria-hidden />Overdue</span>}</span>
}

/** One card, divided like the columns of an account book. */
export function Figures({ items, loading }: { items: [label: string, value: ReactNode, tone?: Tone][]; loading?: boolean }) {
  return (
    <dl className="card m-0 grid grid-cols-2 gap-px overflow-hidden bg-rule sm:grid-cols-[repeat(auto-fit,minmax(9rem,1fr))]">
      {items.map(([label, value, tone]) => (
        <div key={label} className="flex min-w-0 flex-col gap-2 bg-surface p-4 max-sm:last:odd:col-span-2">
          {tone && <ToneIcon tone={tone} small />}
          <div className="min-w-0"><dt className="text-sm text-muted">{label}</dt>
          <dd className="m-0 font-display text-xl leading-tight font-bold break-words">{loading ? <span className="skeleton block h-7 w-24" /> : value}</dd></div>
        </div>
      ))}
    </dl>
  )
}
