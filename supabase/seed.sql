-- Test data for oak-checkin-dev ONLY. Never run this on oak-checkin-prod.
--
-- Staff: Arthur and Phil (admins); Ella, Alyssa and Grisselle (coaches).
-- Clients: the five sample clients from the design canvas.
--
-- Run it in the Supabase SQL Editor after the migrations. It's safe to run
-- again: people are matched by email and nothing is duplicated.
--
-- The addresses below are placeholders. Before running, replace the two
-- admin addresses with Arthur's and Phil's real ones (keep real addresses out
-- of this public repo: edit a local copy, or use supabase/seed.local.sql,
-- which git ignores). Coach and client addresses are fake.

-- Creates a sign-in account (or finds the existing one) and sets the profile.
create or replace function pg_temp.seed_person(
  p_email text, p_name text, p_role public.user_role
) returns uuid
language plpgsql
as $$
declare
  uid uuid;
begin
  select id into uid from auth.users where lower(email) = lower(p_email);

  if uid is null then
    uid := gen_random_uuid();
    insert into auth.users (
      instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
      raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
      confirmation_token, recovery_token, email_change_token_new, email_change
    ) values (
      '00000000-0000-0000-0000-000000000000', uid, 'authenticated', 'authenticated',
      lower(p_email), '', now(),
      jsonb_build_object('provider', 'email', 'providers', jsonb_build_array('email'), 'role', p_role),
      jsonb_build_object('full_name', p_name),
      now(), now(), '', '', '', ''
    );
    insert into auth.identities (
      id, user_id, provider_id, provider, identity_data, last_sign_in_at, created_at, updated_at
    ) values (
      gen_random_uuid(), uid, uid::text, 'email',
      jsonb_build_object('sub', uid::text, 'email', lower(p_email), 'email_verified', true),
      null, now(), now()
    );
  end if;

  -- The sign-up trigger made a profile for new accounts. Accounts made before
  -- the profiles table existed have none, so create it here if missing.
  insert into public.profiles (id, email, full_name, role)
  values (uid, lower(p_email), p_name, p_role)
  on conflict (id) do update set full_name = excluded.full_name, role = excluded.role;
  return uid;
end;
$$;

do $$
declare
  -- ⬇ Replace these two with the real addresses (dev project only).
  arthur_email constant text := 'arthur@example.com';
  phil_email   constant text := 'phil@example.com';

  arthur uuid; phil uuid; ella uuid; alyssa uuid; grisselle uuid;
  jordan uuid; priya uuid; marcus uuid; dana uuid; sam uuid;

  diet    constant uuid := 'd1e70000-0000-4000-8000-000000000001';
  program constant uuid := 'b10c0000-0000-4000-8000-000000000001';
  day_a   constant uuid := 'da900000-0000-4000-8000-00000000000a';
  day_b   constant uuid := 'da900000-0000-4000-8000-00000000000b';
  day_c   constant uuid := 'da900000-0000-4000-8000-00000000000c';
  day_d   constant uuid := 'da900000-0000-4000-8000-00000000000d';
  ex      record;
  ex_id   uuid;
begin
  -- Staff
  arthur    := pg_temp.seed_person(arthur_email, 'Arthur Bouie', 'admin');
  phil      := pg_temp.seed_person(phil_email,   'Phil',         'admin');
  ella      := pg_temp.seed_person('ella.coach@example.com',      'Ella',      'coach');
  alyssa    := pg_temp.seed_person('alyssa.coach@example.com',    'Alyssa',    'coach');
  grisselle := pg_temp.seed_person('grisselle.coach@example.com', 'Grisselle', 'coach');

  -- Clients (fake people, fake addresses)
  jordan := pg_temp.seed_person('jordan.m@example.com', 'Jordan M.', 'client');
  priya  := pg_temp.seed_person('priya.s@example.com',  'Priya S.',  'client');
  marcus := pg_temp.seed_person('marcus.t@example.com', 'Marcus T.', 'client');
  dana   := pg_temp.seed_person('dana.k@example.com',   'Dana K.',   'client');
  sam    := pg_temp.seed_person('sam.r@example.com',    'Sam R.',    'client');

  update public.profiles set coach_id = ella      where id = jordan;
  update public.profiles set coach_id = alyssa    where id = priya;
  update public.profiles set coach_id = grisselle where id = marcus;
  update public.profiles set coach_id = phil      where id = dana;
  update public.profiles set coach_id = arthur    where id = sam;

  -- Standing info (the clients rows were made by the profiles trigger)
  update public.clients set start_date = '2026-09-07', initial_goals = 'Lean gain to about 185 lb by March without losing my abs.', injuries = 'Left knee irritation, no deep lunges or split squats for now.' where id = jordan;
  update public.clients set start_date = '2026-09-07', initial_goals = 'Drop to 140 lb for a June wedding and keep my strength.'  where id = priya;
  update public.clients set start_date = '2026-09-07', initial_goals = 'Lose 20 lb and get my bench back to 225.'                 where id = marcus;
  update public.clients set start_date = '2026-09-07', initial_goals = 'Recomp: lose some fat and add muscle to shoulders and back.' where id = dana;
  update public.clients set start_date = '2026-09-07', initial_goals = 'Steady cut to 175 lb before summer.'                    where id = sam;

  insert into public.intake_assessments (client_id, assessed_on, primary_goal, injuries_considerations, program_thoughts, summary, body_composition_notes, mobility_summary, five_rep_maxes)
  select jordan, '2026-09-07', 'Lean gain to about 185 lb by March', 'Left knee irritation with deep knee flexion', 'Lower/upper split, 4 days. Double progression.', 'Experienced lifter, good adherence.', '178 lb, about 11% body fat', 'Tight hip flexors, limited ankle dorsiflexion on the left.', '{"Squat": "225", "Bench": "185", "Deadlift": "275"}'
  where not exists (select 1 from public.intake_assessments where client_id = jordan);

  -- Check-ins. Jordan has weeks 5 to 12 (the weight chart on the canvas);
  -- everyone else has weeks 11 and 12. Week 12 is this week's queue.
  insert into public.check_ins (client_id, week, sent_at, current_weight, previous_weight, current_goals, goal_changes, strength_energy, supplements, has_deviations, deviations, additional_info)
  values
    (jordan,  5, '2026-10-11 09:00 America/New_York', 178.0, null,  'Same as intake.', null, 'All lifts moving.',              'Creatine 5g, whey, fish oil, vitamin D', false, null, null),
    (jordan,  6, '2026-10-18 09:00 America/New_York', 178.6, 178.0, 'Same as intake.', null, 'Good week.',                     'Creatine 5g, whey, fish oil, vitamin D', false, null, null),
    (jordan,  7, '2026-10-25 09:00 America/New_York', 179.1, 178.6, 'Same as intake.', null, 'Bench stalled, squat up.',       'Creatine 5g, whey, fish oil, vitamin D', false, null, null),
    (jordan,  8, '2026-11-01 09:00 America/New_York', 179.4, 179.1, 'Same as intake.', null, 'Energy fine.',                   'Creatine 5g, whey, fish oil, vitamin D', false, null, null),
    (jordan,  9, '2026-11-08 09:00 America/New_York', 180.0, 179.4, 'Same as intake.', null, 'New block felt good.',           'Creatine 5g, whey, fish oil, vitamin D', false, null, null),
    (jordan, 10, '2026-11-15 09:00 America/New_York', 180.5, 180.0, 'Same as intake.', null, 'Squat 230 for 6.',               'Creatine 5g, whey, fish oil, vitamin D', false, null, null),
    (jordan, 11, '2026-11-22 09:00 America/New_York', 181.2, 180.5, 'Same as intake.', null, 'Slept badly midweek.',           'Creatine 5g, whey, fish oil, vitamin D', false, null, null),
    (jordan, 12, '2026-11-29 08:12 America/New_York', 181.6, 181.2, 'Same as intake. Keep the waist at 32 in.', null, 'Squat and bench both up 5 lb. Energy good except Thursday, felt flat on deadlifts.', 'Creatine 5g, whey, fish oil, vitamin D', false, null, 'Work trip Wed to Thu next week, hotel gym only.'),

    (priya,  11, '2026-11-22 08:00 America/New_York', 146.0, 146.8, 'Down to 140 by June.', null, 'Fine.', 'Whey, multivitamin', false, null, null),
    (priya,  12, '2026-11-29 07:40 America/New_York', 147.2, 146.0, 'Down to 140 by June.', 'Wedding moved up to April, so I want to be at 140 sooner.', 'Tired on leg day.', 'Whey, multivitamin', true, 'Thanksgiving dinner and two days of leftovers.', null),

    (marcus, 11, '2026-11-21 20:00 America/New_York', 212.5, 213.9, 'Lose 20 lb.', null, 'Bench 205 for 5.', 'Whey, creatine', false, null, null),
    (marcus, 12, '2026-11-28 21:05 America/New_York', 211.0, 212.5, 'Lose 20 lb.', null, 'Bench 210 for 5. Energy steady.', 'Whey, creatine', false, null, null),

    (dana,   11, '2026-11-21 18:00 America/New_York', 158.4, 158.9, 'Recomp.', null, 'Pull-ups up a rep.', 'Fish oil, magnesium', false, null, null),
    (dana,   12, '2026-11-28 18:30 America/New_York', 158.2, 158.4, 'Recomp.', 'Want to try a powerlifting meet in the spring.', 'Shoulder a bit cranky on overhead press.', 'Fish oil, magnesium', true, 'Missed Thursday''s session, travel.', null),

    (sam,    11, '2026-11-20 17:00 America/New_York', 183.0, 183.9, '175 by summer.', null, 'All good.', 'None', false, null, null),
    (sam,    12, '2026-11-27 17:15 America/New_York', 182.6, 183.0, '175 by summer.', null, 'Steady.', 'None', false, null, null)
  on conflict (client_id, week) do nothing;

  -- Week 11 check-ins have been reviewed; week 12 is waiting for review.
  update public.check_ins set coach_reply = 'Nice week. Keep it going.', reviewed_at = sent_at + interval '1 day',
         reviewed_by = (select coach_id from public.profiles where id = client_id)
  where week < 12 and reviewed_at is null
    and client_id in (jordan, priya, marcus, dana, sam);

  -- Jordan's live plan: "Offseason · Block 1" from the Plan builder screen and
  -- the template's Diet Plan and Meal Examples tabs. Re-running the seed resets
  -- its meals. Foods come from the food library migration.
  insert into public.diet_plans (id, client_id, name, live_from, body_weight, est_body_fat, status, low_day_notes, med_day_notes, high_day_notes, created_by)
  values (diet, jordan, 'Offseason · Block 1', '2026-11-24', 181.6, 12, 'live',
          E'Cardio: 20 min LISS, fasted or post-workout, 4x a week.\nSteps: 40,000 a week minimum, on top of cardio.\nOnly added fat counts toward the fat target.',
          E'Only added fat counts toward the fat target.\nCardio: 20 min LISS, fasted or post-workout, 4x a week.\nSteps: 40,000 a week minimum, on top of cardio.\nIntra-workout: 1 serving EAAs + carb drink.',
          E'Up to half of each meal''s carbs can come from sugary sources (under 3 g fat per serving): fruit, juice, bagels, cereal.\nThe last meal of the day can be a cheat meal.',
          ella)
  on conflict (id) do update set
    low_day_notes = excluded.low_day_notes, med_day_notes = excluded.med_day_notes, high_day_notes = excluded.high_day_notes;

  delete from public.diet_meals where plan_id = diet;
  insert into public.diet_meals (plan_id, day_type, section, name, position, protein, carbs, added_fat, timing,
                                 protein_food_id, carb_food_id, sugary_food_id, fat_food_id)
  select diet, m.day_type::public.day_type, m.section::public.meal_section, m.name, m.position, m.p, m.c, m.f, m.timing,
         (select id from public.foods where name = m.pf), (select id from public.foods where name = m.cf),
         (select id from public.foods where name = m.sf), (select id from public.foods where name = m.ff)
  from (values
    ('low',  'regular',  'Meal 1',              1, 55,  75, 14, null,                  'Chicken breast (cooked)',   'Oats (dry)',          null,           'Natural PB'),
    ('low',  'regular',  'Meal 2',              2, 55,  75, 14, null,                  '95/5 ground beef (cooked)', 'White rice (cooked)', null,           'Avocado'),
    ('low',  'regular',  'Meal 3',              3, 55,  75, 14, null,                  '95/5 ground beef (cooked)', 'Red potatoes',        null,           'Almonds'),
    ('low',  'regular',  'Meal 4',              4, 55,  75, 14, null,                  'Chicken breast (cooked)',   'White rice (cooked)', null,           'Avocado'),
    ('low',  'regular',  'Meal 5',              5, 55,  75, 14, null,                  '95/5 ground beef (cooked)', 'Oats (dry)',          null,           'Natural PB'),
    ('med',  'training', 'Pre-workout meal',    1, 55, 100,  0, '1 to 1.5 hrs before', 'Chicken breast (cooked)',   'White rice (cooked)', null,           null),
    ('med',  'training', 'Intra-workout shake', 2, 10,  25,  0, 'Sip during',          null,                        null,                  null,           null),
    ('med',  'training', 'Post-workout meal',   3, 55, 100,  0, 'Within 1 hr after',   '95/5 ground beef (cooked)', 'White rice (cooked)', null,           null),
    ('med',  'regular',  'Meal 1',              1, 55,  75, 10, null,                  'Chicken breast (cooked)',   'Red potatoes',        null,           'Avocado'),
    ('med',  'regular',  'Meal 2',              2, 55,  75, 10, null,                  'Chicken breast (cooked)',   'Sweet potatoes',      null,           'Almonds'),
    ('med',  'regular',  'Meal 3',              3, 55,  75, 10, null,                  'Tuna (cooked)',             'Oats (dry)',          null,           'Natural PB'),
    ('high', 'training', 'Pre-workout meal',    1, 40, 165,  0, '1 to 1.5 hrs before', 'Tuna (cooked)',             'White rice (cooked)', 'Bananas',      null),
    ('high', 'training', 'Intra-workout shake', 2, 10,  25,  0, 'Sip during',          null,                        null,                  null,           null),
    ('high', 'training', 'Post-workout meal',   3, 40, 165,  0, 'Within 1 hr after',   'Chicken breast (cooked)',   'White rice (cooked)', 'Orange juice', null),
    ('high', 'regular',  'Meal 1',              1, 40, 135,  0, null,                  'Chicken breast (cooked)',   'Grits (cooked)',      'Bananas',      null),
    ('high', 'regular',  'Meal 2',              2, 40, 135,  0, null,                  'Shrimp (cooked)',           'Red potatoes',        'Grapes',       null),
    ('high', 'regular',  'Meal 3',              3, 40, 135,  0, null,                  'Chicken breast (cooked)',   'Red potatoes',        'Orange juice', null)
  ) as m(day_type, section, name, position, p, c, f, timing, pf, cf, sf, ff);

  insert into public.programs (id, client_id, name, weeks, injuries, goals_notes, live_from, status, created_by)
  values (program, jordan, 'Offseason · Block 1', 10,
          'Left knee irritation, no deep lunges or split squats for now.',
          'Add size to legs and back. Double progression: add load when all sets hit the top of the range.',
          '2026-11-02', 'live', ella)
  on conflict (id) do nothing;

  insert into public.program_days (id, program_id, label, position) values
    (day_a, program, 'Day A · Lower', 1),
    (day_b, program, 'Day B · Upper', 2),
    (day_c, program, 'Day C · Lower', 3),
    (day_d, program, 'Day D · Upper', 4)
  on conflict (id) do nothing;

  -- Exercises from the template's Program tab: weeks 1 to 3 logged, week 4 not yet.
  -- Days that already have exercises are left alone.
  for ex in
    select * from (values
      (day_a, 1, 'Back squat',           '4 × 6',  '225: 6,6,6,6',     '230: 6,6,6,6',     '235: 6,6,6,5',     'Top set RPE 8'),
      (day_a, 2, 'Romanian deadlift',    '3 × 8',  '195: 8,8,8',       '200: 8,8,8',       '205: 8,8,8',       null),
      (day_a, 3, 'Leg press',            '3 × 12', '340: 12,12,12',    '350: 12,12,12',    '360: 12,12,11',    null),
      (day_a, 4, 'Seated leg curl',      '3 × 12', '100: 12,12,12',    '105: 12,12,11',    '110: 12,12,12',    null),
      (day_a, 5, 'Standing calf raise',  '4 × 12', '170: 12,12,12,12', '175: 12,12,12,11', '180: 12,12,12,10', '2 s stretch'),
      (day_b, 1, 'Bench press',          '4 × 6',  '185: 6,6,6,6',     '190: 6,6,6,6',     '195: 6,6,6,6',     '+5 lb if all reps clean'),
      (day_b, 2, 'Chest-supported row',  '4 × 8',  '60s: 8,8,8,8',     '60s: 8,8,8,8',     '65s: 8,8,8,8',     null),
      (day_b, 3, 'Seated DB press',      '3 × 10', '45s: 10,10,10',    '50s: 10,9,9',      '50s: 10,10,9',     null),
      (day_b, 4, 'Lat pulldown',         '3 × 10', '150: 10,10,10',    '155: 10,10,10',    '160: 10,10,10',    null),
      (day_b, 5, 'Curl + rope pushdown', '3 × 12', '25s / 55: 12',     '30s / 55: 12',     '30s / 60: 12',     'Superset'),
      (day_c, 1, 'Trap bar deadlift',    '4 × 5',  '275: 5,5,5,5',     '285: 5,5,5,5',     '295: 5,5,5,5',     null),
      (day_c, 2, 'Hack squat',           '3 × 10', '210: 10,10,10',    '220: 10,10,10',    '230: 10,10,9',     'Replaces split squats (knee)'),
      (day_c, 3, 'Hip thrust',           '3 × 10', '205: 10,10,10',    '215: 10,10,10',    '225: 10,10,10',    null),
      (day_c, 4, 'Leg extension',        '3 × 15', '110: 15,15,15',    '115: 15,15,14',    '120: 15,15,13',    null),
      (day_c, 5, 'Hanging leg raise',    '3 × 12', 'BW: 12,12,12',     'BW: 12,12,11',     'BW: 12,12,10',     null),
      (day_d, 1, 'Incline DB press',     '4 × 8',  '65s: 8,8,8,8',     '65s: 8,8,8,8',     '70s: 8,8,8,7',     null),
      (day_d, 2, 'Weighted pull-up',     '4 × 6',  '+15: 6,6,6,6',     '+20: 6,6,6,5',     '+25: 6,6,5,5',     null),
      (day_d, 3, 'Machine row',          '3 × 10', '170: 10,10,10',    '175: 10,10,10',    '180: 10,10,10',    null),
      (day_d, 4, 'Lateral raise',        '3 × 15', '20s: 15,15,15',    '25s: 15,15,12',    '25s: 15,15,13',    null),
      (day_d, 5, 'Face pull',            '3 × 15', '45: 15,15,15',     '50: 15,15,14',     '50: 15,15,15',     null)
    ) as v(day_id, position, name, sets_reps, w1, w2, w3, note)
    where not exists (select 1 from public.program_exercises pe where pe.day_id = v.day_id and pe.position = v.position)
  loop
    insert into public.program_exercises (day_id, name, position)
    values (ex.day_id, ex.name, ex.position) returning id into ex_id;
    insert into public.program_entries (exercise_id, week, sets_reps, performance, notes, done_on)
    select ex_id, w.week, ex.sets_reps, w.perf, case when w.week = 1 then ex.note end,
           case when w.perf is not null then
             (select live_from from public.programs where id = program) + (w.week - 1) * 7
             + (select position - 1 from public.program_days where id = ex.day_id)
           end
    from (values (1, ex.w1), (2, ex.w2), (3, ex.w3), (4, null)) as w(week, perf);
  end loop;
end;
$$;
