-- Udhar: money the owner lends to people, and the money that comes back.
-- It is kept apart from the shop's books: it never changes sales, expenses, reports or agency outstanding.
-- Runs as one unit: if anything fails, nothing is changed.
begin;

-- return_type: same     = the same amount comes back
--              interest = simple interest for the agreed months, at interest_rate % per month or per year
--              fixed    = one agreed amount comes back (return_amount)
create table public.udhar (
  id            uuid primary key default gen_random_uuid(),
  person_name   text not null check (btrim(person_name) <> ''),
  mobile        text,
  amount        numeric(12,2) not null check (amount > 0),
  given_date    date not null default public.today_ist(),
  months        int check (months between 1 and 120),
  return_type   text not null default 'same' check (return_type in ('same', 'interest', 'fixed')),
  interest_rate numeric(5,2) check (interest_rate > 0 and interest_rate <= 100),
  rate_per      text check (rate_per in ('month', 'year')),
  return_amount numeric(12,2),
  payment_mode  public.payment_mode not null default 'cash',
  note          text,
  -- Worked out by the database, so every screen shows the same figure.
  total_amount  numeric(14,2) not null generated always as (case return_type
                  when 'interest' then amount + round(amount * interest_rate * months / case rate_per when 'year' then 1200 else 100 end, 2)
                  when 'fixed' then return_amount
                  else amount end) stored,
  created_by    uuid default auth.uid() references auth.users (id) on delete set null,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  constraint udhar_terms check (case return_type
    when 'interest' then interest_rate is not null and rate_per is not null and months is not null and return_amount is null
    when 'fixed' then return_amount is not null and return_amount >= amount and interest_rate is null and rate_per is null
    else interest_rate is null and rate_per is null and return_amount is null end)
);

create table public.udhar_repayments (
  id           uuid primary key default gen_random_uuid(),
  udhar_id     uuid not null references public.udhar (id) on delete cascade,
  paid_date    date not null default public.today_ist(),
  amount       numeric(12,2) not null check (amount > 0),
  payment_mode public.payment_mode not null default 'cash',
  note         text,
  created_by   uuid default auth.uid() references auth.users (id) on delete set null,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index udhar_repayments_udhar_idx on public.udhar_repayments (udhar_id, paid_date desc);

create trigger set_updated_at before update on public.udhar
  for each row execute function public.set_updated_at();
create trigger set_updated_at before update on public.udhar_repayments
  for each row execute function public.set_updated_at();

-- No more can come back than was agreed, and nothing before the money was given.
-- Runs for both tables, so changing the udhar afterwards is checked too.
create function public.check_udhar_received() returns trigger
language plpgsql set search_path = ''
as $$
declare
  v_id uuid;
  v_total numeric;
  v_given date;
  v_received numeric;
  v_first date;
begin
  if tg_table_name = 'udhar' then v_id := new.id; else v_id := new.udhar_id; end if;
  select total_amount, given_date into v_total, v_given from public.udhar where id = v_id for update;
  select sum(amount), min(paid_date) into v_received, v_first from public.udhar_repayments where udhar_id = v_id;
  if v_received > v_total then
    raise exception 'Money received would be more than the udhar total' using errcode = 'check_violation';
  end if;
  if v_first < v_given then
    raise exception 'Money cannot be received before the udhar was given' using errcode = 'check_violation';
  end if;
  return null;
end $$;
create trigger udhar_received_ok after insert or update on public.udhar_repayments
  for each row execute function public.check_udhar_received();
create trigger udhar_received_ok after update on public.udhar
  for each row execute function public.check_udhar_received();

create view public.v_udhar with (security_invoker = true) as
select x.*,
       case when x.remaining = 0 then 'paid' when x.received > 0 then 'partially_paid' else 'pending' end as payment_status,
       x.remaining > 0 and coalesce(x.due_date < public.today_ist(), false) as is_overdue
from (
  select u.id, u.person_name, u.mobile, u.amount, u.given_date, u.months, u.return_type, u.interest_rate, u.rate_per,
         u.return_amount, u.payment_mode, u.note, u.created_at, u.total_amount,
         u.total_amount - u.amount as extra_amount,
         coalesce(r.received, 0) as received,
         u.total_amount - coalesce(r.received, 0) as remaining,
         (u.given_date + make_interval(months => u.months))::date as due_date
  from public.udhar u
  left join (select udhar_id, sum(amount) received from public.udhar_repayments group by 1) r on r.udhar_id = u.id
) x;

-- ---------------------------------------------------------------- security: owner only
alter table public.udhar enable row level security;
alter table public.udhar_repayments enable row level security;
create policy owner_all on public.udhar for all to authenticated
  using ((select public.is_owner())) with check ((select public.is_owner()));
create policy owner_all on public.udhar_repayments for all to authenticated
  using ((select public.is_owner())) with check ((select public.is_owner()));

revoke all on public.udhar, public.udhar_repayments, public.v_udhar from anon, authenticated;
grant select, insert, update, delete on public.udhar, public.udhar_repayments to authenticated;
grant select on public.v_udhar to authenticated;
revoke execute on function public.check_udhar_received() from public, anon, authenticated;

alter publication supabase_realtime add table public.udhar, public.udhar_repayments;

commit;
