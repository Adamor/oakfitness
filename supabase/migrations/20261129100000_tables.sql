-- Step 3: the other eleven tables from SPEC.md's Database section.
-- Access rules (row-level security) are in the next migration.

create type public.client_status as enum ('active', 'paused');
create type public.plan_status   as enum ('draft', 'live', 'archived');
create type public.day_type      as enum ('low', 'med', 'high');
create type public.meal_section  as enum ('training', 'regular');
create type public.macro         as enum ('protein', 'carbs', 'fat', 'vegetable', 'other');
create type public.food_group    as enum ('use_freely', 'sparingly', 'avoid', 'high_day_sugary');

-- Keeps updated_at current on every table that has it.
create function public.touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- A client's standing info. One row per client profile.
create table public.clients (
  id             uuid primary key references public.profiles (id) on delete cascade,
  start_date     date,
  initial_goals  text,
  injuries       text,
  status         public.client_status not null default 'active',
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

-- The Overview tab of the program template.
create table public.intake_assessments (
  id                       uuid primary key default gen_random_uuid(),
  client_id                uuid not null references public.clients (id) on delete cascade,
  assessed_on              date not null default current_date,
  primary_goal             text,
  injuries_considerations  text,
  program_thoughts         text,
  summary                  text,
  body_composition_notes   text,
  mobility_summary         text,
  -- One entry per mobility test, e.g. {"Overhead squat": "Heels rise, knees cave"}
  mobility_results         jsonb not null default '{}'::jsonb,
  -- Optional 5-rep maxes, e.g. {"Squat": "225", "Bench": "185"}
  five_rep_maxes           jsonb not null default '{}'::jsonb,
  created_at               timestamptz not null default now(),
  updated_at               timestamptz not null default now()
);
create index intake_assessments_client_idx on public.intake_assessments (client_id);

-- One weekly check-in.
create table public.check_ins (
  id               uuid primary key default gen_random_uuid(),
  client_id        uuid not null references public.clients (id) on delete cascade,
  week             int not null check (week > 0),
  sent_at          timestamptz not null default now(),
  current_weight   numeric(5,1),
  previous_weight  numeric(5,1),
  current_goals    text,
  goal_changes     text,
  strength_energy  text,
  supplements      text,
  has_deviations   boolean not null default false,
  deviations       text,
  additional_info  text,
  coach_reply      text,
  reviewed_by      uuid references public.profiles (id) on delete set null,
  reviewed_at      timestamptz,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  unique (client_id, week)
);
create index check_ins_client_idx on public.check_ins (client_id, week desc);

-- One progress photo. The file lives in the private progress-photos bucket
-- at <client id>/<check-in id>/<file name>.
create table public.check_in_photos (
  id            uuid primary key default gen_random_uuid(),
  check_in_id   uuid not null references public.check_ins (id) on delete cascade,
  storage_path  text not null unique,
  position      int not null check (position between 1 and 15),
  created_at    timestamptz not null default now(),
  unique (check_in_id, position)
);

-- One version of a client's diet. Saving a new live plan archives the old one.
create table public.diet_plans (
  id               uuid primary key default gen_random_uuid(),
  client_id        uuid not null references public.clients (id) on delete cascade,
  name             text not null,
  live_from        date,
  body_weight      numeric(5,1),
  est_body_fat     numeric(4,1),
  status           public.plan_status not null default 'draft',
  low_day_notes    text,
  med_day_notes    text,
  high_day_notes   text,
  created_by       uuid references public.profiles (id) on delete set null,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);
create index diet_plans_client_idx on public.diet_plans (client_id);
-- At most one live diet plan per client.
create unique index diet_plans_one_live on public.diet_plans (client_id) where status = 'live';

-- One meal on one day type.
create table public.diet_meals (
  id             uuid primary key default gen_random_uuid(),
  plan_id        uuid not null references public.diet_plans (id) on delete cascade,
  day_type       public.day_type not null,
  section        public.meal_section not null,
  name           text not null,
  position       int not null default 0,
  protein        numeric(6,1) not null default 0,
  carbs          numeric(6,1) not null default 0,
  added_fat      numeric(6,1) not null default 0,
  example_foods  text,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);
create index diet_meals_plan_idx on public.diet_meals (plan_id, day_type, section, position);

-- One food in the library. Shared by everyone.
create table public.foods (
  id                uuid primary key default gen_random_uuid(),
  name              text not null unique,
  macro             public.macro not null,
  grams_per_100g    numeric(6,2),         -- grams of that macro per 100 g of food
  grams_per_tbsp    numeric(6,2),         -- or per tablespoon (oils, nut butters)
  food_group        public.food_group not null default 'use_freely',
  list_category     text,                 -- Food List heading: Protein, Carbs, Vegetables, Added fats, Drinks and condiments
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);

-- One training block.
create table public.programs (
  id             uuid primary key default gen_random_uuid(),
  client_id      uuid not null references public.clients (id) on delete cascade,
  name           text not null,
  weeks          int not null default 10 check (weeks between 1 and 10),
  injuries       text,
  goals_notes    text,
  live_from      date,
  status         public.plan_status not null default 'draft',
  created_by     uuid references public.profiles (id) on delete set null,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);
create index programs_client_idx on public.programs (client_id);
create unique index programs_one_live on public.programs (client_id) where status = 'live';

-- One training day, e.g. "Day A · Lower".
create table public.program_days (
  id          uuid primary key default gen_random_uuid(),
  program_id  uuid not null references public.programs (id) on delete cascade,
  label       text not null,
  position    int not null default 0,
  created_at  timestamptz not null default now()
);
create index program_days_program_idx on public.program_days (program_id, position);

-- One exercise on one day.
create table public.program_exercises (
  id          uuid primary key default gen_random_uuid(),
  day_id      uuid not null references public.program_days (id) on delete cascade,
  name        text not null,
  position    int not null default 0,
  created_at  timestamptz not null default now()
);
create index program_exercises_day_idx on public.program_exercises (day_id, position);

-- One exercise in one week: the coach sets sets x reps and notes,
-- the client logs performance and the date done.
create table public.program_entries (
  id           uuid primary key default gen_random_uuid(),
  exercise_id  uuid not null references public.program_exercises (id) on delete cascade,
  week         int not null check (week between 1 and 10),
  sets_reps    text,
  performance  text,
  notes        text,
  done_on      date,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  unique (exercise_id, week)
);

-- updated_at triggers
create trigger clients_touch            before update on public.clients            for each row execute function public.touch_updated_at();
create trigger intake_assessments_touch before update on public.intake_assessments for each row execute function public.touch_updated_at();
create trigger check_ins_touch          before update on public.check_ins          for each row execute function public.touch_updated_at();
create trigger diet_plans_touch         before update on public.diet_plans         for each row execute function public.touch_updated_at();
create trigger diet_meals_touch         before update on public.diet_meals         for each row execute function public.touch_updated_at();
create trigger foods_touch              before update on public.foods              for each row execute function public.touch_updated_at();
create trigger programs_touch           before update on public.programs           for each row execute function public.touch_updated_at();
create trigger program_entries_touch    before update on public.program_entries    for each row execute function public.touch_updated_at();

-- Every client profile gets a clients row, so the tables above always have
-- something to point at. Covers new sign-ups and promotions to client.
create function public.ensure_client_row()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.role = 'client' then
    insert into public.clients (id) values (new.id) on conflict (id) do nothing;
  end if;
  return new;
end;
$$;

create trigger profiles_ensure_client_row
  after insert or update of role on public.profiles
  for each row execute function public.ensure_client_row();

-- Backfill clients already signed up in Step 2.
insert into public.clients (id)
select id from public.profiles where role = 'client'
on conflict (id) do nothing;
