# Oak Fitness check-in app

Next.js (App Router) + Tailwind + Supabase. See `SPEC.md` for the full plan; this is **Step 2**: skeleton, email sign-in links, and the three roles.

## What's here

| Path | What it is |
| --- | --- |
| `src/app/(auth)/sign-in` | Email → one-tap sign-in link. Invite-only: unknown emails don't get an account. |
| `src/app/auth/confirm` | Where the emailed link lands; signs you in and sends you home. |
| `src/app/(client)/…` | Client screens (Check-in, My plan, History, Food list) with the bottom tab bar. Clients only. |
| `src/app/(staff)/…` | Coach screens (Check-ins, Clients, Plans) and admin-only Team, with the dark top nav. |
| `src/lib/auth.ts` | `getProfile()`, `requireRole()`, and where each role lands. |
| `supabase/migrations/` | `profiles` table, the `client`/`coach`/`admin` roles, and row-level security. |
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
