import { useState, type FormEvent, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router'
import { Button, ErrorBox, Field } from '@/components/ui'
import { useBackend } from '@/lib/data'
import { friendlyError } from '@/lib/errors'

export function AuthLayout({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main className="grid min-h-dvh grid-rows-[auto_1fr] md:grid-cols-2 md:grid-rows-1">
      <div className="cover flex flex-col justify-between gap-6 overflow-hidden p-6 md:p-12">
        <div className="flex items-center gap-3"><img src="/favicon.svg" alt="" width={44} height={44} className="rounded-input border border-forest-muted" /><span className="font-display text-xl font-bold">Ayush</span></div>
        <div>
          <div className="thread-x mb-5 w-32" />
          <p className="max-w-[16ch] font-display text-3xl leading-tight font-bold md:text-[3.25rem]">The shop’s khata, on every device.</p>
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
