-- Step 3: who can see what (SPEC.md → "Who can see what").
--   Client: sees their own records and live plans; sends check-ins and logs
--           their own performance.
--   Coach:  reads and writes the records of clients assigned to them.
--   Admin:  everything.
-- These rules live in the database, so they hold even if a screen has a bug.

-- ---------------------------------------------------------------------------
-- Helpers. SECURITY DEFINER so they can look up parent rows without
-- tripping over those rows' own rules; each returns only a yes/no or an id.
-- ---------------------------------------------------------------------------

create function public.is_staff()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select role in ('coach', 'admin') from public.profiles where id = auth.uid()), false);
$$;

-- True when the signed-in person may change this client's records:
-- their assigned coach, or an admin. (can_see_client also lets the client read.)
create function public.can_manage_client(client uuid)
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
          where p.id = client and p.coach_id = auth.uid()
        )
      );
$$;

create function public.check_in_client(check_in uuid)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select client_id from public.check_ins where id = check_in;
$$;

create function public.diet_plan_client(plan uuid)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select client_id from public.diet_plans where id = plan;
$$;

create function public.program_client(program uuid)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select client_id from public.programs where id = program;
$$;

create function public.day_program(day uuid)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select program_id from public.program_days where id = day;
$$;

create function public.exercise_program(exercise uuid)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select d.program_id
  from public.program_exercises e
  join public.program_days d on d.id = e.day_id
  where e.id = exercise;
$$;

-- Clients see only their live plan; their coach and admins see every version.
create function public.can_see_diet_plan(plan uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.diet_plans p
    where p.id = plan
      and (public.can_manage_client(p.client_id)
           or (p.client_id = auth.uid() and p.status = 'live'))
  );
$$;

create function public.can_see_program(program uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.programs p
    where p.id = program
      and (public.can_manage_client(p.client_id)
           or (p.client_id = auth.uid() and p.status = 'live'))
  );
$$;

-- True when the signed-in client owns this live program (so may log on it).
create function public.is_my_live_program(program uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.programs p
    where p.id = program and p.client_id = auth.uid() and p.status = 'live'
  );
$$;

grant execute on function public.is_staff() to authenticated;
grant execute on function public.can_manage_client(uuid) to authenticated;
grant execute on function public.check_in_client(uuid) to authenticated;
grant execute on function public.diet_plan_client(uuid) to authenticated;
grant execute on function public.program_client(uuid) to authenticated;
grant execute on function public.day_program(uuid) to authenticated;
grant execute on function public.exercise_program(uuid) to authenticated;
grant execute on function public.can_see_diet_plan(uuid) to authenticated;
grant execute on function public.can_see_program(uuid) to authenticated;
grant execute on function public.is_my_live_program(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Guards for what clients may change inside a row they're allowed to write.
-- Staff, the service role and the SQL editor (no signed-in user) skip them.
-- ---------------------------------------------------------------------------

-- Clients write the questions; only staff write the reply and review fields.
-- Once a check-in is reviewed the client can't change it.
create function public.guard_check_in()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null or public.can_manage_client(new.client_id) then
    return new;
  end if;

  if tg_op = 'INSERT' then
    if new.coach_reply is not null or new.reviewed_by is not null or new.reviewed_at is not null then
      raise exception 'Only your coach can reply to or review a check-in';
    end if;
  else
    if old.reviewed_at is not null then
      raise exception 'This check-in has been reviewed and can''t be changed';
    end if;
    if (new.client_id, new.coach_reply, new.reviewed_by, new.reviewed_at)
       is distinct from (old.client_id, old.coach_reply, old.reviewed_by, old.reviewed_at) then
      raise exception 'Only your coach can reply to or review a check-in';
    end if;
  end if;
  return new;
end;
$$;

create trigger check_ins_guard
  before insert or update on public.check_ins
  for each row execute function public.guard_check_in();

-- Clients log performance and the date done; the coach sets sets x reps and notes.
create function public.guard_program_entry()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null
     or public.can_manage_client(public.program_client(public.exercise_program(new.exercise_id))) then
    return new;
  end if;

  if tg_op = 'INSERT' then
    if new.sets_reps is not null or new.notes is not null then
      raise exception 'Only your coach can set sets x reps and notes';
    end if;
  elsif (new.exercise_id, new.week, new.sets_reps, new.notes)
        is distinct from (old.exercise_id, old.week, old.sets_reps, old.notes) then
    raise exception 'You can only log your performance and the date done';
  end if;
  return new;
end;
$$;

create trigger program_entries_guard
  before insert or update on public.program_entries
  for each row execute function public.guard_program_entry();

-- A plan saved as live replaces the client's current one; the old one is
-- kept as archived, not deleted.
create function public.archive_previous_live_plan()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.status = 'live' and (tg_op = 'INSERT' or old.status is distinct from 'live') then
    if tg_table_name = 'diet_plans' then
      update public.diet_plans set status = 'archived'
      where client_id = new.client_id and status = 'live' and id <> new.id;
    else
      update public.programs set status = 'archived'
      where client_id = new.client_id and status = 'live' and id <> new.id;
    end if;
  end if;
  return new;
end;
$$;

create trigger diet_plans_one_live
  before insert or update of status on public.diet_plans
  for each row execute function public.archive_previous_live_plan();

create trigger programs_one_live
  before insert or update of status on public.programs
  for each row execute function public.archive_previous_live_plan();

-- ---------------------------------------------------------------------------
-- Row-level security
-- ---------------------------------------------------------------------------

alter table public.clients            enable row level security;
alter table public.intake_assessments enable row level security;
alter table public.check_ins          enable row level security;
alter table public.check_in_photos    enable row level security;
alter table public.diet_plans         enable row level security;
alter table public.diet_meals         enable row level security;
alter table public.foods              enable row level security;
alter table public.programs           enable row level security;
alter table public.program_days       enable row level security;
alter table public.program_exercises  enable row level security;
alter table public.program_entries    enable row level security;

-- clients ------------------------------------------------------------------
create policy "See own record; coaches their clients; admins all"
  on public.clients for select to authenticated
  using (public.can_see_client(id));

create policy "Coach or admin updates"
  on public.clients for update to authenticated
  using (public.can_manage_client(id))
  with check (public.can_manage_client(id));

create policy "Admins add"
  on public.clients for insert to authenticated
  with check (public.is_admin());

create policy "Admins delete"
  on public.clients for delete to authenticated
  using (public.is_admin());

-- intake_assessments --------------------------------------------------------
create policy "See own intake; coaches their clients; admins all"
  on public.intake_assessments for select to authenticated
  using (public.can_see_client(client_id));

create policy "Coach or admin adds"
  on public.intake_assessments for insert to authenticated
  with check (public.can_manage_client(client_id));

create policy "Coach or admin updates"
  on public.intake_assessments for update to authenticated
  using (public.can_manage_client(client_id))
  with check (public.can_manage_client(client_id));

create policy "Coach or admin deletes"
  on public.intake_assessments for delete to authenticated
  using (public.can_manage_client(client_id));

-- check_ins -----------------------------------------------------------------
create policy "See own check-ins; coaches their clients; admins all"
  on public.check_ins for select to authenticated
  using (public.can_see_client(client_id));

create policy "Clients send their own; coach or admin too"
  on public.check_ins for insert to authenticated
  with check (client_id = auth.uid() or public.can_manage_client(client_id));

create policy "Clients edit their own; coach or admin replies"
  on public.check_ins for update to authenticated
  using (client_id = auth.uid() or public.can_manage_client(client_id))
  with check (client_id = auth.uid() or public.can_manage_client(client_id));

create policy "Admins delete"
  on public.check_ins for delete to authenticated
  using (public.is_admin());

-- check_in_photos -----------------------------------------------------------
create policy "See photos of check-ins you can see"
  on public.check_in_photos for select to authenticated
  using (public.can_see_client(public.check_in_client(check_in_id)));

create policy "Clients add to their own check-ins; coach or admin too"
  on public.check_in_photos for insert to authenticated
  with check (
    public.check_in_client(check_in_id) = auth.uid()
    or public.can_manage_client(public.check_in_client(check_in_id))
  );

create policy "Clients remove from their own check-ins; coach or admin too"
  on public.check_in_photos for delete to authenticated
  using (
    public.check_in_client(check_in_id) = auth.uid()
    or public.can_manage_client(public.check_in_client(check_in_id))
  );

-- diet_plans ----------------------------------------------------------------
create policy "Clients see their live plan; coaches their clients; admins all"
  on public.diet_plans for select to authenticated
  using (
    public.can_manage_client(client_id)
    or (client_id = auth.uid() and status = 'live')
  );

create policy "Coach or admin adds"
  on public.diet_plans for insert to authenticated
  with check (public.can_manage_client(client_id));

create policy "Coach or admin updates"
  on public.diet_plans for update to authenticated
  using (public.can_manage_client(client_id))
  with check (public.can_manage_client(client_id));

create policy "Coach or admin deletes"
  on public.diet_plans for delete to authenticated
  using (public.can_manage_client(client_id));

-- diet_meals ----------------------------------------------------------------
create policy "See meals of plans you can see"
  on public.diet_meals for select to authenticated
  using (public.can_see_diet_plan(plan_id));

create policy "Coach or admin adds"
  on public.diet_meals for insert to authenticated
  with check (public.can_manage_client(public.diet_plan_client(plan_id)));

create policy "Coach or admin updates"
  on public.diet_meals for update to authenticated
  using (public.can_manage_client(public.diet_plan_client(plan_id)))
  with check (public.can_manage_client(public.diet_plan_client(plan_id)));

create policy "Coach or admin deletes"
  on public.diet_meals for delete to authenticated
  using (public.can_manage_client(public.diet_plan_client(plan_id)));

-- foods ---------------------------------------------------------------------
create policy "Anyone signed in reads the food library"
  on public.foods for select to authenticated
  using (true);

create policy "Staff add foods"
  on public.foods for insert to authenticated
  with check (public.is_staff());

create policy "Staff update foods"
  on public.foods for update to authenticated
  using (public.is_staff())
  with check (public.is_staff());

create policy "Staff delete foods"
  on public.foods for delete to authenticated
  using (public.is_staff());

-- programs ------------------------------------------------------------------
create policy "Clients see their live program; coaches their clients; admins all"
  on public.programs for select to authenticated
  using (
    public.can_manage_client(client_id)
    or (client_id = auth.uid() and status = 'live')
  );

create policy "Coach or admin adds"
  on public.programs for insert to authenticated
  with check (public.can_manage_client(client_id));

create policy "Coach or admin updates"
  on public.programs for update to authenticated
  using (public.can_manage_client(client_id))
  with check (public.can_manage_client(client_id));

create policy "Coach or admin deletes"
  on public.programs for delete to authenticated
  using (public.can_manage_client(client_id));

-- program_days --------------------------------------------------------------
create policy "See days of programs you can see"
  on public.program_days for select to authenticated
  using (public.can_see_program(program_id));

create policy "Coach or admin adds"
  on public.program_days for insert to authenticated
  with check (public.can_manage_client(public.program_client(program_id)));

create policy "Coach or admin updates"
  on public.program_days for update to authenticated
  using (public.can_manage_client(public.program_client(program_id)))
  with check (public.can_manage_client(public.program_client(program_id)));

create policy "Coach or admin deletes"
  on public.program_days for delete to authenticated
  using (public.can_manage_client(public.program_client(program_id)));

-- program_exercises ---------------------------------------------------------
create policy "See exercises of programs you can see"
  on public.program_exercises for select to authenticated
  using (public.can_see_program(public.day_program(day_id)));

create policy "Coach or admin adds"
  on public.program_exercises for insert to authenticated
  with check (public.can_manage_client(public.program_client(public.day_program(day_id))));

create policy "Coach or admin updates"
  on public.program_exercises for update to authenticated
  using (public.can_manage_client(public.program_client(public.day_program(day_id))))
  with check (public.can_manage_client(public.program_client(public.day_program(day_id))));

create policy "Coach or admin deletes"
  on public.program_exercises for delete to authenticated
  using (public.can_manage_client(public.program_client(public.day_program(day_id))));

-- program_entries -----------------------------------------------------------
create policy "See entries of programs you can see"
  on public.program_entries for select to authenticated
  using (public.can_see_program(public.exercise_program(exercise_id)));

create policy "Clients log on their live program; coach or admin too"
  on public.program_entries for insert to authenticated
  with check (
    public.is_my_live_program(public.exercise_program(exercise_id))
    or public.can_manage_client(public.program_client(public.exercise_program(exercise_id)))
  );

create policy "Clients log on their live program; coach or admin too "
  on public.program_entries for update to authenticated
  using (
    public.is_my_live_program(public.exercise_program(exercise_id))
    or public.can_manage_client(public.program_client(public.exercise_program(exercise_id)))
  )
  with check (
    public.is_my_live_program(public.exercise_program(exercise_id))
    or public.can_manage_client(public.program_client(public.exercise_program(exercise_id)))
  );

create policy "Coach or admin deletes"
  on public.program_entries for delete to authenticated
  using (public.can_manage_client(public.program_client(public.exercise_program(exercise_id))));
