import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router'
import { FeedbackProvider } from '@/components/feedback'
import { InstallPrompt, UpdatePrompt } from '@/components/install'
import { createBackend } from '@/lib/backend'
import { BackendContext } from '@/lib/data'
import { App } from './app'
import './styles/index.css'

const queryClient = new QueryClient({ defaultOptions: { queries: { staleTime: 30_000, retry: 1 } } })
const root = createRoot(document.getElementById('root')!)

const backend = await createBackend()
root.render(
  <StrictMode>
    {backend ? (
      <QueryClientProvider client={queryClient}>
        <BackendContext value={backend}>
          <BrowserRouter><FeedbackProvider><App /><InstallPrompt /><UpdatePrompt /></FeedbackProvider></BrowserRouter>
        </BackendContext>
      </QueryClientProvider>
    ) : (
      <main className="mx-auto max-w-md p-6"><h1>Connect Supabase first</h1><p className="mt-2">Copy .env.example to .env.local, fill in the two values, then restart. To try the app without Supabase, run “npm run demo”.</p></main>
    )}
  </StrictMode>,
)
