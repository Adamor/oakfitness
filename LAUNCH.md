# Launch checklist

SPEC.md's launch checklist, in the order to do it. Everything here is dashboard
clicking except the one SQL paste. Never paste a secret key into chat, email or
code: only into the Supabase or Vercel field it belongs in.

## 1. Plans and two-factor sign-in

- [ ] **Vercel → Settings → Billing**: upgrade to **Pro**.
- [ ] **Supabase → Organization (Oak Fitness) → Billing**: upgrade to **Pro**.
- [ ] Turn on **two-factor sign-in** for GitHub, Vercel, Supabase and Resend (each one's account / security settings).

## 2. Your domain in Resend (so emails reach everyone)

- [ ] **Resend → Domains → Add domain**: `oakfitness.nyc`. Add the DNS records it shows at your domain registrar, then wait for **Verified**.
- [ ] **Resend → API Keys → Create**: name `oak-prod`, permission **Sending access**. Keep it in your password manager.

## 3. The production database (oak-checkin-prod)

- [ ] **SQL Editor** (check the project name says **prod**): paste all of `supabase/apply-prod.local.sql` and press **Run**. The last line should say 1 admin, 0 clients, 80 foods. This sets up every table, the access rules, photo storage and the food library, and makes you (arthur@oakfitness.nyc) the first admin. No test data.
- [ ] **Authentication → Sign In / Providers**: turn **off** "Allow new users to sign up". Keep Email on.
- [ ] **Authentication → Emails → Templates → Magic Link**: subject `Your Oak Fitness sign-in link`, body = everything in `supabase/templates/magic-link.html`.
- [ ] **Authentication → Emails → SMTP Settings**: Enable custom SMTP.
  - Sender email `coach@oakfitness.nyc` (any address at your domain), sender name `Oak Fitness`
  - Host `smtp.resend.com`, port `465`, username `resend`, password = the `oak-prod` Resend key
- [ ] **Authentication → Rate Limits**: emails sent per hour → `30` (or more).
- [ ] **Authentication → URL Configuration**:
  - Site URL: `https://app.oakfitness.nyc`
  - Redirect URLs: add `https://app.oakfitness.nyc/**`
- [ ] **Project Settings → API keys**: you'll need the Project URL, the publishable key and the **secret** key for step 5.

## 4. Your web address

- [ ] **Vercel → oakfitness → Settings → Domains → Add**: `app.oakfitness.nyc`. Add the DNS record it shows at your registrar. Wait for the green check.

## 5. Vercel Production settings

**Vercel → oakfitness → Settings → Environment Variables**, environment **Production**:

| Name | Value |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | oak-checkin-prod's Project URL (set in Step 2; double-check it's **prod**) |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | oak-checkin-prod's publishable key (same) |
| `SUPABASE_SERVICE_ROLE_KEY` | oak-checkin-prod's **secret** key |
| `RESEND_API_KEY` | the `oak-prod` Resend key |
| `EMAIL_FROM` | `Oak Fitness <coach@oakfitness.nyc>` |
| `CRON_SECRET` | any long random string (set in Step 7 if you already did) |
| `CONTACT_EMAIL` | the address for privacy and deletion requests |

Also add `CONTACT_EMAIL` to **Preview**, so the dev app's privacy page shows it too.

- [ ] Then **Deployments → the latest Production deployment → ⋯ → Redeploy**.

## 6. Smoke test on production

- [ ] On your laptop open `https://app.oakfitness.nyc`, sign in with arthur@oakfitness.nyc. You land on the coach screens.
- [ ] **Team → Add someone → Client**: your personal email, coach = you. Sign in with it on your phone.
- [ ] On the phone: **Add to Home screen**, open the app from the icon, and send a full check-in with 3 photos.
- [ ] On the laptop: the check-in is in **Check-ins → To review**. Reply; the reply email arrives on your phone.
- [ ] **Team → your test client → Remove → Delete permanently**. Their check-in and photos are gone (SPEC: "send yourself a full check-in on production, then delete it").
- [ ] **Vercel → Schedules** (press Ctrl+K / ⌘K and type "schedules" if you can't find it): `reminders-saturday` and `reminders-sunday` are listed. Press **Run Schedule** on one: with no clients missing a check-in it emails nobody, and its run history shows a success.

## 7. Invite the team

- [ ] **Team → Add someone**: Phil (**Admin**), then each coach (**Coach**). They get a sign-in link by email.
- [ ] For each client: **Team → Add someone → Client**, pick their coach; then **Clients → the client → Intake and goals** (online or in the gym, initial goals, assessment).

## 8. Pilot

SPEC.md → "The pilot (2 weeks)": one trainer, 2 to 3 clients, keep the old process running alongside, and ask one question each Sunday.
