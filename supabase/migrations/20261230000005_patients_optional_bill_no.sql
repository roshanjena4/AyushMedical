-- 1. Bill number is optional (handwritten bills). Numbered bills must still be unique per agency.
-- 2. One payment status per agency, so every screen shows the same colour.
-- 3. Patient register.
-- Runs as one unit: if anything fails, nothing is changed.
begin;

-- ---------------------------------------------------------------- bills without a number
alter table public.purchases alter column bill_no drop not null;

create or replace function public.save_purchase(
  p_agency_id    uuid,
  p_bill_no      text,
  p_bill_date    date,
  p_total_amount numeric,
  p_amount_paid  numeric default 0,
  p_payment_mode public.payment_mode default null,
  p_due_date     date default null,
  p_note         text default null,
  p_id           uuid default null
) returns uuid
language plpgsql set search_path = ''
as $$
declare
  v_id uuid := p_id;
  v_paid numeric := coalesce(p_amount_paid, 0);
begin
  if v_paid < 0 then
    raise exception 'Amount paid cannot be negative' using errcode = 'check_violation';
  end if;
  if v_paid > 0 and p_payment_mode is null then
    raise exception 'Payment mode is required when an amount is paid' using errcode = 'check_violation';
  end if;

  -- Bill and payment may both change, so check them together at the end.
  set constraints public.payment_not_over_bill, public.bill_not_under_payments deferred;

  if v_id is null then
    insert into public.purchases (agency_id, bill_no, bill_date, total_amount, due_date, note)
    values (p_agency_id, nullif(btrim(p_bill_no), ''), p_bill_date, p_total_amount, p_due_date, p_note)
    returning id into v_id;
  else
    update public.purchases
       set agency_id = p_agency_id, bill_no = nullif(btrim(p_bill_no), ''), bill_date = p_bill_date,
           total_amount = p_total_amount, due_date = p_due_date, note = p_note
     where id = v_id;
    if not found then
      raise exception 'Bill not found' using errcode = 'no_data_found';
    end if;
  end if;

  if v_paid = 0 then
    delete from public.agency_payments where purchase_id = v_id and is_bill_payment;
  else
    insert into public.agency_payments
      (agency_id, purchase_id, is_bill_payment, payment_date, amount, payment_mode)
    values (p_agency_id, v_id, true, p_bill_date, v_paid, p_payment_mode)
    on conflict (purchase_id) where is_bill_payment
    do update set payment_date = excluded.payment_date, amount = excluded.amount,
                  payment_mode = excluded.payment_mode;
  end if;

  set constraints public.payment_not_over_bill, public.bill_not_under_payments immediate;
  return v_id;
end $$;

-- The bill date names a bill that has no number.
create or replace view public.v_agency_payments with (security_invoker = true) as
select y.id, y.agency_id, a.name as agency_name, y.purchase_id, p.bill_no, y.is_bill_payment,
       y.payment_date, y.amount, y.payment_mode, y.reference_no, y.note, y.created_at,
       p.bill_date
from public.agency_payments y
join public.agencies a on a.id = y.agency_id
left join public.purchases p on p.id = y.purchase_id;

-- ---------------------------------------------------------------- agency payment status
-- paid = nothing owed. partially_paid = an unpaid bill (or the opening balance) has been paid in part.
-- pending = what is owed has not been paid at all.
create or replace view public.v_agency_balances with (security_invoker = true) as
select a.id as agency_id, a.name, a.contact_person, a.mobile, a.is_active, a.opening_balance,
       coalesce(p.total, 0) as total_purchases,
       coalesce(y.total, 0) as total_payments,
       a.opening_balance + coalesce(p.total, 0) - coalesce(y.total, 0) as outstanding,
       case when a.opening_balance + coalesce(p.total, 0) - coalesce(y.total, 0) <= 0 then 'paid'
            when p.any_part or (y.unlinked > 0 and y.unlinked < a.opening_balance) then 'partially_paid'
            else 'pending' end as payment_status
from public.agencies a
left join (select agency_id, sum(total_amount) total, bool_or(payment_status = 'partially_paid') any_part
           from public.v_purchases group by 1) p on p.agency_id = a.id
left join (select agency_id, sum(amount) total, sum(amount) filter (where purchase_id is null) unlinked
           from public.agency_payments group by 1) y on y.agency_id = a.id;

-- ---------------------------------------------------------------- patients
create table public.patients (
  id         uuid primary key default gen_random_uuid(),
  name       text not null check (btrim(name) <> ''),
  age        int check (age between 0 and 120),
  mobile     text,
  conditions text,
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- One row per visit or medicine purchase, so earlier medicines are never overwritten.
-- medicines: [{"name": "", "dosage": "", "times": ["morning", "night"], "food": "after"}]
create table public.patient_visits (
  id         uuid primary key default gen_random_uuid(),
  patient_id uuid not null references public.patients (id) on delete cascade,
  visit_date date not null default public.today_ist(),
  medicines  jsonb not null default '[]' check (jsonb_typeof(medicines) = 'array'),
  note       text,
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index patient_visits_patient_idx on public.patient_visits (patient_id, visit_date desc);

create trigger set_updated_at before update on public.patients
  for each row execute function public.set_updated_at();
create trigger set_updated_at before update on public.patient_visits
  for each row execute function public.set_updated_at();

-- Saves a new patient and the first visit together.
create function public.add_patient(
  p_name text, p_age int, p_mobile text, p_conditions text,
  p_visit_date date, p_medicines jsonb, p_note text
) returns uuid
language plpgsql set search_path = ''
as $$
declare v_id uuid;
begin
  insert into public.patients (name, age, mobile, conditions)
  values (btrim(p_name), p_age, p_mobile, p_conditions) returning id into v_id;
  insert into public.patient_visits (patient_id, visit_date, medicines, note)
  values (v_id, p_visit_date, p_medicines, p_note);
  return v_id;
end $$;

create view public.v_patients with (security_invoker = true) as
select p.id, p.name, p.age, p.mobile, p.conditions, p.created_at,
       coalesce(c.visits, 0)::int as visit_count, l.visit_date as last_visit,
       coalesce(l.medicines, '[]'::jsonb) as last_medicines
from public.patients p
left join (select patient_id, count(*) visits from public.patient_visits group by 1) c on c.patient_id = p.id
left join (select distinct on (patient_id) patient_id, visit_date, medicines
           from public.patient_visits order by patient_id, visit_date desc, created_at desc) l on l.patient_id = p.id;

-- ---------------------------------------------------------------- security: owner only
alter table public.patients enable row level security;
alter table public.patient_visits enable row level security;
create policy owner_all on public.patients for all to authenticated
  using ((select public.is_owner())) with check ((select public.is_owner()));
create policy owner_all on public.patient_visits for all to authenticated
  using ((select public.is_owner())) with check ((select public.is_owner()));

revoke all on public.patients, public.patient_visits, public.v_patients from anon, authenticated;
grant select, insert, update, delete on public.patients, public.patient_visits to authenticated;
grant select on public.v_patients to authenticated;
revoke execute on function public.add_patient(text, int, text, text, date, jsonb, text) from public, anon;
grant execute on function public.add_patient(text, int, text, text, date, jsonb, text) to authenticated;

alter publication supabase_realtime add table public.patients, public.patient_visits;

commit;
