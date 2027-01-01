export type PaymentMode = 'cash' | 'upi' | 'bank' | 'other'
export type PaymentStatus = 'paid' | 'partially_paid' | 'pending'

export interface Sale {
  id: string; sale_date: string; total_amount: number; cash_amount: number; upi_amount: number; note: string | null
}
export interface Category { id: string; name: string; sort_order: number; is_active: boolean }
export interface Expense {
  id: string; expense_date: string; category_id: string; category_name: string; amount: number
  payment_mode: PaymentMode; note: string | null
}
export interface Agency {
  id: string; name: string; contact_person: string | null; mobile: string | null; address: string | null
  payment_terms_days: number | null; opening_balance: number; opening_balance_date: string; is_active: boolean
}
export interface AgencyBalance {
  agency_id: string; name: string; contact_person: string | null; mobile: string | null; is_active: boolean
  opening_balance: number; total_purchases: number; total_payments: number; outstanding: number; payment_status: PaymentStatus
}
export interface Purchase {
  id: string; agency_id: string; agency_name: string; bill_no: string | null; bill_date: string; due_date: string | null
  note: string | null; total_amount: number; paid_amount: number; outstanding_amount: number
  payment_status: PaymentStatus; is_overdue: boolean; bill_payment_amount: number; bill_payment_mode: PaymentMode | null
}
export interface Payment {
  id: string; agency_id: string; agency_name: string; purchase_id: string | null; bill_no: string | null; bill_date: string | null
  is_bill_payment: boolean; payment_date: string; amount: number; payment_mode: PaymentMode
  reference_no: string | null; note: string | null
}
export interface LedgerEntry {
  agency_id: string; entry_id: string; entry_type: 'opening' | 'bill' | 'payment'; entry_date: string
  reference: string | null; note: string | null; payment_mode: PaymentMode | null
  increase: number; decrease: number; running_balance: number; entry_no: number
}
export interface Summary {
  total_sales: number; cash_sales: number; upi_sales: number; total_expenses: number
  total_purchases: number; agency_payments: number; net_amount: number; net_cash: number
}
export interface SummaryPoint extends Summary { period: string }
export interface BillImage { id: string; purchase_id: string; storage_path: string; size_bytes: number }
export interface Medicine { name: string; dosage: string; times: string[]; food: string }
export interface Patient {
  id: string; name: string; age: number | null; mobile: string | null; conditions: string | null
  visit_count: number; last_visit: string | null; last_medicines: Medicine[]
}
export interface Visit { id: string; patient_id: string; visit_date: string; medicines: Medicine[]; note: string | null }
/** Money lent to a person. What comes back: the same amount, with simple interest, or one agreed amount. */
export interface Udhar {
  id: string; person_name: string; mobile: string | null; amount: number; given_date: string; months: number | null
  return_type: 'same' | 'interest' | 'fixed'; interest_rate: number | null; rate_per: 'month' | 'year' | null; return_amount: number | null
  payment_mode: PaymentMode; note: string | null
  total_amount: number; extra_amount: number; received: number; remaining: number; due_date: string | null
  payment_status: PaymentStatus; is_overdue: boolean
}
export interface Repayment { id: string; udhar_id: string; paid_date: string; amount: number; payment_mode: PaymentMode; note: string | null }
export interface ShopSettings { id: boolean; shop_name: string; mobile: string | null; address: string | null }
