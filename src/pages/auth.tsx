import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router'
import { Button, cx, ErrorBox, Field } from '@/components/ui'
import { useBackend } from '@/lib/data'
import { friendlyError } from '@/lib/errors'

/** The 3D bottle. Decoration only: without it (old phone, data saver, error) the page is complete. */
function Herbs() {
  const host = useRef<HTMLDivElement>(null), stage = useRef<HTMLDivElement>(null)
  const [ready, setReady] = useState(false)
  useEffect(() => {
    if ((navigator as { connection?: { saveData?: boolean } }).connection?.saveData) return
    let gone = false, stop: (() => void) | undefined
    // After the form is on screen, so it never delays logging in.
    const wait = setTimeout(() => {
      import('@/components/herb-scene').then((m) => (gone ? undefined : m.showHerbs(host.current!, stage.current!))).then((end) => { if (gone) end?.(); else if (end) { stop = end; setReady(true) } }).catch(() => {})
    }, 60)
    return () => { gone = true; clearTimeout(wait); stop?.() }
  }, [])
  return (
    <div aria-hidden className="auth-art pointer-events-none absolute inset-0 -z-1">
      <svg className="absolute inset-0 size-full" viewBox="0 0 100 100" preserveAspectRatio="none"><path className="fill-forest-2" d="M62 0C58 34 40 66 8 100H52C74 70 88 34 92 0Z" /><path className="fill-stitch opacity-45" d="M100 34C84 42 78 62 100 82Z" /><path className="fill-stitch opacity-55" d="M0 80C18 80 34 88 44 100H0Z" /></svg>
      <div ref={host} className={cx('absolute inset-0 transition-opacity duration-700', ready ? 'opacity-100' : 'opacity-0')} />
      <div ref={stage} className="absolute top-4 right-2 bottom-3 w-[42%] md:inset-x-0 md:top-[34%] md:bottom-4 md:w-auto" />
    </div>
  )
}

export function AuthLayout({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main className="appear grid min-h-dvh grid-rows-[auto_1fr] md:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] md:grid-rows-1">
      <div className="cover cover-plain flex min-h-72 flex-col gap-6 overflow-hidden p-6 md:gap-8 md:p-12">
        <Herbs />
        <div className="flex items-center gap-3"><img src="/favicon.svg" alt="" width={44} height={44} className="rounded-input" /><span className="font-display text-xl font-bold">Ayush</span></div>
        <div className="max-w-[56%] md:max-w-none">
          <p className="max-w-[18ch] font-display text-[1.65rem] leading-tight font-bold md:text-[clamp(2rem,3.6vw,3.25rem)]">The shop’s khata, on every device.</p>
          <p className="mt-3 max-w-[40ch] text-forest-muted">Sales, expenses, bills and agency dues in one book.</p>
        </div>
      </div>
      <div className="flex justify-center p-6 md:items-center md:p-12">
        <div className="w-full max-w-sm"><h1 className="mb-5">{title}</h1>{children}</div>
      </div>
    </main>
  )
}
function useAuthForm() {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const submit = (check: () => string | null, fn: () => Promise<void>) => (e: FormEvent) => {
    e.preventDefault()
    const problem = check()
    setError(problem)
    if (problem) return
    setBusy(true)
    fn().catch((x: unknown) => setError(friendlyError(x))).finally(() => setBusy(false))
  }
  return { busy, error, submit }
}
const emailOk = (e: string) => /^\S+@\S+\.\S+$/.test(e.trim())

export function LoginPage() {
  const backend = useBackend(), { busy, error, submit } = useAuthForm()
  const [email, setEmail] = useState(backend.demo ? 'owner@example.com' : '')
  const [password, setPassword] = useState(backend.demo ? 'demo-password' : '')
  return (
    <AuthLayout title="Log in">
      <form noValidate className="space-y-4" onSubmit={submit(() => (!emailOk(email) ? 'Enter your email address.' : !password ? 'Enter your password.' : null), () => backend.signIn(email.trim(), password))}>
        {backend.demo && <p className="rounded-input bg-warn-soft px-4 py-3 text-warn">Demo: these details are filled in for you. Just press Log in.</p>}
        <Field label="Email">{(p) => <input {...p} name="email" type="email" autoComplete="username" className="field" value={email} onChange={(e) => setEmail(e.target.value)} />}</Field>
        <Field label="Password">{(p) => <input {...p} name="password" type="password" autoComplete="current-password" className="field" value={password} onChange={(e) => setPassword(e.target.value)} />}</Field>
        {error && <ErrorBox>{error}</ErrorBox>}
        <Button type="submit" variant="primary" busy={busy} className="w-full">Log in</Button>
        <Link to="/forgot-password" className="inline-flex min-h-11 items-center text-accent-deep">Forgot password?</Link>
      </form>
    </AuthLayout>
  )
}

export function ForgotPage() {
  const backend = useBackend(), { busy, error, submit } = useAuthForm()
  const [email, setEmail] = useState('')
  const [sent, setSent] = useState(false)
  return (
    <AuthLayout title="Reset your password">
      {sent ? <p role="status">If {email.trim()} is the owner’s email, a reset link is on its way. Open it on this device.</p> : (
        <form noValidate className="space-y-4" onSubmit={submit(() => (emailOk(email) ? null : 'Enter your email address.'), async () => { await backend.sendPasswordReset(email.trim()); setSent(true) })}>
          <Field label="Email" hint="We will send a link to set a new password.">{(p) => <input {...p} name="email" type="email" autoComplete="username" className="field" value={email} onChange={(e) => setEmail(e.target.value)} />}</Field>
          {error && <ErrorBox>{error}</ErrorBox>}
          <Button type="submit" variant="primary" busy={busy} className="w-full">Send reset link</Button>
        </form>
      )}
      <Link to="/" className="mt-2 inline-flex min-h-11 items-center text-accent-deep">Back to log in</Link>
    </AuthLayout>
  )
}

export function ResetPage({ onDone }: { onDone: () => void }) {
  const backend = useBackend(), navigate = useNavigate(), { busy, error, submit } = useAuthForm()
  const [next, setNext] = useState(''), [again, setAgain] = useState('')
  return (
    <AuthLayout title="Set a new password">
      <form noValidate className="space-y-4" onSubmit={submit(() => (next.length < 8 ? 'Use at least 8 characters.' : next !== again ? 'The two passwords do not match.' : null), async () => { await backend.changePassword(next); onDone(); await navigate('/', { replace: true }) })}>
        <Field label="New password" hint="At least 8 characters.">{(p) => <input {...p} name="new" type="password" autoComplete="new-password" className="field" value={next} onChange={(e) => setNext(e.target.value)} />}</Field>
        <Field label="New password again">{(p) => <input {...p} name="again" type="password" autoComplete="new-password" className="field" value={again} onChange={(e) => setAgain(e.target.value)} />}</Field>
        {error && <ErrorBox>{error}</ErrorBox>}
        <Button type="submit" variant="primary" busy={busy} className="w-full">Save password</Button>
      </form>
    </AuthLayout>
  )
}
