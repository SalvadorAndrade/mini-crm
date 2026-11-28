-- A-7b rollback (only with authorization): returns the schema to its state after A-4, A-6, A-5b and A-7 (Auth.js tables
-- `accounts` and `sessions`, column `google_sub`), keeping the A-7 row. Run as `postgres` with psql. One transaction.
-- Supported only before A-7c and before any sign-up: it aborts without changes if the hook function exists or any row is
-- linked. Afterwards poc-a7b-precheck.sql must return its pre-A-7b values again.
\set ON_ERROR_STOP on
begin;
do $$
begin
  if to_regprocedure('public.crm_before_user_created(jsonb)') is not null then
    raise exception 'A-7c hook function present: roll back A-7c first';
  end if;
  if exists (select 1 from public.users where auth_user_id is not null) then
    raise exception 'linked rows present: rollback not supported';
  end if;
end
$$;
alter table public.users rename constraint users_auth_user_id_unique to users_google_sub_unique;
alter table public.users alter column auth_user_id set data type text;
alter table public.users rename column auth_user_id to google_sub;
-- Same definitions as drizzle/0000_auth_tables.sql.
create table public.accounts (
  user_id text not null,
  type text not null,
  provider text not null,
  provider_account_id text not null,
  refresh_token text,
  access_token text,
  expires_at integer,
  token_type text,
  scope text,
  id_token text,
  session_state text,
  constraint accounts_provider_provider_account_id_pk primary key (provider, provider_account_id)
);
create table public.sessions (
  session_token text primary key not null,
  user_id text not null,
  expires timestamp not null
);
alter table public.accounts add constraint accounts_user_id_users_id_fk
  foreign key (user_id) references public.users (id) on delete cascade on update no action;
alter table public.sessions add constraint sessions_user_id_users_id_fk
  foreign key (user_id) references public.users (id) on delete cascade on update no action;
create index accounts_user_id_idx on public.accounts using btree (user_id);
create index sessions_user_id_idx on public.sessions using btree (user_id);
-- A-6 and A-5b for the recreated tables; revokes last, as in A-5b.
grant select, insert on public.accounts to crm_poc_app;
grant select, insert, update, delete on public.sessions to crm_poc_app;
alter table public.accounts enable row level security;
alter table public.sessions enable row level security;
create policy crm_app_accounts on public.accounts as permissive for all to crm_poc_app using (true) with check (true);
create policy crm_app_sessions on public.sessions as permissive for all to crm_poc_app using (true) with check (true);
revoke all on table public.accounts, public.sessions from anon, authenticated, service_role;
-- The migrator applies every journal entry newer than the last recorded one, so 0001 becomes pending again.
delete from drizzle.__drizzle_migrations where created_at = 1793204429744;
commit;
