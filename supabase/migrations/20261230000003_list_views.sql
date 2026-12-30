-- List views with names included, used by the app screens and reports.
create view public.v_expenses with (security_invoker = true) as
select e.id, e.expense_date, e.category_id, c.name as category_name, e.amount,
       e.payment_mode, e.note, e.created_at
from public.expenses e join public.expense_categories c on c.id = e.category_id;

create view public.v_agency_payments with (security_invoker = true) as
select y.id, y.agency_id, a.name as agency_name, y.purchase_id, p.bill_no, y.is_bill_payment,
       y.payment_date, y.amount, y.payment_mode, y.reference_no, y.note, y.created_at
from public.agency_payments y
join public.agencies a on a.id = y.agency_id
left join public.purchases p on p.id = y.purchase_id;

revoke all on public.v_expenses, public.v_agency_payments from anon, authenticated;
grant select on public.v_expenses, public.v_agency_payments to authenticated;
