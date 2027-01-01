import type { Medicine, Udhar } from './types'

const inr = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', minimumFractionDigits: 0, maximumFractionDigits: 2 })
const compact = new Intl.NumberFormat('en-IN', { notation: 'compact', maximumFractionDigits: 1 })
const istDate = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' })

export const money = (n: number) => {
  const s = inr.format(n)
  return Number.isInteger(n) ? s : s.replace(/\.(\d)$/, '.$10')
}
export const moneyShort = (n: number) => compact.format(n)

/** Dates are plain YYYY-MM-DD strings everywhere; "today" is always the shop's day in India. */
export const todayIST = () => istDate.format(new Date())
const utc = (d: string) => new Date(`${d}T00:00:00Z`)
const iso = (d: Date) => d.toISOString().slice(0, 10)
export const addDays = (d: string, n: number) => { const x = utc(d); x.setUTCDate(x.getUTCDate() + n); return iso(x) }
export const monthStart = (d: string, offset = 0) => { const x = utc(d); x.setUTCDate(1); x.setUTCMonth(x.getUTCMonth() + offset); return iso(x) }
/** Same day of a later month, or that month's last day. The database counts months the same way. */
export const addMonths = (d: string, n: number) => { const first = monthStart(d, n), last = addDays(monthStart(first, 1), -1); const same = first.slice(0, 8) + d.slice(8); return same > last ? last : same }
export const daysBetween = (a: string, b: string) => Math.round((utc(b).getTime() - utc(a).getTime()) / 86_400_000)
export const date = (d: string | null) => (d ? d.split('-').reverse().join('/') : '')
const part = (o: Intl.DateTimeFormatOptions) => (d: string) => utc(d).toLocaleDateString('en-IN', { ...o, timeZone: 'UTC' })
export const longDate = part({ weekday: 'long', day: 'numeric', month: 'long' })
export const shortDate = part({ day: 'numeric', month: 'short' })
export const monthName = part({ month: 'long', year: 'numeric' })
export const shortMonth = part({ month: 'short' })

export const MODES = [['cash', 'Cash'], ['upi', 'UPI'], ['bank', 'Bank'], ['other', 'Other']] as const
export const modeName = (m: string | null) => MODES.find(([v]) => v === m)?.[1] ?? ''
export const STATUS = { paid: 'Paid', partially_paid: 'Partially paid', pending: 'Unpaid' } as const
/** Handwritten bills may have no number, so those are named by their date. */
export const billName = (b: { bill_no: string | null; bill_date: string | null }) => (b.bill_no ? `bill ${b.bill_no}` : `bill dated ${date(b.bill_date)}`)
export const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

export const TIMES = [['morning', 'Morning'], ['afternoon', 'Afternoon'], ['evening', 'Evening'], ['night', 'Night']] as const
export const FOOD = [['', 'Any time'], ['before', 'Before food'], ['after', 'After food'], ['with', 'With food']] as const
export const timing = (m: Medicine) => [TIMES.filter(([k]) => m.times.includes(k)).map(([, n]) => n).join(', '), m.food && FOOD.find(([k]) => k === m.food)?.[1].toLowerCase()].filter(Boolean).join(', ')

export const monthsText = (n: number) => `${n} ${n === 1 ? 'month' : 'months'}`
export const udharTerms = (u: Pick<Udhar, 'return_type' | 'interest_rate' | 'rate_per' | 'months'>) =>
  u.return_type === 'interest' ? `Interest ${u.interest_rate}% a ${u.rate_per} for ${monthsText(u.months!)}` : u.return_type === 'fixed' ? 'Agreed extra' : 'Same amount back'
/** Simple interest in paise. The rate is in hundredths of a percent. The same sum as in the database. */
export const interest = (paise: number, rate: number, per: string, months: number) => Math.round((paise * rate * months) / (per === 'year' ? 120_000 : 10_000))

/** Money typed by the user, as whole paise so that sums are exact. Null when not a valid amount. */
export function toPaise(text: string): number | null {
  const t = text.replace(/[,\s₹]/g, '')
  if (!/^\d{1,10}(\.\d{0,2})?$/.test(t)) return null
  return Math.round(Number(t) * 100)
}
export const fromPaise = (p: number) => p / 100
