import { useQueryClient } from '@tanstack/react-query'
import { useCallback, useEffect, useState } from 'react'
import { Link, Navigate, Route, Routes, useLocation } from 'react-router'
import { useToast } from '@/components/feedback'
import { FormProvider } from '@/components/forms'
import { Shell } from '@/components/shell'
import { Button, ErrorBox } from '@/components/ui'
import type { Session } from '@/lib/backend'
import { useBackend } from '@/lib/data'
import { friendlyError } from '@/lib/errors'
import { AgenciesPage, AgencyPage, LedgerPage } from '@/pages/agencies'
import { AuthLayout, ForgotPage, LoginPage, ResetPage } from '@/pages/auth'
import Dashboard from '@/pages/dashboard'
import { ExpensesPage, PaymentsPage, PurchasesPage, SalesPage } from '@/pages/lists'
import { PatientPage, PatientsPage } from '@/pages/patients'
import ReportsPage from '@/pages/reports'
import SettingsPage from '@/pages/settings'
import { UdharDetailPage, UdharPage } from '@/pages/udhar'

type Access = 'checking' | 'owner' | 'denied' | { error: string }

export function App() {
  const backend = useBackend(), qc = useQueryClient(), toast = useToast(), { pathname } = useLocation()
  const [session, setSession] = useState<Session | null | undefined>(undefined)
  const [recovery, setRecovery] = useState(false)
  const [access, setAccess] = useState<Access>('checking')
  const userId = session?.userId

  useEffect(() => {
    void backend.getSession().then(setSession, () => setSession(null))
    return backend.onAuthChange((s, r) => { setSession(s); setRecovery(r) })
  }, [backend])

  const check = useCallback(() => {
    setAccess('checking')
    backend.isOwner().then((ok) => setAccess(ok ? 'owner' : 'denied'), (e: unknown) => setAccess({ error: friendlyError(e) }))
  }, [backend])
  useEffect(() => {
    if (userId) check()
    else qc.clear() // nothing from the last login stays in memory
  }, [userId, check, qc])

  // Live sync: any change on another device refreshes what is on screen.
  useEffect(() => {
    if (access !== 'owner' || !userId) return
    let timer: ReturnType<typeof setTimeout>
    const stop = backend.subscribe(() => { clearTimeout(timer); timer = setTimeout(() => void qc.invalidateQueries({ queryKey: ['db'] }), 250) })
    return () => { clearTimeout(timer); stop() }
  }, [access, userId, backend, qc])

  const signOut = () => { backend.signOut().catch((e: unknown) => toast(friendlyError(e))) }
  const splash = <div className="flex min-h-dvh items-center justify-center" role="status"><img src="/favicon.svg" alt="Loading" width={64} height={64} /></div>

  if (session === undefined) return splash
  if (session && recovery) return <ResetPage onDone={() => setRecovery(false)} />
  if (!session) {
    return (
      <Routes>
        <Route path="/forgot-password" element={<ForgotPage />} />
        <Route path="/reset-password" element={<AuthLayout title="This link has expired"><p>Reset links work once and for a short time.</p><Link to="/forgot-password" className="mt-2 inline-flex min-h-11 items-center text-accent-deep">Send a new link</Link></AuthLayout>} />
        <Route path="*" element={<LoginPage />} />
      </Routes>
    )
  }
  if (access === 'checking') return splash
  if (access !== 'owner') {
    return (
      <AuthLayout title={access === 'denied' ? 'No access yet' : 'Could not open the shop'}>
        {access === 'denied' ? <p>{session.email} is not set up as the shop owner. Add this user to the app_users table in Supabase.</p> : <ErrorBox onRetry={check}>{access.error}</ErrorBox>}
        <Button className="mt-4" onClick={signOut}>Log out</Button>
      </AuthLayout>
    )
  }
  if (pathname === '/reset-password' || pathname === '/forgot-password') return <Navigate to="/" replace />
  return (
    <FormProvider>
      <Routes>
        <Route element={<Shell onSignOut={signOut} />}>
          <Route index element={<Dashboard />} />
          <Route path="sales" element={<SalesPage />} />
          <Route path="expenses" element={<ExpensesPage />} />
          <Route path="purchases" element={<PurchasesPage />} />
          <Route path="agencies" element={<AgenciesPage />} />
          <Route path="agencies/:id" element={<AgencyPage />} />
          <Route path="payments" element={<PaymentsPage />} />
          <Route path="patients" element={<PatientsPage />} />
          <Route path="patients/:id" element={<PatientPage />} />
          <Route path="udhar" element={<UdharPage />} />
          <Route path="udhar/:id" element={<UdharDetailPage />} />
          <Route path="ledger" element={<LedgerPage />} />
          <Route path="reports" element={<ReportsPage />} />
          <Route path="settings" element={<SettingsPage email={session.email} onSignOut={signOut} />} />
          <Route path="*" element={<div><h1>Page not found</h1><Link to="/" className="mt-2 inline-flex min-h-11 items-center text-accent-deep">Go to the dashboard</Link></div>} />
        </Route>
      </Routes>
    </FormProvider>
  )
}
