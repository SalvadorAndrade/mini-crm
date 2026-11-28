-- A-4 step 1b (read-only): can `postgres` create the objects of the migration, and how will A-6 store the password?
-- `public` grants CREATE only to pg_database_owner, so `postgres` must own the database (implicit membership).
select jsonb_pretty(jsonb_build_object(
  'database', current_database(),
  'database_owner', (select pg_get_userbyid(datdba) from pg_database where datname = current_database()),
  'postgres_create_on_public', has_schema_privilege('postgres', 'public', 'CREATE'),
  'postgres_create_on_database', has_database_privilege('postgres', current_database(), 'CREATE'),
  'password_encryption', current_setting('password_encryption'),
  'createrole_self_grant', current_setting('createrole_self_grant', true)
)) as precheck_owner;
