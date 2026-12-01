-- Who may use the tables at all. Supabase used to grant this automatically to
-- every table created in the SQL Editor; newer projects can have that turned
-- off ("automatically expose new tables"), which leaves signed-in people
-- unable to read even their own profile. Grant it explicitly so the app works
-- either way. Row-level security still decides which rows each person sees.
--
-- anon (signed-out visitors) gets nothing: every rule is for signed-in people.

grant usage on schema public to authenticated, service_role;

grant select, insert, update, delete on all tables in schema public to authenticated;
grant all on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to authenticated, service_role;
grant execute on all functions in schema public to authenticated, service_role;

-- And for tables and functions added by later migrations.
alter default privileges in schema public grant select, insert, update, delete on tables to authenticated;
alter default privileges in schema public grant all on tables to service_role;
alter default privileges in schema public grant usage, select on sequences to authenticated, service_role;
alter default privileges in schema public grant execute on functions to authenticated, service_role;
