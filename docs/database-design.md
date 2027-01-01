# Ayush Business Manager: Phase 1 database design

One shop, one owner login, PostgreSQL on Supabase.
The SQL is in `supabase/migrations/`; run the files in name order.

## Tables

| Table | Holds | Main rules |
|---|---|---|
| `app_users` | Who may use the app | Only listed users can see data; cannot be changed from the app |
| `shop_settings` | Shop name, mobile, address | One row only |
| `daily_sales` | One total per day | Cash + UPI must equal Total; one entry per date |
| `expense_categories` | Rent, Electricity and so on | 5 starting categories; hide a used one with `is_active` |
| `expenses` | Date, category, amount, mode, remark | Amount above zero |
| `agencies` | Distributor details and opening balance | Unique name; cannot be deleted once it has bills or payments |
| `purchases` | Bills | Bill number optional; when given, unique within an agency |
| `patients` | Patient register | Name required; age 0 to 120 |
| `patient_visits` | One row per visit or medicine purchase, with its medicines, dosage and timing | Deleted with the patient |
| `udhar` | Money lent to people: amount, months, and what comes back (same amount, simple interest, or a fixed amount) | The total is worked out by the database; kept apart from sales, expenses and reports |
| `udhar_repayments` | Money that came back | Cannot exceed the total; deleted with the udhar |
| `agency_payments` | All money paid to agencies | Payments linked to a bill cannot exceed that bill |
| `bill_images` | Link to each bill photo | A bill can have several photos |

```mermaid
erDiagram
  agencies ||--o{ purchases : "sends bills"
  agencies ||--o{ agency_payments : "is paid"
  purchases |o--o{ agency_payments : "settled by"
  udhar ||--o{ udhar_repayments : "comes back as"
  purchases ||--o{ bill_images : "has photos"
  expense_categories ||--o{ expenses : "groups"
```

## How outstanding works

- "Amount Paid" on the bill form is saved as a row in `agency_payments`, so no payment is counted twice.
- A payment linked to a bill settles that bill.
- An unlinked payment settles the opening balance first, then the oldest bills.
- Agency outstanding = opening balance + bills - payments. A negative figure is an advance.
- Paid amount, outstanding and status are calculated when read, so edits and deletes correct them automatically.
- Deleting a bill also deletes its "Amount Paid" entry. Later payments are kept as unlinked payments to the agency.

## What the app calls

| Name | Used for |
|---|---|
| `save_purchase(...)` | Add or edit a bill together with its Amount Paid |
| `v_purchases` | Purchase list with paid, outstanding, status and overdue flag |
| `v_agency_balances` | Agency list and Outstanding report |
| `v_expenses`, `v_agency_payments` | Expense and payment lists with category, agency and bill names |
| `v_udhar` | Udhar with extra, received, still to get, due date, status and overdue flag |
| `v_agency_ledger` | Ledger with running balance |
| `get_summary(from, to)` | Dashboard cards and Combined Summary |
| `get_summary_series(from, to, 'day' or 'month')` | Graph, daily and monthly reports |

Summary formulas (neither is accounting profit):

- `net_amount` = sales - expenses - agency payments
- `net_cash` = cash sales - cash expenses - cash agency payments

## Security

- Row Level Security is on for every table. Visitors who are not logged in have no access.
- A logged-in user who is not in `app_users` sees nothing.
- Bill photos are in the private `bill-images` bucket: JPEG, PNG or WebP, 1 MB maximum each.

## Handled outside the database

- The app must delete photo files from storage when a bill is deleted; the database removes only the links.
- Database and photo backups need a scheduled job.
- Phase 2 can add products, stock and bill line items as new tables linked to `purchases` and `daily_sales`.
