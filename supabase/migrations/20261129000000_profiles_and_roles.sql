-- Step 2: people who can sign in, and the three roles from SPEC.md.
-- The other eleven tables come in Step 3.

create type public.user_role as enum ('client', 'coach', 'admin');

create table public.profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  email       text not null unique,
  full_name   text,
  role        public.user_role not null default 'client',
  coach_id    uuid references public.profiles (id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  constraint coach_only_for_clients check (role = 'client' or coach_id is null)
);

create index profiles_coach_id_idx on public.profiles (coach_id);

-- Every new sign-in account gets a profile. New people start as clients;
-- an admin promotes staff. full_name comes from user metadata. role is read
-- only from app metadata, which only the server (service role) can set, so
-- nobody can sign themselves up as an admin.
create function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, email, full_name, role)
  values (
    new.id,
    lower(new.email),
    nullif(new.raw_user_meta_data ->> 'full_name', ''),
    coalesce(nullif(new.raw_app_meta_data ->> 'role', '')::public.user_role, 'client')
  );
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Helpers used by the access rules. SECURITY DEFINER so they can read
-- profiles without tripping over profiles' own rules.
create function public.current_user_role()
returns public.user_role
language sql
stable
security definer
set search_path = ''
as $$
  select role from public.profiles where id = auth.uid();
$$;

create function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select role = 'admin' from public.profiles where id = auth.uid()), false);
$$;

create function public.my_coach_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select coach_id from public.profiles where id = auth.uid();
$$;

-- True when the signed-in person may see this client's records:
-- the client themself, their assigned coach, or an admin.
create function public.can_see_client(client uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select auth.uid() = client
      or public.is_admin()
      or exists (
        select 1 from public.profiles p
        where p.id = client and p.coach_id = auth.uid()
      );
$$;

-- Only admins can change someone's role, coach or email.
create function public.guard_profile_update()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (new.role, new.coach_id, new.email) is distinct from (old.role, old.coach_id, old.email)
     and not public.is_admin()
     and auth.uid() is not null  -- service role and SQL editor are allowed
  then
    raise exception 'Only an admin can change role, coach or email';
  end if;
  new.updated_at := now();
  return new;
end;
$$;

create trigger profiles_guard_update
  before update on public.profiles
  for each row execute function public.guard_profile_update();

-- Who can see what (row-level security).
alter table public.profiles enable row level security;

create policy "See yourself, your clients, your coach; admins see everyone"
  on public.profiles for select
  to authenticated
  using (
    id = auth.uid()
    or public.is_admin()
    or coach_id = auth.uid()
    or id = public.my_coach_id()
  );

create policy "Update your own name"
  on public.profiles for update
  to authenticated
  using (id = auth.uid())
  with check (id = auth.uid());

create policy "Admins update anyone"
  on public.profiles for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

create policy "Admins delete profiles"
  on public.profiles for delete
  to authenticated
  using (public.is_admin());

-- No insert policy: profiles are created only by the trigger above.

grant execute on function public.current_user_role() to authenticated;
grant execute on function public.is_admin() to authenticated;
grant execute on function public.my_coach_id() to authenticated;
grant execute on function public.can_see_client(uuid) to authenticated;
