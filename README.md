# Oak Fitness check-in app

Next.js (App Router) + Tailwind + Supabase. See `SPEC.md` for the full plan; All seven steps are built: sign-in and roles, the database and access rules, weekly check-ins, diet plans and programs, the Excel export, and the finishing screens, reminders and home-screen install.

## What's here

| Path | What it is |
| --- | --- |
| `src/app/(auth)/sign-in` | Email → one-tap sign-in link. Invite-only: unknown emails don't get an account. |
| `src/app/auth/confirm` | Where the emailed link lands; signs you in and sends you home. |
| `src/app/(client)/…` | Client screens (Check-in, My plan, History, Food list) with the bottom tab bar. Clients only. |
| `src/app/(staff)/…` | Coach screens (Check-ins, Clients, Plans) and admin-only Team, with the dark top nav. |
| `src/lib/auth.ts` | `getProfile()`, `requireRole()`, and where each role lands. |
| `supabase/migrations/` | All twelve tables from SPEC.md, the `client`/`coach`/`admin` roles, row-level security, and the private `progress-photos` bucket. |
| `supabase/seed.sql` | Dev-only test data: Arthur and Phil (admins), Ella and Alyssa (coaches), and the five sample clients. Admin emails are placeholders. |
| `supabase/tests/rls.test.mjs` | Access-rule tests on an in-memory Postgres. Run `npm run test:db`. |
| `supabase/templates/magic-link.html` | The sign-in email. |
| `public/brand/` | Oak logo and icon, cut from the canvas screenshots. Replace with the original logo files when you have them. |

Colors live in `src/app/globals.css` as `oak-*` Tailwind colors (`bg-oak-olive`, `text-oak-amber`, …).

## One-time Supabase setup (do it on oak-checkin-dev now, oak-checkin-prod at launch)

1. **Apply the migration.** SQL Editor → paste `supabase/migrations/20261129000000_profiles_and_roles.sql` → Run.
2. **Turn off public sign-ups.** Authentication → Sign In / Providers → turn off *Allow new users to sign up*. Keep the Email provider on.
3. **Sign-in email.** Authentication → Emails → *Magic Link*: paste `supabase/templates/magic-link.html`.
4. **Allowed addresses.** Authentication → URL Configuration:
   - Site URL: your Vercel production address (later, your own domain).
   - Redirect URLs: add `http://localhost:3000/**`, `https://*-<your-vercel-team>.vercel.app/**` (previews) and your production address with `/**`.
5. **Add yourself.** Authentication → Users → *Add user* → *Send invitation* (or *Create new user* with your email). Then in the SQL Editor:
   ```sql
   update public.profiles set role = 'admin', full_name = 'Arthur Bouie' where email = 'you@example.com';
   ```
   Coaches: same, with `role = 'coach'`. Clients are `client` by default; assign a coach with `coach_id`.

The Team screen (Step 7) will replace step 5.

## Step 3: database (dev project)

Paste the three `supabase/migrations/20261129100*.sql` files, then `supabase/seed.sql` (with the admin emails filled in), into oak-checkin-dev's SQL Editor and run. Never run `seed.sql` on prod. At launch, run only the migrations on prod.

Who can see what, enforced in the database:

| | Reads | Writes |
| --- | --- | --- |
| Client | Own profile, check-ins, photos, intake, and **live** diet plan and program; the food library | Sends and edits own check-ins until reviewed; adds own photos; logs performance and date done on own live program |
| Coach | Records of clients they coach or assist, every plan version; other staff's names | Replies to and reviews check-ins, builds plans and programs, intake; adds foods |
| Admin | Everything | Everything, including reassigning coaches and deleting check-ins |

A client has a main coach and, optionally, an **assistant coach** (Team screen, admins only) for clients who work with two people at the gym. The assistant has the same access as the main coach.

Saving a plan as live archives the client's previous live plan (kept, not deleted). Photos live at `progress-photos/<client id>/<check-in id>/<file>`.

## Step 4: check-ins

- `/check-in` (client): this week's questions, up to 15 photos, Send. Weeks run Monday to Sunday, Eastern time. Until the coach reviews it, the client can edit what they sent.
- Photos are converted in the browser (iPhone HEIC included), shrunk to 1600 px JPEG with location data removed, and uploaded to `progress-photos/<client>/<check-in>/`.
- `/coach/check-ins` (coach/admin): To review (every unreviewed check-in), Reviewed (this week), Not in yet (active clients with nothing since Monday). Goal change and Deviation flags. Replying marks the check-in reviewed and emails the client.
- Email needs `RESEND_API_KEY` in Vercel (Preview and Production). Until the domain is verified in Resend (Step 7), it sends from Resend's test address, which only delivers to the Resend account owner's inbox.

## Step 5: plans

- **Food library** (`supabase/migrations/20261130000000_…`): loaded from the template's Food Macros tab (17 foods with grams of their macro per 100 g or per tbsp) and Food List tab (63 approved foods by group). Every food is one or the other.
- **Portions** (`src/lib/plans.ts`): a meal's target × 100 ÷ the food's grams per 100 g (or ÷ grams per tbsp). With a sugary food (high days) carbs split half and half. Same math as the Meal Examples tab.
- `/coach/plans/<client>` (coach/admin): the Plan builder. Edits save as you leave each field. Editing a live plan changes the client's app right away; **Start new version / Start new block** copies it to a draft, **Save draft** saves everything and confirms the client can't see it yet, and **Save + send to client** (which saves first) makes the draft live and archives the old one.
- `/plan` (client): diet by day type with portions and totals; program by day and week, logging performance on each exercise.
- **Targets calculator** (`src/lib/diet-calculator.ts`, top of the diet plan): resting calories from the intake body scan's BMR when there is one (a link switches that plan to the formula and back), otherwise by Mifflin–St Jeor (sex, date of birth and height from Intake; roughly 10 × weight without them) × activity = maintenance; ± a percentage by goal and experience (or training-day calories typed in directly); protein 0.8–1.0 g per lb of body weight; added fat 20–35% of calories (added fat only, like the meals; fat in protein foods isn't counted); carbs fill the rest. A numbered summary at the top shows the working with the client's numbers, and each setting has an ⓘ tooltip. Low days get 20% fewer carbs, High days 20% more. New diet plans start with every meal filled from the calculator (using the latest check-in weight, or the starting weight from Intake before the first check-in). **Fill all meals from targets** (top of the calculator) splits each day type's targets evenly across its meals (or **Only … day** for the day shown). Under-18s get no suggested deficit. Settings are saved per diet version.
- **Diet coaching switch** (top of the Plan builder, per client, on by default): off means programming only. The client's app hides the Diet tab and the Food list; the diet plan is kept for if it's turned back on.

## Step 6: Excel export

`/export/<client id>` downloads a client's plan as `.xlsx` (client: their own; coach: their clients; admin: anyone). Buttons: **Excel** on My plan, **Export to Excel** in the Plan builder (includes a draft being edited), **Export history** on the check-in review.

- `src/lib/export/build.ts` follows SPEC.md's Excel section and `reference/build_export.py`. Overview, Start Here and Program are filled into the template's own tabs (a fifth day and beyond copies the Day A block 12 rows down; up to 10 exercises a day). Diet Plan, Meal Examples, Food List, Check-ins and Food Macros are written by code with live formulas, each with its value stored so phone previews show numbers.
- Programming-only clients (diet switched off) get Overview, Program and Check-ins only.
- `src/lib/export/template.ts` opens the template: its logo drawing (saved by openpyxl) is one ExcelJS can't read, so it's taken out and re-added at the same cell. After saving, a stray `editAs` attribute ExcelJS writes on the logo is removed, so Excel doesn't offer to repair the file.
- Intake test names live in `src/lib/intake.ts`; the Overview tab reads results by those names.
- **Import from Excel** (Plan builder, coach/admin): `src/lib/export/import.ts` reads a filled-in programming spreadsheet (the template's Overview and Program tabs, or a file from Export to Excel). Overview becomes a new intake assessment; Program becomes a draft program, replacing an unsent draft, for the coach to check and send. Labels are found by their text, so small layout shifts still import.

## Step 7: finishing screens, reminders, install

- **Clients** (`/coach/clients`): who's in this week, who isn't, missed weeks in a row, last check-in. Each client links to **Intake and goals**, **Diet and program** and **Export to Excel**.
- **Intake** (`/coach/clients/<id>/intake`): start date, active/paused, starting weight (used by the diet calculator until the first check-in, and prefilled as "Last week's weight" on that check-in), an optional body scan from a smart scale like Hume (weight, body fat, lean and muscle mass, fat distribution, water, BMR and more; body fat feeds the diet calculator when the plan has no estimate, the weight fills an empty starting weight, and the main numbers go into the Excel Overview's body composition notes), initial goals (shown on the client's check-in), injuries, and the assessment that fills the Excel Overview tab. Test names live in `src/lib/intake.ts`.
- **Check-in history** (`/history`) and **Food list** (`/foods`) for clients.
- **Team** (`/team`, admins): invite someone (creates the account with its role and coach, then emails a sign-in link), change roles, reassign coaches, preview who'd get a reminder, send yourself a test reminder.
- **Reminders**: two Vercel Schedules in `vercel.json` call `/api/cron/reminders` on Saturday 9am and Sunday 6pm, Eastern time (`America/New_York`). Vercel sends `Authorization: Bearer <CRON_SECRET>`; anyone else gets 401. Active clients without a check-in since Monday get an email. Test addresses (@example.com) are skipped. Run history and a **Run Schedule** button are on Vercel's **Schedules** page. Vercel delivers on a best-effort basis, so a reminder can very occasionally arrive twice.
- **Home screen**: `src/app/manifest.ts`, `src/app/icon.png`, `src/app/apple-icon.png`, `public/icons/`. The emblem was cut from the logo in the Excel template.

**Online or in the gym** (per client, on their Intake page, coach or admin): online clients use the whole app. In-gym clients train with their coach in person and only get the weekly check-in and their history; My plan, the food list and the Excel download are hidden and their addresses send them back to Check-in. Their coach still builds, logs and exports their plan, and reminders still go out.

**Vercel environment variables for Step 7** (Settings → Environment Variables):

| Name | Preview | Production |
| --- | --- | --- |
| `SUPABASE_SERVICE_ROLE_KEY` | oak-checkin-dev's secret key | oak-checkin-prod's secret key |
| `CRON_SECRET` | – | any long random string |
| `RESEND_API_KEY` | yes (Step 4) | yes |
| `EMAIL_FROM` | after the domain is verified | `Oak Fitness <coach@oakfitness.nyc>` or similar |

## Launch

Step-by-step: [LAUNCH.md](LAUNCH.md). Production gets the migrations plus one admin (`supabase/bootstrap-admin.sql`), never `seed.sql`. Admins add everyone else from the Team screen, and can permanently delete a client who has left (account, check-ins, plans and photo files). The privacy page (`/privacy`, linked from sign-in) shows `CONTACT_EMAIL` for deletion requests.

## Run it locally

```bash
cp .env.example .env.local   # then fill in the oak-checkin-dev values
npm install
npm run dev
```

## Roles

| Role | Lands on | Can open |
| --- | --- | --- |
| client | `/check-in` | Client screens only |
| coach | `/coach/check-ins` | Coach screens |
| admin | `/coach/check-ins` | Coach screens + `/team` |

Screens redirect people with the wrong role, but the database rules are the real guard: a client can only read their own profile and their coach's; a coach reads their own clients; admins read everyone. Only admins can change roles or coach assignments.
