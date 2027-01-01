/** Everything the screens need from a server. Implemented by Supabase and by the local demo. */
export interface Filter { col: string; op: 'eq' | 'gte' | 'lte' | 'lt' | 'gt'; value: string | number | boolean }
export interface ListOptions { filters?: Filter[]; order?: [column: string, dir: 'asc' | 'desc'][]; limit?: number }
export interface Session { userId: string; email: string }
export type Row = Record<string, unknown>

export interface Backend {
  demo: boolean
  getSession(): Promise<Session | null>
  onAuthChange(cb: (session: Session | null, isRecovery: boolean) => void): () => void
  signIn(email: string, password: string): Promise<void>
  signOut(): Promise<void>
  sendPasswordReset(email: string): Promise<void>
  /** `current` is checked first when given; the reset-link flow has no current password. */
  changePassword(next: string, current?: string): Promise<void>
  isOwner(): Promise<boolean>
  list<T>(source: string, options?: ListOptions): Promise<T[]>
  insert(table: string, row: Row): Promise<string>
  update(table: string, id: string | boolean, row: Row): Promise<void>
  remove(table: string, id: string): Promise<void>
  rpc<T>(fn: string, args: Row): Promise<T>
  uploadImage(path: string, file: Blob): Promise<void>
  imageUrls(paths: string[]): Promise<string[]>
  removeImages(paths: string[]): Promise<void>
  subscribe(onChange: () => void): () => void
}

export const LIVE_TABLES = [
  'shop_settings', 'daily_sales', 'expense_categories', 'expenses',
  'agencies', 'purchases', 'agency_payments', 'bill_images', 'patients', 'patient_visits', 'udhar', 'udhar_repayments',
] as const

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined

/** Returns null when the Supabase settings are missing. */
export async function createBackend(): Promise<Backend | null> {
  if (import.meta.env.MODE === 'demo') return (await import('./demo-backend')).createDemoBackend()
  if (!url || !key) return null
  return (await import('./supabase-backend')).createSupabaseBackend(url, key)
}
