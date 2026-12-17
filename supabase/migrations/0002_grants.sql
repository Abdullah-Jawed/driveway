-- ===========================================================================
-- API role grants
-- Supabase's PostgREST roles need table privileges on top of RLS. Row Level
-- Security still decides which rows they see: `anon` gets no table grants at
-- all, and `authenticated` only passes the policies in 0001_init.sql.
-- Safe to run more than once.
-- ===========================================================================

grant usage on schema public to anon, authenticated, service_role;

grant all privileges on all tables in schema public to authenticated, service_role;
grant all privileges on all sequences in schema public to authenticated, service_role;
grant all privileges on all routines in schema public to authenticated, service_role;

-- Anything created later gets the same treatment.
alter default privileges in schema public
  grant all privileges on tables to authenticated, service_role;
alter default privileges in schema public
  grant all privileges on sequences to authenticated, service_role;
alter default privileges in schema public
  grant all privileges on routines to authenticated, service_role;
