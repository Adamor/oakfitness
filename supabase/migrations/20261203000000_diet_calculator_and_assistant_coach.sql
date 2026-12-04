-- 1. Diet calculator inputs.
--    Facts about the client (set on the intake form) live on clients.
--    The coach's choices for one diet version live on diet_plans, so a new
--    version starts from the same settings. All are optional: the calculator
--    shows what's missing and suggests defaults for the rest.
alter table public.clients
  add column sex        text check (sex in ('male', 'female')),
  add column birth_date date,
  add column height_in  numeric(4,1) check (height_in between 36 and 96);

alter table public.diet_plans
  add column goal                text check (goal in ('lose_fat', 'both', 'build_muscle')),
  add column experience          text check (experience in ('beginner', 'intermediate', 'advanced')),
  add column activity_multiplier numeric(3,2) check (activity_multiplier between 1 and 2.5),
  add column calorie_adjust_pct  int check (calorie_adjust_pct between -40 and 40),
  add column protein_per_lb      numeric(3,2) check (protein_per_lb between 0.5 and 1.5),
  add column fat_pct             int check (fat_pct between 10 and 50);

create or replace function public.copy_diet_plan(plan uuid)
returns uuid
language plpgsql
set search_path = ''
as $$
declare
  new_id uuid;
begin
  insert into public.diet_plans (client_id, name, live_from, body_weight, est_body_fat, status,
                                 low_day_notes, med_day_notes, high_day_notes, created_by,
                                 goal, experience, activity_multiplier, calorie_adjust_pct, protein_per_lb, fat_pct)
  select client_id, name, null, body_weight, est_body_fat, 'draft',
         low_day_notes, med_day_notes, high_day_notes, auth.uid(),
         goal, experience, activity_multiplier, calorie_adjust_pct, protein_per_lb, fat_pct
  from public.diet_plans where id = plan
  returning id into new_id;
  if new_id is null then
    raise exception 'Plan not found';
  end if;

  insert into public.diet_meals (plan_id, day_type, section, name, position, protein, carbs, added_fat,
                                 example_foods, protein_food_id, carb_food_id, sugary_food_id, fat_food_id, timing)
  select new_id, day_type, section, name, position, protein, carbs, added_fat,
         example_foods, protein_food_id, carb_food_id, sugary_food_id, fat_food_id, timing
  from public.diet_meals where plan_id = plan;
  return new_id;
end;
$$;

-- 2. Assistant coach. A client who works with two people at the gym has a
--    main coach (coach_id) and optionally an assistant coach. The assistant
--    can see and change everything the main coach can. Only an admin sets it.
alter table public.profiles
  add column assistant_coach_id uuid references public.profiles (id) on delete set null,
  add constraint assistant_only_for_clients check (role = 'client' or assistant_coach_id is null),
  add constraint assistant_not_main_coach check (assistant_coach_id is distinct from coach_id or assistant_coach_id is null);
create index profiles_assistant_coach_id_idx on public.profiles (assistant_coach_id);

create function public.my_assistant_coach_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select assistant_coach_id from public.profiles where id = auth.uid();
$$;

create or replace function public.can_see_client(client uuid)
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
        where p.id = client and auth.uid() in (p.coach_id, p.assistant_coach_id)
      );
$$;

create or replace function public.can_manage_client(client uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.is_admin()
      or (
        public.current_user_role() = 'coach'
        and exists (
          select 1 from public.profiles p
          where p.id = client and auth.uid() in (p.coach_id, p.assistant_coach_id)
        )
      );
$$;

create or replace function public.guard_profile_update()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (new.role, new.coach_id, new.assistant_coach_id, new.email)
       is distinct from (old.role, old.coach_id, old.assistant_coach_id, old.email)
     and not public.is_admin()
     and auth.uid() is not null  -- service role and SQL editor are allowed
  then
    raise exception 'Only an admin can change role, coach or email';
  end if;
  new.updated_at := now();
  return new;
end;
$$;

-- Staff can also see other staff (names only matter here), so an assistant
-- coach sees who the main coach is.
drop policy "See yourself, your clients, your coach; admins see everyone" on public.profiles;
create policy "See yourself, your clients, your coaches, other staff; admins see everyone"
  on public.profiles for select
  to authenticated
  using (
    id = auth.uid()
    or public.is_admin()
    or coach_id = auth.uid()
    or assistant_coach_id = auth.uid()
    or id = public.my_coach_id()
    or id = public.my_assistant_coach_id()
    or (public.is_staff() and role in ('coach', 'admin'))
  );

grant execute on function public.my_assistant_coach_id() to authenticated;
