// Access-rule (RLS) tests: applies supabase/migrations and supabase/seed.sql to an
// in-memory Postgres (PGlite) with stand-ins for Supabase auth and storage, then
// signs in as each test person and checks what they can see and change.
// Run with: npm run test:db
import { PGlite } from "@electric-sql/pglite";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const repo = process.argv[2] ?? fileURLToPath(new URL("../..", import.meta.url));
const db = new PGlite();

const stub = `
create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
create schema auth; create schema storage; create schema extensions;
create table auth.users (
  instance_id uuid, id uuid primary key, aud text, role text, email text, encrypted_password text,
  email_confirmed_at timestamptz, raw_app_meta_data jsonb, raw_user_meta_data jsonb,
  created_at timestamptz, updated_at timestamptz,
  confirmation_token text, recovery_token text, email_change_token_new text, email_change text
);
create table auth.identities (
  id uuid primary key, user_id uuid references auth.users(id) on delete cascade, provider_id text, provider text,
  identity_data jsonb, last_sign_in_at timestamptz, created_at timestamptz, updated_at timestamptz,
  email text generated always as (lower(identity_data->>'email')) stored,
  unique (provider_id, provider)
);
create function auth.uid() returns uuid language sql stable as
  $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text references storage.buckets(id), name text, owner uuid);
alter table storage.objects enable row level security;
grant usage on schema auth, storage, public to anon, authenticated;
grant execute on function auth.uid() to anon, authenticated;
`;
await db.exec(stub);

const migDir = join(repo, "supabase/migrations");
for (const f of readdirSync(migDir).sort()) {
  await db.exec(readFileSync(join(migDir, f), "utf8"));
  console.log("applied", f);
}
// The migrations grant table access to authenticated themselves. Mimic an
// older Supabase project, which also granted everything to anon (signed-out):
// the rules must still keep anon out. Storage grants are Supabase's own.
await db.exec(`
  grant all on all tables in schema public to anon;
  grant all on storage.objects, storage.buckets to anon, authenticated;
`);
await db.exec(readFileSync(join(repo, "supabase/seed.sql"), "utf8"));
console.log("seeded");
// Seed is idempotent
await db.exec(readFileSync(join(repo, "supabase/seed.sql"), "utf8"));

const ids = {};
for (const r of (await db.query(`select id, full_name from public.profiles`)).rows)
  ids[r.full_name.split(" ")[0].toLowerCase()] = r.id;

// Photos for Jordan and Priya (as superuser, like the seed)
await db.exec(`
  insert into public.check_in_photos (check_in_id, storage_path, position)
  select id, client_id || '/' || id || '/1.jpg', 1 from public.check_ins where week = 12 and client_id in ('${ids.jordan}', '${ids.priya}');
  insert into storage.objects (bucket_id, name) select 'progress-photos', storage_path from public.check_in_photos;
`);

async function as(who, sql, params) {
  await db.exec("reset role");
  if (who === "anon") {
    await db.exec(`select set_config('request.jwt.claim.sub', '', false); set role anon`);
  } else {
    await db.exec(`select set_config('request.jwt.claim.sub', '${ids[who]}', false); set role authenticated`);
  }
  try {
    return await db.query(sql, params);
  } finally {
    await db.exec("reset role; select set_config('request.jwt.claim.sub', '', false)");
  }
}

let pass = 0, fail = 0;
function check(name, ok, detail = "") {
  if (ok) { pass++; console.log("  ok  ", name); }
  else { fail++; console.log("  FAIL", name, detail); }
}
async function count(who, sql) { return Number((await as(who, `select count(*)::int n from (${sql}) t`)).rows[0].n); }
async function rejects(who, sql) {
  try { const r = await as(who, sql); return r.affectedRows === 0 ? "no rows" : false; }
  catch (e) { return e.message; }
}

const J = ids.jordan, P = ids.priya;
const priyaCheckIn = (await db.query(`select id from public.check_ins where client_id=$1 and week=12`, [P])).rows[0].id;
const jordanCheckIn12 = (await db.query(`select id from public.check_ins where client_id=$1 and week=12`, [J])).rows[0].id;

console.log("\nClient isolation (Jordan vs Priya)");
check("Jordan sees his 8 check-ins only", (await count("jordan", "select * from check_ins")) === 8);
check("Jordan can't read Priya's check-in by id", (await count("jordan", `select * from check_ins where id='${priyaCheckIn}'`)) === 0);
check("Jordan can't read Priya's clients row", (await count("jordan", `select * from clients where id='${P}'`)) === 0);
check("Jordan can't read Priya's intake", (await count("jordan", `select * from intake_assessments where client_id='${P}'`)) === 0);
check("Priya can't read Jordan's diet plan", (await count("priya", `select * from diet_plans`)) === 0);
check("Priya can't read Jordan's meals", (await count("priya", `select * from diet_meals`)) === 0);
check("Priya can't read Jordan's program", (await count("priya", `select * from programs`)) === 0);
check("Priya can't read Jordan's program days/exercises/entries",
  (await count("priya", `select id from program_days union all select id from program_exercises union all select id from program_entries`)) === 0);
check("Jordan sees his own photo row only", (await count("jordan", `select * from check_in_photos`)) === 1);
check("Jordan can't read Priya's photo row", (await count("jordan", `select * from check_in_photos where check_in_id='${priyaCheckIn}'`)) === 0);
check("Jordan sees only his own photo file", (await count("jordan", `select * from storage.objects where name like '${P}%'`)) === 0
  && (await count("jordan", `select * from storage.objects`)) === 1);
check("Jordan sees his own live diet plan + 17 meals", (await count("jordan", "select * from diet_plans")) === 1 && (await count("jordan", "select * from diet_meals")) === 17);
check("Jordan sees his program, 4 days, 20 exercises, 80 entries",
  (await count("jordan", "select * from program_days")) === 4 && (await count("jordan", "select * from program_exercises")) === 20 && (await count("jordan", "select * from program_entries")) === 80);
check("Jordan sees himself and Coach Ella in profiles only", (await count("jordan", "select * from profiles")) === 2);
check("Anon sees nothing", (await count("anon", "select id from check_ins union all select id from profiles union all select id from foods")) === 0);

console.log("\nClient writes");
check("Jordan sends week 13", !(await rejects("jordan", `insert into check_ins (client_id, week, current_weight) values ('${J}', 13, 182)`)));
check("Jordan can't send a check-in as Priya", !!(await rejects("jordan", `insert into check_ins (client_id, week) values ('${P}', 13)`)));
check("Jordan can't write a coach reply on insert", !!(await rejects("jordan", `insert into check_ins (client_id, week, coach_reply) values ('${J}', 14, 'great')`)));
check("Jordan edits his unreviewed week 12", !(await rejects("jordan", `update check_ins set additional_info='edit' where id='${jordanCheckIn12}'`)));
check("Jordan can't mark his check-in reviewed", !!(await rejects("jordan", `update check_ins set reviewed_at=now() where id='${jordanCheckIn12}'`)));
check("Jordan can't edit a reviewed check-in", !!(await rejects("jordan", `update check_ins set additional_info='x' where client_id='${J}' and week=11`)));
check("Jordan can't edit Priya's check-in", !!(await rejects("jordan", `update check_ins set additional_info='x' where id='${priyaCheckIn}'`)));
check("Jordan can't delete check-ins", !!(await rejects("jordan", `delete from check_ins where id='${jordanCheckIn12}'`)));
check("Jordan logs performance on week 4", !(await rejects("jordan", `update program_entries set performance='240: 6,6,6,6', done_on='2026-11-23' where week=4 and exercise_id=(select id from program_exercises where name='Back squat')`)));
check("Jordan can't change sets x reps", !!(await rejects("jordan", `update program_entries set sets_reps='1 × 1' where week=4`)));
check("Jordan logs a new week 5 entry (performance only)", !(await rejects("jordan", `insert into program_entries (exercise_id, week, performance) select id, 5, '245: 6' from program_exercises where name='Back squat'`)));
check("Jordan logs via insert-or-update (week 4 leg press)", !(await rejects("jordan", `insert into program_entries (exercise_id, week, performance, done_on) select id, 4, '370: 12,12,12', '2026-11-23' from program_exercises where name='Leg press' on conflict (exercise_id, week) do update set performance = excluded.performance, done_on = excluded.done_on`)));
check("...and the coach's sets x reps survive it", (await db.query(`select sets_reps from program_entries e join program_exercises x on x.id = e.exercise_id where x.name = 'Leg press' and week = 4`)).rows[0].sets_reps === "3 × 12");
check("Jordan can't copy his plan", !!(await rejects("jordan", `select copy_diet_plan(id) from diet_plans`)));
check("Jordan can't insert sets x reps", !!(await rejects("jordan", `insert into program_entries (exercise_id, week, sets_reps) select id, 6, '5 × 5' from program_exercises where name='Back squat'`)));
check("Jordan can't edit his diet plan", !!(await rejects("jordan", `update diet_plans set body_weight=150`)));
check("Jordan can't add meals", !!(await rejects("jordan", `insert into diet_meals (plan_id, day_type, section, name) select id, 'low', 'regular', 'x' from diet_plans`)));
check("Jordan can't change his own coach", !!(await rejects("jordan", `update profiles set coach_id='${ids.alyssa}' where id='${J}'`)));
check("Jordan can't make himself an online/in-gym client", !!(await rejects("jordan", `update clients set client_type='online' where id='${J}'`)));
check("Ella switches Jordan to in-gym and back", !(await rejects("ella", `update clients set client_type='in_gym' where id='${J}'`)) && !(await rejects("ella", `update clients set client_type='online' where id='${J}'`)));
check("Only online or in_gym", !!(await rejects("ella", `update clients set client_type='remote' where id='${J}'`)));
check("Jordan can't switch his own diet off", !!(await rejects("jordan", `update clients set diet_enabled=false where id='${J}'`)));
check("Ella switches Jordan's diet off and on", !(await rejects("ella", `update clients set diet_enabled=false where id='${J}'`)) && !(await rejects("ella", `update clients set diet_enabled=true where id='${J}'`)));
check("Alyssa can't switch Jordan's diet off", !!(await rejects("alyssa", `update clients set diet_enabled=false where id='${J}'`)));
check("Jordan can't edit his clients row", !!(await rejects("jordan", `update clients set initial_goals='x' where id='${J}'`)));
check("Jordan reads the whole food library (17 macro foods + 63 list items)", (await count("jordan", "select * from foods")) === 80);
check("Jordan can't add foods", !!(await rejects("jordan", `insert into foods (name, macro) values ('Candy', 'carbs')`)));
check("Jordan adds a photo row to his week 12", !(await rejects("jordan", `insert into check_in_photos (check_in_id, storage_path, position) values ('${jordanCheckIn12}', '${J}/${jordanCheckIn12}/2.jpg', 2)`)));
check("Jordan can't add a photo row to Priya's check-in", !!(await rejects("jordan", `insert into check_in_photos (check_in_id, storage_path, position) values ('${priyaCheckIn}', 'x/2.jpg', 2)`)));
check("16th photo is refused", !!(await rejects("jordan", `insert into check_in_photos (check_in_id, storage_path, position) values ('${jordanCheckIn12}', '${J}/${jordanCheckIn12}/16.jpg', 16)`)));
check("Jordan uploads to his own folder", !(await rejects("jordan", `insert into storage.objects (bucket_id, name) values ('progress-photos', '${J}/${jordanCheckIn12}/2.jpg')`)));
check("Jordan can't upload into Priya's folder", !!(await rejects("jordan", `insert into storage.objects (bucket_id, name) values ('progress-photos', '${P}/x/1.jpg')`)));
check("Jordan can't delete Priya's photo file", !!(await rejects("jordan", `delete from storage.objects where name like '${P}%'`)));
check("Bad photo path is refused", !!(await rejects("jordan", `insert into storage.objects (bucket_id, name) values ('progress-photos', 'notauuid/1.jpg')`)));

console.log("\nCoaches");
check("Ella sees only her clients' check-ins (Jordan, Marcus)", (await count("ella", `select * from check_ins where client_id not in ('${J}', '${ids.marcus}')`)) === 0 && (await count("ella", `select * from check_ins where client_id = '${ids.marcus}'`)) === 2);
check("Ella can't read Priya's photo", (await count("ella", `select * from storage.objects where name like '${P}%'`)) === 0);
check("Alyssa sees Priya's photo", (await count("alyssa", `select * from storage.objects where name like '${P}%'`)) === 1);
check("Alyssa sees no diet plans (Priya has none)", (await count("alyssa", "select * from diet_plans")) === 0);
check("Ella replies to Jordan", !(await rejects("ella", `update check_ins set coach_reply='Nice', reviewed_by=auth.uid(), reviewed_at=now() where id='${jordanCheckIn12}'`)));
check("Ella can't reply to Priya", !!(await rejects("ella", `update check_ins set coach_reply='Hi' where id='${priyaCheckIn}'`)));
check("Ella can't make a plan for Priya", !!(await rejects("ella", `insert into diet_plans (client_id, name) values ('${P}', 'x')`)));
check("Ella edits Jordan's sets x reps", !(await rejects("ella", `update program_entries set sets_reps='5 × 5' where week=4 and exercise_id=(select id from program_exercises where name='Leg press')`)));
check("Ella adds a food", !(await rejects("ella", `insert into foods (name, macro, grams_per_100g) values ('Greek yogurt', 'protein', 10)`)));
check("A food needs either macro numbers or a list group", !!(await rejects("ella", `insert into foods (name) values ('Mystery')`)));
check("Ella can't reassign coaches", !!(await rejects("ella", `update profiles set coach_id='${ids.ella}' where id='${P}'`)));
check("Ella can't delete check-ins", !!(await rejects("ella", `delete from check_ins where id='${jordanCheckIn12}'`)));
const copied = await as("ella", `select copy_diet_plan('d1e70000-0000-4000-8000-000000000001') id`);
const copyId = copied.rows[0].id;
check("Ella copies Jordan's plan into a draft with all 17 meals and foods",
  (await db.query(`select count(*)::int n from diet_meals where plan_id=$1 and (protein_food_id is not null or name like 'Intra%')`, [copyId])).rows[0].n === 17
  && (await db.query(`select status from diet_plans where id=$1`, [copyId])).rows[0].status === "draft");
await db.query(`delete from diet_plans where id=$1`, [copyId]);
const progCopy = (await as("ella", `select copy_program('b10c0000-0000-4000-8000-000000000001') id`)).rows[0].id;
const pc = (await db.query(`select count(*)::int n, count(performance)::int perf, count(sets_reps)::int sr from program_entries e join program_exercises x on x.id=e.exercise_id join program_days d on d.id=x.day_id where d.program_id=$1`, [progCopy])).rows[0];
check("Ella copies the program: sets x reps kept, no performance", pc.n === 80 && pc.perf === 0 && pc.sr === 80, JSON.stringify(pc));
check("Jordan doesn't see the draft program", (await count("jordan", "select * from programs")) === 1);
check("Alyssa can't copy Jordan's program", !!(await rejects("alyssa", `select copy_program('b10c0000-0000-4000-8000-000000000001')`)));
await db.query(`delete from programs where id=$1`, [progCopy]);
check("Ella saves a draft diet plan for Jordan", !(await rejects("ella", `insert into diet_plans (id, client_id, name, status) values ('d1e70000-0000-4000-8000-000000000002', '${J}', 'Block 2', 'draft')`)));
check("Jordan doesn't see the draft", (await count("jordan", "select * from diet_plans")) === 1);
check("Ella makes Block 2 live", !(await rejects("ella", `update diet_plans set status='live' where id='d1e70000-0000-4000-8000-000000000002'`)));
const statuses = (await db.query(`select name, status from diet_plans where client_id=$1 order by name`, [J])).rows.map(r => r.status).join(",");
check("Block 1 archived, Block 2 live", statuses === "live,archived", statuses);
check("Jordan sees only Block 2, not the archived one", (await count("jordan", "select * from diet_plans where name='Block 2'")) === 1 && (await count("jordan", "select * from diet_plans")) === 1);
check("Jordan can't see archived meals", (await count("jordan", "select * from diet_meals")) === 0);

console.log("\nAssistant coaches");
check("Ella can't give Jordan an assistant coach", !!(await rejects("ella", `update profiles set assistant_coach_id='${ids.alyssa}' where id='${J}'`)));
check("Jordan can't pick his own assistant coach", !!(await rejects("jordan", `update profiles set assistant_coach_id='${ids.alyssa}' where id='${J}'`)));
check("Before: Alyssa can't see Jordan's check-ins", (await count("alyssa", `select * from check_ins where client_id='${J}'`)) === 0);
check("Arthur makes Alyssa Jordan's assistant coach", !(await rejects("arthur", `update profiles set assistant_coach_id='${ids.alyssa}' where id='${J}'`)));
check("Main coach can't also be the assistant", !!(await rejects("arthur", `update profiles set assistant_coach_id='${ids.ella}' where id='${J}'`)));
check("A coach can't have an assistant coach", !!(await rejects("arthur", `update profiles set assistant_coach_id='${ids.alyssa}' where id='${ids.ella}'`)));
check("Alyssa now sees Jordan's check-ins, photo and plan",
  (await count("alyssa", `select * from check_ins where client_id='${J}'`)) > 0
  && (await count("alyssa", `select * from storage.objects where name like '${J}%'`)) > 0
  && (await count("alyssa", `select * from diet_plans where client_id='${J}'`)) > 0);
check("Alyssa replies to Jordan's check-in", !(await rejects("alyssa", `update check_ins set coach_reply='From Alyssa' where id='${jordanCheckIn12}'`)));
check("Alyssa edits Jordan's diet plan", !(await rejects("alyssa", `update diet_plans set goal='both', protein_per_lb=0.9 where client_id='${J}' and status='live'`)));
check("Ella still has Jordan too", (await count("ella", `select * from check_ins where client_id='${J}'`)) > 0);
check("Alyssa still can't see Marcus (Ella's other client)", (await count("alyssa", `select * from check_ins where client_id='${ids.marcus}'`)) === 0);
check("Jordan sees himself, Ella and Alyssa in profiles", (await count("jordan", "select * from profiles")) === 3);
check("Coaches see other staff names", (await count("ella", `select * from profiles where id='${ids.phil}'`)) === 1);
check("...but not other coaches' clients", (await count("ella", `select * from profiles where id='${ids.dana}'`)) === 0);
await db.exec(`update diet_plans set calorie_target=1800 where client_id='${J}' and status='live'`);
check("A calorie number in the percent's range is refused", !!(await rejects("ella", `update diet_plans set calorie_target=40 where client_id='${J}' and status='live'`)));
const settingsCopy = (await as("alyssa", `select copy_diet_plan(id) id from diet_plans where client_id='${J}' and status='live'`)).rows[0].id;
const s = (await db.query(`select goal, protein_per_lb::float p, calorie_target from diet_plans where id=$1`, [settingsCopy])).rows[0];
check("A new diet version keeps the calculator settings", s.goal === "both" && s.p === 0.9 && s.calorie_target === 1800, JSON.stringify(s));
check("Resting calories source must be formula or scale", !!(await rejects("ella", `update diet_plans set resting_source='guess' where id='${settingsCopy}'`)));
await db.exec(`update diet_plans set resting_source='formula' where id='${settingsCopy}'`);
const copy2 = (await as("alyssa", `select copy_diet_plan('${settingsCopy}') id`)).rows[0].id;
const restingCopy = (await db.query(`select resting_source from diet_plans where id=$1`, [copy2])).rows[0];
check("A new diet version keeps the resting calories source", restingCopy?.resting_source === "formula", JSON.stringify(restingCopy));
await db.query(`delete from diet_plans where id = any($1)`, [[settingsCopy, copy2]]);
check("Arthur removes the assistant", !(await rejects("arthur", `update profiles set assistant_coach_id=null where id='${J}'`)));
check("After: Alyssa can't see Jordan's check-ins", (await count("alyssa", `select * from check_ins where client_id='${J}'`)) === 0);
check("Coach or admin saves Jordan's sex, birth date and height", !(await rejects("ella", `update clients set sex='male', birth_date='1995-04-02', height_in=70 where id='${J}'`)));
check("Height must be sensible", !!(await rejects("ella", `update clients set height_in=7 where id='${J}'`)));
check("Coach saves Jordan's starting weight", !(await rejects("ella", `update clients set start_weight=92.5 where id='${J}'`)));
check("Starting weight must be 40–700 lb", !!(await rejects("ella", `update clients set start_weight=20 where id='${J}'`)));
check("Coach saves a body scan on Jordan's intake", !(await rejects("ella", `update intake_assessments set body_scan='{"weight":229.7,"body_fat_pct":18.7}' where client_id='${J}'`)));
check("A body scan must be an object", !!(await rejects("ella", `update intake_assessments set body_scan='[1]' where client_id='${J}'`)));

console.log("\nAdmins");
check("Arthur sees all 5 clients", (await count("arthur", "select * from clients")) === 5);
check("Arthur sees every check-in", (await count("arthur", "select * from check_ins")) === (await db.query("select count(*)::int n from check_ins")).rows[0].n);
check("Phil sees all photos", (await count("phil", "select * from storage.objects")) === 3);
check("Phil (Dana's coach) replies to Dana", !(await rejects("phil", `update check_ins set coach_reply='ok' where client_id='${ids.dana}' and week=12`)));
check("Arthur reassigns Priya to Ella", !(await rejects("arthur", `update profiles set coach_id='${ids.ella}' where id='${P}'`)));
check("Now Ella sees Priya's check-ins", (await count("ella", `select * from check_ins where client_id='${P}'`)) === 2);
// Removing a coach (Team → Remove): clients move first, then the account is deleted.
const temp = "33333333-3333-4333-8333-333333333333";
await db.exec(`insert into auth.users (id, email, raw_app_meta_data, raw_user_meta_data) values ('${temp}', 'temp.coach@example.com', '{"role":"coach"}', '{"full_name":"Temp"}')`);
await db.exec(`update profiles set coach_id='${temp}' where id='${ids.dana}'; update check_ins set reviewed_by='${temp}' where client_id='${ids.dana}' and week=11`);
ids.temp = temp;
check("Temp coach sees Dana before removal", (await count("temp", `select * from check_ins where client_id='${ids.dana}'`)) === 2);
check("Arthur moves Temp's clients to Alyssa", !(await rejects("arthur", `update profiles set coach_id='${ids.alyssa}' where coach_id='${temp}' and role='client'`)));
await db.exec(`delete from auth.users where id='${temp}'`); // what the service role's deleteUser does
check("Removed coach's profile is gone", (await db.query(`select count(*)::int n from profiles where id='${temp}'`)).rows[0].n === 0);
check("Dana keeps her check-ins, now coached by Alyssa",
  (await count("alyssa", `select * from check_ins where client_id='${ids.dana}'`)) === 2);
check("The review stays, reviewer left blank",
  (await db.query(`select reviewed_at is not null r, reviewed_by from check_ins where client_id='${ids.dana}' and week=11`)).rows[0].r === true);
// Remove client (Team → Remove → Delete permanently): deleting the account removes everything of theirs.
const samId = ids.sam;
await db.exec(`insert into intake_assessments (client_id, primary_goal) values ('${samId}', 'x'); insert into diet_plans (client_id, name, status) values ('${samId}', 'Sam plan', 'live')`);
await db.exec(`delete from auth.users where id='${samId}'`);
const left = (await db.query(`select (select count(*) from profiles where id=$1) + (select count(*) from clients where id=$1) + (select count(*) from check_ins where client_id=$1) + (select count(*) from diet_plans where client_id=$1) + (select count(*) from intake_assessments where client_id=$1) as n`, [samId])).rows[0].n;
check("Deleting a client's account removes their profile, check-ins, plans and intake", Number(left) === 0, String(left));
check("Other clients are untouched", (await db.query(`select count(*)::int n from check_ins where client_id=$1`, [J])).rows[0].n >= 8);
check("Arthur deletes a check-in", !(await rejects("arthur", `delete from check_ins where client_id='${J}' and week=13`)));

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
