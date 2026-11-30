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
// Supabase grants table privileges to anon/authenticated by default.
await db.exec(`
  grant all on all tables in schema public to anon, authenticated;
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
check("Jordan sees his own live diet plan + 6 meals", (await count("jordan", "select * from diet_plans")) === 1 && (await count("jordan", "select * from diet_meals")) === 6);
check("Jordan sees his program, 4 days, 5 exercises, 20 entries",
  (await count("jordan", "select * from program_days")) === 4 && (await count("jordan", "select * from program_exercises")) === 5 && (await count("jordan", "select * from program_entries")) === 20);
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
check("Jordan can't insert sets x reps", !!(await rejects("jordan", `insert into program_entries (exercise_id, week, sets_reps) select id, 6, '5 × 5' from program_exercises where name='Back squat'`)));
check("Jordan can't edit his diet plan", !!(await rejects("jordan", `update diet_plans set body_weight=150`)));
check("Jordan can't add meals", !!(await rejects("jordan", `insert into diet_meals (plan_id, day_type, section, name) select id, 'low', 'regular', 'x' from diet_plans`)));
check("Jordan can't change his own coach", !!(await rejects("jordan", `update profiles set coach_id='${ids.alyssa}' where id='${J}'`)));
check("Jordan can't edit his clients row", !!(await rejects("jordan", `update clients set initial_goals='x' where id='${J}'`)));
check("Jordan reads foods", (await count("jordan", "select * from foods")) === 10);
check("Jordan can't add foods", !!(await rejects("jordan", `insert into foods (name, macro) values ('Candy', 'carbs')`)));
check("Jordan adds a photo row to his week 12", !(await rejects("jordan", `insert into check_in_photos (check_in_id, storage_path, position) values ('${jordanCheckIn12}', '${J}/${jordanCheckIn12}/2.jpg', 2)`)));
check("Jordan can't add a photo row to Priya's check-in", !!(await rejects("jordan", `insert into check_in_photos (check_in_id, storage_path, position) values ('${priyaCheckIn}', 'x/2.jpg', 2)`)));
check("16th photo is refused", !!(await rejects("jordan", `insert into check_in_photos (check_in_id, storage_path, position) values ('${jordanCheckIn12}', '${J}/${jordanCheckIn12}/16.jpg', 16)`)));
check("Jordan uploads to his own folder", !(await rejects("jordan", `insert into storage.objects (bucket_id, name) values ('progress-photos', '${J}/${jordanCheckIn12}/2.jpg')`)));
check("Jordan can't upload into Priya's folder", !!(await rejects("jordan", `insert into storage.objects (bucket_id, name) values ('progress-photos', '${P}/x/1.jpg')`)));
check("Jordan can't delete Priya's photo file", !!(await rejects("jordan", `delete from storage.objects where name like '${P}%'`)));
check("Bad photo path is refused", !!(await rejects("jordan", `insert into storage.objects (bucket_id, name) values ('progress-photos', 'notauuid/1.jpg')`)));

console.log("\nCoaches");
check("Ella sees only Jordan's check-ins", (await count("ella", "select * from check_ins where client_id <> '" + J + "'")) === 0 && (await count("ella", "select * from check_ins")) > 0);
check("Ella can't read Priya's photo", (await count("ella", `select * from storage.objects where name like '${P}%'`)) === 0);
check("Alyssa sees Priya's photo", (await count("alyssa", `select * from storage.objects where name like '${P}%'`)) === 1);
check("Alyssa sees no diet plans (Priya has none)", (await count("alyssa", "select * from diet_plans")) === 0);
check("Ella replies to Jordan", !(await rejects("ella", `update check_ins set coach_reply='Nice', reviewed_by=auth.uid(), reviewed_at=now() where id='${jordanCheckIn12}'`)));
check("Ella can't reply to Priya", !!(await rejects("ella", `update check_ins set coach_reply='Hi' where id='${priyaCheckIn}'`)));
check("Ella can't make a plan for Priya", !!(await rejects("ella", `insert into diet_plans (client_id, name) values ('${P}', 'x')`)));
check("Ella edits Jordan's sets x reps", !(await rejects("ella", `update program_entries set sets_reps='5 × 5' where week=4 and exercise_id=(select id from program_exercises where name='Leg press')`)));
check("Ella adds a food", !(await rejects("ella", `insert into foods (name, macro, grams_per_100g) values ('Greek yogurt', 'protein', 10)`)));
check("Ella can't reassign coaches", !!(await rejects("ella", `update profiles set coach_id='${ids.ella}' where id='${P}'`)));
check("Ella can't delete check-ins", !!(await rejects("ella", `delete from check_ins where id='${jordanCheckIn12}'`)));
check("Ella saves a draft diet plan for Jordan", !(await rejects("ella", `insert into diet_plans (id, client_id, name, status) values ('d1e70000-0000-4000-8000-000000000002', '${J}', 'Block 2', 'draft')`)));
check("Jordan doesn't see the draft", (await count("jordan", "select * from diet_plans")) === 1);
check("Ella makes Block 2 live", !(await rejects("ella", `update diet_plans set status='live' where id='d1e70000-0000-4000-8000-000000000002'`)));
const statuses = (await db.query(`select name, status from diet_plans where client_id=$1 order by name`, [J])).rows.map(r => r.status).join(",");
check("Block 1 archived, Block 2 live", statuses === "live,archived", statuses);
check("Jordan sees only Block 2, not the archived one", (await count("jordan", "select * from diet_plans where name='Block 2'")) === 1 && (await count("jordan", "select * from diet_plans")) === 1);
check("Jordan can't see archived meals", (await count("jordan", "select * from diet_meals")) === 0);

console.log("\nAdmins");
check("Arthur sees all 5 clients", (await count("arthur", "select * from clients")) === 5);
check("Arthur sees every check-in", (await count("arthur", "select * from check_ins")) === (await db.query("select count(*)::int n from check_ins")).rows[0].n);
check("Phil sees all photos", (await count("phil", "select * from storage.objects")) === 3);
check("Phil (Dana's coach) replies to Dana", !(await rejects("phil", `update check_ins set coach_reply='ok' where client_id='${ids.dana}' and week=12`)));
check("Arthur reassigns Priya to Ella", !(await rejects("arthur", `update profiles set coach_id='${ids.ella}' where id='${P}'`)));
check("Now Ella sees Priya's check-ins", (await count("ella", `select * from check_ins where client_id='${P}'`)) === 2);
check("Arthur deletes a check-in", !(await rejects("arthur", `delete from check_ins where client_id='${J}' and week=13`)));

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
