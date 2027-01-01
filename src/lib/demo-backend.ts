/**
 * Demo mode (npm run demo): runs the real SQL migrations on PostgreSQL inside the browser.
 * Data is sample data, kept in memory, and resets on reload. Never part of a production build.
 */
import { PGlite, types } from '@electric-sql/pglite'
import type { Backend, Row, Session } from './backend'
import { addDays, todayIST } from './format'

const migrations = import.meta.glob('../../supabase/migrations/*.sql', { query: '?raw', import: 'default', eager: true }) as Record<string, string>
const USER = '00000000-0000-0000-0000-000000000001'
const SESSION: Session = { userId: USER, email: 'owner@example.com' }
const ident = (s: string) => {
  if (!/^[a-z_]+$/.test(s)) throw new Error(`Bad name: ${s}`)
  return `"${s}"`
}
const OPS = { eq: '=', gte: '>=', lte: '<=', lt: '<', gt: '>' }

async function start() {
  const asText = (v: string) => v
  const db = new PGlite({ parsers: { [types.NUMERIC]: Number, [types.INT8]: Number, [types.DATE]: asText, [types.TIMESTAMPTZ]: asText } })
  await db.exec(`
    create role anon; create role authenticated; create schema auth; create schema storage;
    create table auth.users (id uuid primary key);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('app.uid', true), '')::uuid $$;
    grant usage on schema auth, storage to authenticated;
    create table storage.buckets (id text primary key, name text, public bool, file_size_limit bigint, allowed_mime_types text[]);
    create table storage.objects (bucket_id text, name text);
    create publication supabase_realtime;`)
  for (const file of Object.keys(migrations).sort()) await db.exec(migrations[file])
  await db.exec(`
    insert into auth.users values ('${USER}');
    insert into public.app_users (user_id, full_name) values ('${USER}', 'Demo owner');
    select set_config('app.uid', '${USER}', false); set role authenticated;`)
  await seed(db)
  return db
}

async function seed(db: PGlite) {
  const today = todayIST()
  for (let i = 75; i >= 1; i--) {
    const total = 2600 + ((i * 737) % 2900)
    const cash = Math.round((total * (30 + ((i * 13) % 35))) / 100)
    await db.query('insert into daily_sales (sale_date, total_amount, cash_amount, upi_amount) values ($1,$2,$3,$4)', [addDays(today, -i), total, cash, total - cash])
  }
  const expenses: [number, string, number, string, string | null][] = [
    [62, 'Rent', 9000, 'bank', null], [31, 'Rent', 9000, 'bank', null], [40, 'Electricity', 1840, 'upi', null], [9, 'Electricity', 1765, 'upi', null],
    [30, 'Other', 8000, 'cash', null], [6, 'Maintenance', 350, 'cash', 'Shutter repair'], [2, 'Miscellaneous', 120, 'cash', null], [0, 'Miscellaneous', 80, 'cash', null],
  ]
  for (const [ago, cat, amount, mode, note] of expenses)
    await db.query('insert into expenses (expense_date, category_id, amount, payment_mode, note) select $1, id, $3, $4, $5 from expense_categories where name = $2', [addDays(today, -ago), cat, amount, mode, note])

  const agency = async (name: string, terms: number, opening: number) =>
    (await db.query<{ id: string }>('insert into agencies (name, payment_terms_days, opening_balance, opening_balance_date) values ($1,$2,$3,$4) returning id', [name, terms, opening, addDays(today, -80)])).rows[0].id
  const dabur = await agency('Dabur', 30, 0)
  const second = await agency('Sample Agency A', 15, 4000)
  const third = await agency('Sample Agency B', 45, 0)
  const bill = (a: string, no: string, ago: number, total: number, paid: number, due: number) =>
    db.query('select save_purchase($1,$2,$3,$4,$5,$6,$7)', [a, no, addDays(today, -ago), total, paid, paid ? 'upi' : null, addDays(today, due - ago)])
  await bill(dabur, 'DB-0988', 48, 8200, 8200, 30)
  await bill(second, 'A-311', 35, 6400, 0, 15)
  await bill(third, 'B-72', 12, 5150, 0, 45)
  await bill(dabur, 'DB-1025', 1, 12500, 5000, 30)
  await db.query("insert into agency_payments (agency_id, payment_date, amount, payment_mode, reference_no) values ($1,$2,7000,'bank','NEFT-SAMPLE')", [second, addDays(today, -4)])
  const meds = [{ name: 'Triphala churna', dosage: '1 teaspoon', times: ['night'], food: 'after' }, { name: 'Ashwagandha tablet', dosage: '1 tablet', times: ['morning', 'night'], food: 'after' }]
  const add = async (name: string, age: number, conditions: string, ago: number, medicines: unknown[]) =>
    (await db.query<{ id: string }>('select add_patient($1,$2,null,$3,$4,$5,null) id', [name, age, conditions, addDays(today, -ago), medicines])).rows[0].id
  const first = await add('Sample Patient A', 52, 'High blood pressure, acidity', 24, meds.slice(0, 1))
  await db.query('insert into patient_visits (patient_id, visit_date, medicines, note) values ($1,$2,$3,$4)', [first, addDays(today, -3), meds, 'Come back after 15 days'])
  await add('Sample Patient B', 34, 'Cough', 8, [{ name: 'Sitopaladi churna', dosage: 'Half teaspoon with honey', times: ['morning', 'evening'], food: '' }])

  const lend = async (name: string, amount: number, ago: number, months: number | null, type: string, rate: number | null, back: number | null) =>
    (await db.query<{ id: string }>('insert into udhar (person_name, amount, given_date, months, return_type, interest_rate, rate_per, return_amount) values ($1,$2,$3,$4,$5,$6,$7,$8) returning id', [name, amount, addDays(today, -ago), months, type, rate, rate ? 'month' : null, back])).rows[0].id
  await lend('Sample Person A', 10000, 5, 1, 'fixed', null, 15000)
  const late = await lend('Sample Person B', 20000, 100, 3, 'interest', 2, null)
  await db.query("insert into udhar_repayments (udhar_id, paid_date, amount, payment_mode) values ($1,$2,8000,'upi')", [late, addDays(today, -20)])
  await lend('Sample Person C', 1500, 12, null, 'same', null, null)
}

export function createDemoBackend(): Backend {
  const db = start()
  const images = new Map<string, string>()
  const changes = new Set<() => void>()
  const auth = new Set<(s: Session | null, r: boolean) => void>()
  let session: Session | null = sessionStorage.getItem('demo-session') ? SESSION : null
  const changed = () => changes.forEach((cb) => cb())
  const setSession = (s: Session | null) => {
    session = s
    if (s) sessionStorage.setItem('demo-session', '1')
    else sessionStorage.removeItem('demo-session')
    auth.forEach((cb) => cb(s, false))
  }
  const query = async <T,>(sql: string, params: unknown[] = []) => (await (await db).query<T>(sql, params)).rows

  return {
    demo: true,
    getSession: async () => session,
    onAuthChange(cb) { auth.add(cb); return () => auth.delete(cb) },
    async signIn() { setSession(SESSION) },
    async signOut() { setSession(null) },
    async sendPasswordReset() {},
    async changePassword() {},
    isOwner: async () => true,
    async list<T>(source: string, { filters = [], order = [], limit }: Parameters<Backend['list']>[1] = {}) {
      const where = filters.map((f, i) => `${ident(f.col)} ${OPS[f.op]} $${i + 1}`).join(' and ')
      const by = order.map(([c, d]) => `${ident(c)} ${d === 'asc' ? 'asc' : 'desc'}`).join(', ')
      return query<T>(`select * from public.${ident(source)}${where && ` where ${where}`}${by && ` order by ${by}`}${limit ? ` limit ${Number(limit)}` : ''}`, filters.map((f) => f.value))
    },
    async insert(table, row) {
      const cols = Object.keys(row)
      const [r] = await query<{ id: string }>(`insert into public.${ident(table)} (${cols.map(ident)}) values (${cols.map((_, i) => `$${i + 1}`)}) returning id`, Object.values(row))
      changed()
      return r.id
    },
    async update(table, id, row) {
      const cols = Object.keys(row)
      await query(`update public.${ident(table)} set ${cols.map((c, i) => `${ident(c)} = $${i + 1}`)} where id = $${cols.length + 1}`, [...Object.values(row), id])
      changed()
    },
    async remove(table, id) {
      await query(`delete from public.${ident(table)} where id = $1`, [id])
      changed()
    },
    async rpc<T>(fn: string, args: Row) {
      const names = Object.keys(args)
      const rows = await query<Row>(`select * from public.${ident(fn)}(${names.map((n, i) => `${ident(n)} => $${i + 1}`)})`, Object.values(args))
      if (fn.startsWith('get_')) return rows as T
      changed()
      return rows[0][fn] as T
    },
    async uploadImage(path, file) { images.set(path, URL.createObjectURL(file)) },
    imageUrls: async (paths) => paths.map((p) => images.get(p) ?? ''),
    async removeImages(paths) { paths.forEach((p) => images.delete(p)) },
    subscribe(cb) { changes.add(cb); return () => changes.delete(cb) },
  }
}
