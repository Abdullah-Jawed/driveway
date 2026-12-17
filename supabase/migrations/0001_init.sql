-- ===========================================================================
-- Driveway Detail — booking dashboard schema
-- Run this once in the Supabase SQL Editor (or via the Supabase CLI).
-- Safe to re-run: every object is created with IF NOT EXISTS / OR REPLACE.
-- ===========================================================================

create extension if not exists "pgcrypto";

-- ---------------------------------------------------------------------------
-- Enums
-- ---------------------------------------------------------------------------
do $$ begin
  create type job_status as enum ('pending', 'reschedule', 'done', 'cancelled');
exception when duplicate_object then null; end $$;

do $$ begin
  create type payment_status as enum ('paid', 'unpaid');
exception when duplicate_object then null; end $$;

-- Only asked for when a booking is cancelled, so we can track how many jobs
-- fall over because of the technician rather than the client.
do $$ begin
  create type cancellation_reason as enum ('cancelled_by_client', 'cancelled_by_technician');
exception when duplicate_object then null; end $$;

do $$ begin
  create type currency_code as enum ('NZD', 'USD');
exception when duplicate_object then null; end $$;

do $$ begin
  create type booking_source as enum ('manual', 'whatsapp_paste', 'import');
exception when duplicate_object then null; end $$;

-- ---------------------------------------------------------------------------
-- Shared helpers
-- ---------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- profiles — one row per auth user (exactly two users for this business)
-- ---------------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null default 'Driveway Detail',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists profiles_set_updated_at on public.profiles;
create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

-- Create the profile row automatically whenever a user is added in the
-- Supabase dashboard. display_name comes from the user's metadata if set.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, display_name)
  values (
    new.id,
    coalesce(
      nullif(new.raw_user_meta_data ->> 'display_name', ''),
      nullif(new.raw_user_meta_data ->> 'full_name', ''),
      split_part(new.email, '@', 1)
    )
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- locations — country / state / city tree behind the linked dropdowns
-- ---------------------------------------------------------------------------
create table if not exists public.locations (
  id uuid primary key default gen_random_uuid(),
  country text not null,
  country_code text,
  state text not null,
  state_code text,
  city text not null,
  timezone text not null,
  is_custom boolean not null default false,
  created_at timestamptz not null default now(),
  constraint locations_unique_city unique (country, state, city)
);

create index if not exists locations_country_idx on public.locations (country);
create index if not exists locations_country_state_idx on public.locations (country, state);
create index if not exists locations_city_idx on public.locations (city);

-- ---------------------------------------------------------------------------
-- services / addons / technicians
-- ---------------------------------------------------------------------------
create table if not exists public.services (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  default_price_nzd numeric(10, 2) not null default 0,
  default_price_usd numeric(10, 2) not null default 0,
  is_active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists services_set_updated_at on public.services;
create trigger services_set_updated_at
  before update on public.services
  for each row execute function public.set_updated_at();

create table if not exists public.addons (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  price_nzd numeric(10, 2) not null default 0,
  price_usd numeric(10, 2) not null default 0,
  is_active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists addons_set_updated_at on public.addons;
create trigger addons_set_updated_at
  before update on public.addons
  for each row execute function public.set_updated_at();

create table if not exists public.technicians (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  phone text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists technicians_set_updated_at on public.technicians;
create trigger technicians_set_updated_at
  before update on public.technicians
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- app_settings — small key/value store (default calendar duration, ...)
-- ---------------------------------------------------------------------------
create table if not exists public.app_settings (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users (id) on delete set null
);

drop trigger if exists app_settings_set_updated_at on public.app_settings;
create trigger app_settings_set_updated_at
  before update on public.app_settings
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- bookings
-- ---------------------------------------------------------------------------
create sequence if not exists public.bookings_booking_number_seq as integer start with 1;

create table if not exists public.bookings (
  id uuid primary key default gen_random_uuid(),
  booking_number integer not null unique default nextval('public.bookings_booking_number_seq'),

  -- Local date + time of the job. Never converted to UTC: "today" is resolved
  -- in the timezone of the booking's location.
  booking_date date not null,
  booking_time time not null,

  customer_name text not null,
  phone text not null,                      -- always text (NZ numbers keep their leading 0)
  address text not null,
  city text not null,
  state text not null,
  postcode text,
  country text not null,
  currency currency_code not null,          -- frozen on the row so history never changes

  vehicle text not null,                    -- single free-text field, e.g. "2024 Toyota Tundra"
  service_name text not null,
  addons jsonb not null default '[]'::jsonb, -- [{ "name": "Seats shampoo", "price": 40 }]

  service_price numeric(10, 2) not null default 0,
  addons_total numeric(10, 2) not null default 0,   -- kept in sync by a trigger
  travel_charge numeric(10, 2) not null default 0,
  total_amount numeric(10, 2)
    generated always as (service_price + addons_total + travel_charge) stored,

  job_status job_status not null default 'pending',
  cancellation_reason cancellation_reason,
  payment_status payment_status not null default 'unpaid',

  notes text,
  assigned_technician_id uuid references public.technicians (id) on delete set null,
  source booking_source not null default 'manual',

  created_by uuid references auth.users (id) on delete set null,
  updated_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,

  -- A reason is required exactly when the job is cancelled, and never otherwise.
  constraint bookings_cancellation_reason_matches_status
    check ((cancellation_reason is not null) = (job_status = 'cancelled')),
  constraint bookings_addons_is_array check (jsonb_typeof(addons) = 'array'),
  constraint bookings_prices_not_negative
    check (service_price >= 0 and addons_total >= 0 and travel_charge >= 0)
);

create index if not exists bookings_booking_date_idx on public.bookings (booking_date);
create index if not exists bookings_country_idx on public.bookings (country);
create index if not exists bookings_state_idx on public.bookings (state);
create index if not exists bookings_city_idx on public.bookings (city);
create index if not exists bookings_job_status_idx on public.bookings (job_status);
create index if not exists bookings_payment_status_idx on public.bookings (payment_status);
create index if not exists bookings_cancellation_reason_idx on public.bookings (cancellation_reason);
create index if not exists bookings_phone_idx on public.bookings (phone);
create index if not exists bookings_deleted_at_idx on public.bookings (deleted_at);
create index if not exists bookings_country_date_idx on public.bookings (country, booking_date);
create index if not exists bookings_technician_idx on public.bookings (assigned_technician_id);
-- Free-text search over the fields the search box covers.
create index if not exists bookings_search_idx on public.bookings
  using gin (to_tsvector('simple',
    coalesce(customer_name, '') || ' ' || coalesce(phone, '') || ' ' ||
    coalesce(vehicle, '') || ' ' || coalesce(address, '')));

-- addons_total always mirrors the addons array; currency follows the country
-- unless it was set explicitly; audit columns are filled from the session.
create or replace function public.bookings_before_write()
returns trigger
language plpgsql
as $$
begin
  new.addons_total := coalesce((
    select sum(coalesce((item ->> 'price')::numeric, 0))
    from jsonb_array_elements(new.addons) as item
  ), 0);

  if new.currency is null then
    new.currency := case when new.country = 'New Zealand' then 'NZD'::currency_code
                         else 'USD'::currency_code end;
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
end;
$$;

drop trigger if exists bookings_before_write on public.bookings;
create trigger bookings_before_write
  before insert or update on public.bookings
  for each row execute function public.bookings_before_write();

-- ---------------------------------------------------------------------------
-- booking_activity — who changed what, shown in the booking detail
-- ---------------------------------------------------------------------------
create table if not exists public.booking_activity (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.bookings (id) on delete cascade,
  actor_id uuid references auth.users (id) on delete set null,
  action text not null,                 -- created | updated | status_changed | payment_changed | deleted | restored
  changes jsonb not null default '{}'::jsonb,  -- { "field": { "from": ..., "to": ... } }
  created_at timestamptz not null default now()
);

create index if not exists booking_activity_booking_idx
  on public.booking_activity (booking_id, created_at desc);

create or replace function public.log_booking_activity()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  changed jsonb := '{}'::jsonb;
  action_name text;
  old_json jsonb;
  new_json jsonb;
  field text;
  ignored text[] := array['updated_at', 'updated_by', 'created_at', 'created_by', 'id', 'total_amount'];
begin
  if tg_op = 'INSERT' then
    insert into public.booking_activity (booking_id, actor_id, action, changes)
    values (new.id, auth.uid(), 'created',
            jsonb_build_object('booking_number', new.booking_number));
    return new;
  end if;

  old_json := to_jsonb(old);
  new_json := to_jsonb(new);

  for field in select jsonb_object_keys(new_json) loop
    if field = any (ignored) then
      continue;
    end if;
    if (old_json -> field) is distinct from (new_json -> field) then
      changed := changed || jsonb_build_object(
        field, jsonb_build_object('from', old_json -> field, 'to', new_json -> field));
    end if;
  end loop;

  if changed = '{}'::jsonb then
    return new;
  end if;

  if old.deleted_at is null and new.deleted_at is not null then
    action_name := 'deleted';
  elsif old.deleted_at is not null and new.deleted_at is null then
    action_name := 'restored';
  elsif changed ? 'job_status' then
    action_name := 'status_changed';
  elsif changed ? 'payment_status' then
    action_name := 'payment_changed';
  else
    action_name := 'updated';
  end if;

  insert into public.booking_activity (booking_id, actor_id, action, changes)
  values (new.id, auth.uid(), action_name, changed);

  return new;
end;
$$;

drop trigger if exists bookings_log_activity on public.bookings;
create trigger bookings_log_activity
  after insert or update on public.bookings
  for each row execute function public.log_booking_activity();

-- ---------------------------------------------------------------------------
-- Row Level Security
-- Shared business data: both users read and write everything. Nothing is
-- readable without a session, and the service role key bypasses RLS entirely
-- (used only by the one-time Excel import script).
-- ---------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.locations enable row level security;
alter table public.services enable row level security;
alter table public.addons enable row level security;
alter table public.technicians enable row level security;
alter table public.app_settings enable row level security;
alter table public.bookings enable row level security;
alter table public.booking_activity enable row level security;

-- profiles: everyone signed in can read both names; you may only edit your own.
drop policy if exists "profiles readable by authenticated" on public.profiles;
create policy "profiles readable by authenticated"
  on public.profiles for select to authenticated using (true);

drop policy if exists "profiles updatable by owner" on public.profiles;
create policy "profiles updatable by owner"
  on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

drop policy if exists "profiles insertable by owner" on public.profiles;
create policy "profiles insertable by owner"
  on public.profiles for insert to authenticated with check (id = auth.uid());

-- Shared tables: full access for any signed-in user.
do $$
declare
  t text;
begin
  foreach t in array array['locations', 'services', 'addons', 'technicians', 'app_settings', 'bookings']
  loop
    execute format('drop policy if exists %I on public.%I', t || ' full access for authenticated', t);
    execute format(
      'create policy %I on public.%I for all to authenticated using (true) with check (true)',
      t || ' full access for authenticated', t);
  end loop;
end $$;

-- Activity log: readable and appendable, never editable or deletable.
drop policy if exists "activity readable by authenticated" on public.booking_activity;
create policy "activity readable by authenticated"
  on public.booking_activity for select to authenticated using (true);

drop policy if exists "activity insertable by authenticated" on public.booking_activity;
create policy "activity insertable by authenticated"
  on public.booking_activity for insert to authenticated with check (true);

-- ---------------------------------------------------------------------------
-- Customers view — derived from bookings, grouped by phone number
-- ---------------------------------------------------------------------------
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

-- ---------------------------------------------------------------------------
-- Backfill: if the two users were created before this migration ran, give
-- them a profile row now (the trigger only fires for new users).
-- ---------------------------------------------------------------------------
insert into public.profiles (id, display_name)
select u.id,
       coalesce(
         nullif(u.raw_user_meta_data ->> 'display_name', ''),
         nullif(u.raw_user_meta_data ->> 'full_name', ''),
         split_part(u.email, '@', 1)
       )
from auth.users u
on conflict (id) do nothing;

-- ---------------------------------------------------------------------------
-- API role grants (see 0002_grants.sql for the standalone version)
-- RLS still decides which rows are visible; `anon` gets no table grants.
-- ---------------------------------------------------------------------------
grant usage on schema public to anon, authenticated, service_role;
grant all privileges on all tables in schema public to authenticated, service_role;
grant all privileges on all sequences in schema public to authenticated, service_role;
grant all privileges on all routines in schema public to authenticated, service_role;
alter default privileges in schema public
  grant all privileges on tables to authenticated, service_role;
alter default privileges in schema public
  grant all privileges on sequences to authenticated, service_role;
alter default privileges in schema public
  grant all privileges on routines to authenticated, service_role;
