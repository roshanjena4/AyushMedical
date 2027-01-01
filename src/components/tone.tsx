import { HandCoins, Handshake, IndianRupee, ShoppingBag, Store, UserRound, Wallet, type LucideIcon } from 'lucide-react'
import { cx } from './ui'

/** One colour and one icon per kind of money, the same on every screen. */
export type Tone = 'sale' | 'expense' | 'purchase' | 'payment' | 'agency' | 'patient' | 'udhar'
export const TONE: Record<Tone, { icon: LucideIcon; chip: string; bar: string }> = {
  sale: { icon: IndianRupee, chip: 'bg-sale-soft text-sale', bar: 'bg-sale' },
  expense: { icon: Wallet, chip: 'bg-expense-soft text-expense', bar: 'bg-expense' },
  purchase: { icon: ShoppingBag, chip: 'bg-purchase-soft text-purchase', bar: 'bg-purchase' },
  payment: { icon: HandCoins, chip: 'bg-payment-soft text-payment', bar: 'bg-payment' },
  agency: { icon: Store, chip: 'bg-agency-soft text-agency', bar: 'bg-agency' },
  patient: { icon: UserRound, chip: 'bg-patient-soft text-patient', bar: 'bg-patient' },
  udhar: { icon: Handshake, chip: 'bg-udhar-soft text-udhar', bar: 'bg-udhar' },
}
export function ToneIcon({ tone, small }: { tone: Tone; small?: boolean }) {
  const { icon: Icon, chip } = TONE[tone]
  return <span aria-hidden className={cx('inline-flex shrink-0 items-center justify-center rounded-input', small ? 'size-9' : 'size-11', chip)}><Icon size={small ? 18 : 22} /></span>
}

const INITIAL = [TONE.sale.chip, TONE.purchase.chip, TONE.expense.chip, TONE.payment.chip, TONE.agency.chip]
export function Monogram({ name, large }: { name: string; large?: boolean }) {
  const n = [...name].reduce((s, c) => s + c.charCodeAt(0), 0)
  const words = name.trim().split(/\s+/)
  const letters = (words.length > 1 ? words[0][0] + words.at(-1)![0] : name.trim().slice(0, 2)).toUpperCase()
  return <span aria-hidden className={cx('inline-flex shrink-0 items-center justify-center rounded-full font-display font-bold', large ? 'size-14 text-xl' : 'size-9 text-sm', INITIAL[n % INITIAL.length])}>{letters}</span>
}

/** Thin proportion bar. Always sits beside the numbers it shows, so it is decorative to screen readers. */
export function Meter({ parts, className }: { parts: [share: number, color: string][]; className?: string }) {
  return <span aria-hidden className={cx('flex h-1.5 gap-0.5 overflow-hidden rounded-full bg-paper-3', className)}>{parts.map(([v, c], i) => v > 0 && <span key={i} className={cx('rounded-full', c)} style={{ flexBasis: `${Math.min(100, v * 100)}%` }} />)}</span>
}
