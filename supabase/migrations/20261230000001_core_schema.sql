-- Ayush Business Manager - Phase 1 core schema (single shop)
-- Money is numeric(12,2) in rupees. Business dates use Indian time.

-- ---------------------------------------------------------------- helpers
create type public.payment_mode as enum ('cash', 'upi', 'bank', 'other');

create function public.today_ist() returns date
language sql stable set search_path = ''
as $$ select (now() at time zone 'Asia/Kolkata')::date $$;

create function public.set_updated_at() returns trigger
language plpgsql set search_path = ''
as $$ begin new.updated_at := now(); return new; end $$;

-- ---------------------------------------------------------------- access
-- Only users listed here can see any data. Phase 2 can add more roles.
create table public.app_users (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  full_name  text not null,
  role       text not null default 'owner' check (role in ('owner')),
  created_at timestamptz not null default now()
);

create function public.is_owner() returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.app_users
    where user_id = (select auth.uid()) and role = 'owner'
  )
$$;

-- ---------------------------------------------------------------- tables
create table public.shop_settings (
  id         boolean primary key default true check (id),  -- one row only
  shop_name  text not null check (btrim(shop_name) <> ''),
  mobile     text,
  address    text,
  updated_at timestamptz not null default now()
);

create table public.daily_sales (
  id           uuid primary key default gen_random_uuid(),
  sale_date    date not null default public.today_ist() unique,
  total_amount numeric(12,2) not null check (total_amount >= 0),
  cash_amount  numeric(12,2) not null check (cash_amount >= 0),
  upi_amount   numeric(12,2) not null check (upi_amount >= 0),
  note         text,
  created_by   uuid default auth.uid() references auth.users (id) on delete set null,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  constraint daily_sales_breakup_matches check (cash_amount + upi_amount = total_amount)
);

create table public.expense_categories (
  id         uuid primary key default gen_random_uuid(),
  name       text not null check (btrim(name) <> ''),
  sort_order int not null default 0,
  is_active  boolean not null default true
);
create unique index expense_categories_name_key on public.expense_categories (lower(btrim(name)));

create table public.expenses (
  id           uuid primary key default gen_random_uuid(),
  expense_date date not null default public.today_ist(),
  category_id  uuid not null references public.expense_categories (id) on delete restrict,
  amount       numeric(12,2) not null check (amount > 0),
  payment_mode public.payment_mode not null,
  note         text,
  created_by   uuid default auth.uid() references auth.users (id) on delete set null,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index expenses_date_idx on public.expenses (expense_date desc);
create index expenses_category_idx on public.expenses (category_id);

create table public.agencies (
  id                   uuid primary key default gen_random_uuid(),
  name                 text not null check (btrim(name) <> ''),
  contact_person       text,
  mobile               text,
  address              text,
  payment_terms_days   int check (payment_terms_days between 0 and 365),
  -- Amount owed before using this app. Negative means an advance was paid.
  opening_balance      numeric(12,2) not null default 0,
  opening_balance_date date not null default public.today_ist(),
  is_active            boolean not null default true,
  created_by           uuid default auth.uid() references auth.users (id) on delete set null,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now()
);
create unique index agencies_name_key on public.agencies (lower(btrim(name)));

create table public.purchases (
  id           uuid primary key default gen_random_uuid(),
  agency_id    uuid not null references public.agencies (id) on delete restrict,
  bill_no      text not null check (btrim(bill_no) <> ''),
  bill_date    date not null default public.today_ist(),
  total_amount numeric(12,2) not null check (total_amount > 0),
  due_date     date,
  note         text,
  created_by   uuid default auth.uid() references auth.users (id) on delete set null,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  constraint purchases_due_after_bill check (due_date >= bill_date),
  constraint purchases_id_agency_key unique (id, agency_id)
);
create unique index purchases_agency_bill_key on public.purchases (agency_id, lower(btrim(bill_no)));
create index purchases_date_idx on public.purchases (bill_date desc);

-- Every rupee paid to an agency is one row here, including money paid with a bill.
-- purchase_id set  = settles that bill.
-- purchase_id null = settles opening balance, then oldest bills first.
create table public.agency_payments (
  id                uuid primary key default gen_random_uuid(),
  agency_id         uuid not null references public.agencies (id) on delete restrict,
  purchase_id       uuid,
  is_bill_payment   boolean not null default false,  -- the "Amount Paid" typed on the bill form
  payment_date      date not null default public.today_ist(),
  amount            numeric(12,2) not null check (amount > 0),
  payment_mode      public.payment_mode not null,
  reference_no      text,
  note              text,
  created_by        uuid default auth.uid() references auth.users (id) on delete set null,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  constraint bill_payment_has_bill check (not is_bill_payment or purchase_id is not null),
  -- The bill must belong to the same agency as the payment.
  constraint agency_payments_purchase_fk foreign key (purchase_id, agency_id)
    references public.purchases (id, agency_id)
    on update cascade on delete set null (purchase_id)
);
create index agency_payments_agency_idx on public.agency_payments (agency_id, payment_date);
create index agency_payments_date_idx on public.agency_payments (payment_date desc);
create index agency_payments_purchase_idx on public.agency_payments (purchase_id);
create unique index one_bill_payment_per_purchase
  on public.agency_payments (purchase_id) where is_bill_payment;

create table public.bill_images (
  id           uuid primary key default gen_random_uuid(),
  purchase_id  uuid not null references public.purchases (id) on delete cascade,
  storage_path text not null unique,
  size_bytes   int not null check (size_bytes > 0),
  created_at   timestamptz not null default now()
);
create index bill_images_purchase_idx on public.bill_images (purchase_id);

-- ---------------------------------------------------------------- triggers
do $$
declare t text;
begin
  foreach t in array array['shop_settings','daily_sales','expenses','agencies','purchases','agency_payments'] loop
    execute format('create trigger set_updated_at before update on public.%I
                    for each row execute function public.set_updated_at()', t);
  end loop;
end $$;

-- Payments linked to a bill can never exceed that bill.
create function public.check_bill_not_overpaid() returns trigger
language plpgsql set search_path = ''
as $$
declare
  v_purchase uuid;
  v_total numeric;
  v_paid numeric;
begin
  if tg_table_name = 'purchases' then v_purchase := new.id;
  else v_purchase := new.purchase_id;
  end if;
  if v_purchase is null then return null; end if;

  select total_amount into v_total from public.purchases where id = v_purchase for update;
  select coalesce(sum(amount), 0) into v_paid
    from public.agency_payments where purchase_id = v_purchase;
  if v_paid > v_total then
    raise exception 'Payments (%) are more than the bill amount (%)', v_paid, v_total
      using errcode = 'check_violation';
  end if;
  return null;
end $$;

create constraint trigger payment_not_over_bill
  after insert or update on public.agency_payments
  deferrable initially immediate
  for each row execute function public.check_bill_not_overpaid();

create constraint trigger bill_not_under_payments
  after update on public.purchases
  deferrable initially immediate
  for each row execute function public.check_bill_not_overpaid();

-- Deleting a bill removes its "Amount Paid" entry. Later payments are kept
-- and become unlinked payments to the agency.
create function public.delete_bill_payment() returns trigger
language plpgsql set search_path = ''
as $$
begin
  delete from public.agency_payments where purchase_id = old.id and is_bill_payment;
  return old;
end $$;

create trigger delete_bill_payment before delete on public.purchases
  for each row execute function public.delete_bill_payment();

-- ---------------------------------------------------------------- save a bill
-- Saves the bill and its "Amount Paid" together. Pass p_id to edit.
create function public.save_purchase(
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
    values (p_agency_id, btrim(p_bill_no), p_bill_date, p_total_amount, p_due_date, p_note)
    returning id into v_id;
  else
    update public.purchases
       set agency_id = p_agency_id, bill_no = btrim(p_bill_no), bill_date = p_bill_date,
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

-- ---------------------------------------------------------------- views
-- Paid, outstanding and status are always calculated, never stored.
create view public.v_purchases with (security_invoker = true) as
with linked as (
  select purchase_id, sum(amount) as amount,
         max(amount) filter (where is_bill_payment) as bill_payment_amount,
         max(payment_mode) filter (where is_bill_payment) as bill_payment_mode
  from public.agency_payments where purchase_id is not null group by purchase_id
), unlinked as (
  select agency_id, sum(amount) as amount
  from public.agency_payments where purchase_id is null group by agency_id
), bills as (
  select p.*, a.name as agency_name,
         coalesce(l.amount, 0) as linked_paid,
         coalesce(l.bill_payment_amount, 0) as bill_payment_amount,
         l.bill_payment_mode,
         coalesce(u.amount, 0) - a.opening_balance as pool,
         p.total_amount - coalesce(l.amount, 0) as remaining
  from public.purchases p
  join public.agencies a on a.id = p.agency_id
  left join linked l on l.purchase_id = p.id
  left join unlinked u on u.agency_id = p.agency_id
), queued as (
  select b.*, coalesce(sum(remaining) over (
           partition by agency_id order by bill_date, created_at, id
           rows between unbounded preceding and 1 preceding), 0) as before_this
  from bills b
), settled as (
  select q.*, linked_paid + greatest(0, least(remaining, pool - before_this)) as paid_amount
  from queued q
)
select id, agency_id, agency_name, bill_no, bill_date, due_date, note,
       total_amount, paid_amount,
       total_amount - paid_amount as outstanding_amount,
       case when paid_amount >= total_amount then 'paid'
            when paid_amount > 0 then 'partially_paid'
            else 'pending' end as payment_status,
       (paid_amount < total_amount and due_date < public.today_ist()) is true as is_overdue,
       bill_payment_amount, bill_payment_mode, created_at, updated_at
from settled;

create view public.v_agency_balances with (security_invoker = true) as
select a.id as agency_id, a.name, a.contact_person, a.mobile, a.is_active, a.opening_balance,
       coalesce(p.total, 0) as total_purchases,
       coalesce(y.total, 0) as total_payments,
       a.opening_balance + coalesce(p.total, 0) - coalesce(y.total, 0) as outstanding
from public.agencies a
left join (select agency_id, sum(total_amount) total from public.purchases group by 1) p on p.agency_id = a.id
left join (select agency_id, sum(amount) total from public.agency_payments group by 1) y on y.agency_id = a.id;

-- Running balance covers full history, so a date filter still shows correct balances.
create view public.v_agency_ledger with (security_invoker = true) as
with entries as (
  select id as agency_id, id as entry_id, 'opening' as entry_type, opening_balance_date as entry_date,
         null::text as reference, null::text as note, null::public.payment_mode as payment_mode,
         opening_balance as amount, 0 as sort_group, created_at
  from public.agencies where opening_balance <> 0
  union all
  select agency_id, id, 'bill', bill_date, bill_no, note, null, total_amount, 1, created_at
  from public.purchases
  union all
  select agency_id, id, 'payment', payment_date, reference_no, note, payment_mode, -amount, 2, created_at
  from public.agency_payments
)
select agency_id, entry_id, entry_type, entry_date, reference, note, payment_mode,
       greatest(amount, 0) as increase, greatest(-amount, 0) as decrease,
       sum(amount) over w as running_balance,
       row_number() over w as entry_no
from entries
window w as (partition by agency_id
             order by (sort_group > 0), entry_date, sort_group, created_at, entry_id
             rows unbounded preceding);

-- ---------------------------------------------------------------- dashboard and reports
-- One row per day or month. Days without entries are returned as zero.
create function public.get_summary_series(p_from date, p_to date, p_grain text default 'day')
returns table (
  period date, total_sales numeric, cash_sales numeric, upi_sales numeric,
  total_expenses numeric, total_purchases numeric, agency_payments numeric,
  net_amount numeric, net_cash numeric
)
language plpgsql stable set search_path = ''
as $$
begin
  if p_grain not in ('day', 'month') then
    raise exception 'p_grain must be day or month';
  end if;
  return query
  with tx (d, sales, cash, upi, expense, purchase, payment, cash_out) as (
    select s.sale_date, s.total_amount, s.cash_amount, s.upi_amount, 0::numeric, 0::numeric, 0::numeric, 0::numeric
      from public.daily_sales s where s.sale_date between p_from and p_to
    union all
    select e.expense_date, 0, 0, 0, e.amount, 0, 0, case when e.payment_mode = 'cash' then e.amount else 0 end
      from public.expenses e where e.expense_date between p_from and p_to
    union all
    select b.bill_date, 0, 0, 0, 0, b.total_amount, 0, 0
      from public.purchases b where b.bill_date between p_from and p_to
    union all
    select y.payment_date, 0, 0, 0, 0, 0, y.amount, case when y.payment_mode = 'cash' then y.amount else 0 end
      from public.agency_payments y where y.payment_date between p_from and p_to
  ), periods as (
    select g::date as p from generate_series(
      date_trunc(p_grain, p_from::timestamp), p_to::timestamp, ('1 ' || p_grain)::interval) g
  )
  select periods.p,
         coalesce(sum(sales), 0), coalesce(sum(cash), 0), coalesce(sum(upi), 0),
         coalesce(sum(expense), 0), coalesce(sum(purchase), 0), coalesce(sum(payment), 0),
         coalesce(sum(sales - expense - payment), 0),
         coalesce(sum(cash - cash_out), 0)
  from periods
  left join tx on date_trunc(p_grain, tx.d::timestamp)::date = periods.p
  group by periods.p order by periods.p;
end $$;

-- Totals for a period (dashboard cards, combined summary report).
create function public.get_summary(p_from date, p_to date)
returns table (
  total_sales numeric, cash_sales numeric, upi_sales numeric,
  total_expenses numeric, total_purchases numeric, agency_payments numeric,
  net_amount numeric, net_cash numeric
)
language sql stable set search_path = ''
as $$
  select coalesce(sum(s.total_sales), 0), coalesce(sum(s.cash_sales), 0), coalesce(sum(s.upi_sales), 0),
         coalesce(sum(s.total_expenses), 0), coalesce(sum(s.total_purchases), 0),
         coalesce(sum(s.agency_payments), 0), coalesce(sum(s.net_amount), 0), coalesce(sum(s.net_cash), 0)
  from public.get_summary_series(p_from, p_to, 'day') s
$$;

-- ---------------------------------------------------------------- security
revoke all on all tables in schema public from anon, authenticated;
revoke execute on all functions in schema public from public, anon;
grant usage on schema public to authenticated;
grant execute on all functions in schema public to authenticated;
grant select on all tables in schema public to authenticated;

alter table public.app_users enable row level security;
create policy read_self on public.app_users for select to authenticated
  using (user_id = (select auth.uid()));

do $$
declare t text;
begin
  foreach t in array array['shop_settings','daily_sales','expense_categories','expenses',
                           'agencies','purchases','agency_payments','bill_images'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('grant insert, update, delete on public.%I to authenticated', t);
    execute format('create policy owner_all on public.%I for all to authenticated
                    using ((select public.is_owner())) with check ((select public.is_owner()))', t);
  end loop;
end $$;

-- ---------------------------------------------------------------- starting data
insert into public.shop_settings (shop_name) values ('Ayush Medical');
insert into public.expense_categories (name, sort_order) values
  ('Rent', 1), ('Electricity', 2), ('Salary', 3), ('Transport', 4),
  ('Tea/Food', 5), ('Maintenance', 6), ('Miscellaneous', 7), ('Other', 8);
