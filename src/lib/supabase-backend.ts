import { createClient, type Session as SupabaseSession } from '@supabase/supabase-js'
import { LIVE_TABLES, type Backend, type Session } from './backend'

const BUCKET = 'bill-images'
const PAGE = 1000 // Supabase returns at most 1000 rows per request

const toSession = (s: SupabaseSession | null): Session | null =>
  s ? { userId: s.user.id, email: s.user.email ?? '' } : null

export function createSupabaseBackend(url: string, key: string): Backend {
  const sb = createClient(url, key)

  // Listen from the start: the recovery event can fire before React mounts.
  let recovery = false
  const listeners = new Set<(s: Session | null, r: boolean) => void>()
  sb.auth.onAuthStateChange((event, session) => {
    if (event === 'PASSWORD_RECOVERY') recovery = true
    if (event === 'USER_UPDATED' || event === 'SIGNED_OUT') recovery = false
    listeners.forEach((cb) => cb(toSession(session), recovery))
  })

  const userId = async () => (await sb.auth.getSession()).data.session?.user

  return {
    demo: false,
    async getSession() {
      const { data, error } = await sb.auth.getSession()
      if (error) throw error
      return toSession(data.session)
    },
    onAuthChange(cb) {
      listeners.add(cb)
      if (recovery) void userId().then((u) => u && cb({ userId: u.id, email: u.email ?? '' }, true))
      return () => listeners.delete(cb)
    },
    async signIn(email, password) {
      const { error } = await sb.auth.signInWithPassword({ email, password })
      if (error) throw error
    },
    async signOut() {
      const { error } = await sb.auth.signOut({ scope: 'local' })
      if (error) throw error
    },
    async sendPasswordReset(email) {
      const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: `${location.origin}/reset-password` })
      if (error) throw error
    },
    async changePassword(next, current) {
      if (current !== undefined) {
        const email = (await userId())?.email ?? ''
        const { error } = await sb.auth.signInWithPassword({ email, password: current })
        if (error) throw error.code === 'invalid_credentials' ? new Error('The current password is not correct.') : error
      }
      const { error } = await sb.auth.updateUser({ password: next })
      if (error) throw error
    },
    async isOwner() {
      const { data, error } = await sb.from('app_users').select('role')
      if (error) throw error
      return data.some((r) => r.role === 'owner')
    },
    async list<T>(source: string, { filters = [], order = [], limit }: Parameters<Backend['list']>[1] = {}) {
      const rows: T[] = []
      for (;;) {
        let q = sb.from(source).select('*')
        for (const f of filters) q = q.filter(f.col, f.op, f.value)
        for (const [col, dir] of order) q = q.order(col, { ascending: dir === 'asc' })
        const size = Math.min(PAGE, (limit ?? Infinity) - rows.length)
        const { data, error } = await q.range(rows.length, rows.length + size - 1)
        if (error) throw error
        rows.push(...(data as T[]))
        if (data.length < size || rows.length === limit) return rows
      }
    },
    async insert(table, row) {
      const { data, error } = await sb.from(table).insert(row).select('id').single()
      if (error) throw error
      return data.id as string
    },
    async update(table, id, row) {
      const { data, error } = await sb.from(table).update(row).eq('id', id).select('id')
      if (error) throw error
      if (!data.length) throw new Error('This entry no longer exists. It may have been deleted on another device.')
    },
    async remove(table, id) {
      const { error } = await sb.from(table).delete().eq('id', id)
      if (error) throw error
    },
    async rpc<T>(fn: string, args: Record<string, unknown>) {
      const { data, error } = await sb.rpc(fn, args)
      if (error) throw error
      return data as T
    },
    async uploadImage(path, file) {
      const { error } = await sb.storage.from(BUCKET).upload(path, file, { contentType: file.type })
      if (error) throw error
    },
    async imageUrls(paths) {
      if (!paths.length) return []
      const { data, error } = await sb.storage.from(BUCKET).createSignedUrls(paths, 3600)
      if (error) throw error
      return data.map((d) => d.signedUrl ?? '')
    },
    async removeImages(paths) {
      if (!paths.length) return
      const { error } = await sb.storage.from(BUCKET).remove(paths)
      if (error) throw error
    },
    subscribe(onChange) {
      const channel = sb.channel('db-changes')
      for (const table of LIVE_TABLES) channel.on('postgres_changes', { event: '*', schema: 'public', table }, onChange)
      // Refresh on every (re)connect: changes made while disconnected are not replayed.
      channel.subscribe((status) => { if (status === 'SUBSCRIBED') onChange() })
      return () => { void sb.removeChannel(channel) }
    },
  }
}
