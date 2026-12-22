-- ===========================================================================
-- 0003 — countries become data, not code
--
-- Until now "New Zealand" meant NZD and anything else meant USD, written into
-- a database trigger and into half a dozen places in the app. Adding a third
-- country was a code change. After this migration a country is a row: its
-- currency, dial code and clock live with it, and the app reads them.
--
-- Safe to run against the live database while the current app is serving:
-- every change here is additive or widening, and the columns the old code
-- reads keep their values.
-- ===========================================================================

-- ---------------------------------------------------------------------------
-- countries
-- ---------------------------------------------------------------------------
create table if not exists public.countries (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  code text,                                    -- ISO-3166 alpha-2: NZ, US, AU
  currency text not null
    constraint countries_currency_format check (currency ~ '^[A-Z]{3}$'),
  phone_code text not null                      -- +64, +1, +61
    constraint countries_phone_code_format check (phone_code ~ '^\+[0-9]{1,4}$'),
  trunk_prefix text,                            -- the 0 a local number carries: '0' in NZ and AU, none in the US
  default_timezone text not null,               -- the clock a new city in this country inherits
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists countries_set_updated_at on public.countries;
create trigger countries_set_updated_at
  before update on public.countries
  for each row execute function public.set_updated_at();

create index if not exists countries_name_idx on public.countries (name);

-- The two we already work in, with the values that were hardcoded before.
insert into public.countries (name, code, currency, phone_code, trunk_prefix, default_timezone, sort_order)
values
  ('New Zealand', 'NZ', 'NZD', '+64', '0', 'Pacific/Auckland', 0),
  ('USA',         'US', 'USD', '+1',  null, 'America/Chicago',  1)
on conflict (name) do nothing;

-- ---------------------------------------------------------------------------
-- bookings.currency: a fixed enum of two cannot hold a third country's money
-- ---------------------------------------------------------------------------
-- The customers view reads bookings.currency, and Postgres will not retype a
-- column a view depends on — so the view steps aside and is rebuilt below,
-- unchanged.
drop view if exists public.customers;

do $$
begin
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'bookings'
      and column_name = 'currency' and data_type = 'USER-DEFINED'
  ) then
    alter table public.bookings alter column currency type text using currency::text;
  end if;
end $$;

create or replace view public.customers
with (security_invoker = true) as
select
  b.phone,
  (array_agg(b.customer_name order by b.booking_date desc, b.booking_time desc))[1] as customer_name,
  (array_agg(b.address order by b.booking_date desc, b.booking_time desc))[1] as address,
  (array_agg(b.city order by b.booking_date desc, b.booking_time desc))[1] as city,
  (array_agg(b.state order by b.booking_date desc, b.booking_time desc))[1] as state,
  (array_agg(b.country order by b.booking_date desc, b.booking_time desc))[1] as country,
  (array_agg(b.vehicle order by b.booking_date desc, b.booking_time desc))[1] as last_vehicle,
  b.currency,
  count(*) as bookings_count,
  count(*) filter (where b.job_status = 'done') as jobs_done,
  coalesce(sum(b.total_amount) filter (where b.job_status = 'done'), 0) as lifetime_value,
  coalesce(sum(b.total_amount) filter (where b.job_status = 'done' and b.payment_status = 'unpaid'), 0) as outstanding,
  max(b.booking_date) as last_booking_date,
  min(b.booking_date) as first_booking_date
from public.bookings b
where b.deleted_at is null
group by b.phone, b.currency;

grant select on public.customers to authenticated;

alter table public.bookings drop constraint if exists bookings_currency_format;
alter table public.bookings add constraint bookings_currency_format
  check (currency ~ '^[A-Z]{3}$');

-- ---------------------------------------------------------------------------
-- services / addons: one price per currency, instead of a column per currency
--
-- `prices` is { "NZD": 230, "USD": 230 }. The old default_price_nzd /
-- price_usd columns are left in place and seeded from here on, so the
-- currently deployed app keeps reading what it expects; nothing new reads
-- them, and a later migration can drop them.
-- ---------------------------------------------------------------------------
alter table public.services add column if not exists prices jsonb not null default '{}'::jsonb;
alter table public.addons   add column if not exists prices jsonb not null default '{}'::jsonb;

update public.services
   set prices = jsonb_build_object('NZD', default_price_nzd, 'USD', default_price_usd)
 where prices = '{}'::jsonb;

update public.addons
   set prices = jsonb_build_object('NZD', price_nzd, 'USD', price_usd)
 where prices = '{}'::jsonb;

-- ---------------------------------------------------------------------------
-- The booking trigger reads the country's currency instead of guessing it
-- ---------------------------------------------------------------------------
create or replace function public.bookings_before_write()
returns trigger
language plpgsql
as $$
declare
  country_currency text;
  reprice boolean := false;
begin
  new.addons_total := coalesce((
    select sum(coalesce((item ->> 'price')::numeric, 0))
    from jsonb_array_elements(new.addons) as item
  ), 0);

  -- The country decides the currency, and it is settled here rather than
  -- trusted from the client: a booking can never be filed under the wrong
  -- money. It is re-read only when the row is new or its country moved, so
  -- history stays frozen if a country's currency is ever corrected.
  -- (OLD does not exist on INSERT, hence the branch rather than one
  -- condition: PL/pgSQL does not promise to stop at the first OR.)
  if tg_op = 'INSERT' then
    reprice := true;
  elsif new.country is distinct from old.country or new.currency is null then
    reprice := true;
  end if;

  if reprice then
    select c.currency into country_currency
      from public.countries c
     where c.name = new.country;

    if country_currency is null then
      raise exception 'No currency configured for country "%". Add it under Settings first.', new.country;
    end if;

    new.currency := country_currency;
  end if;

  new.customer_name := regexp_replace(btrim(new.customer_name), '\s+', ' ', 'g');
  new.phone := btrim(new.phone);

  if tg_op = 'INSERT' then
    new.created_by := coalesce(new.created_by, auth.uid());
    new.updated_by := coalesce(new.updated_by, auth.uid());
  else
    new.created_by := old.created_by;
    new.updated_by := coalesce(auth.uid(), new.updated_by);
    new.updated_at := now();
  end if;

  return new;
end $$;

-- ---------------------------------------------------------------------------
-- Row level security — same rule as every other shared table
-- ---------------------------------------------------------------------------
alter table public.countries enable row level security;

drop policy if exists "countries full access for authenticated" on public.countries;
create policy "countries full access for authenticated"
  on public.countries
  for all
  to authenticated
  using (true)
  with check (true);

grant select, insert, update, delete on public.countries to authenticated;
