# **Oak Fitness Check-in App: Build Spec and Step-by-Step Plan**

Nov 28, 2026 · @Arthur Bouie

## **What we're building and with what**

A web app on your own domain that clients save to their phone's home screen, and that coaches use on a laptop. You won't write code yourself: you give Claude Code one step at a time from this doc, then test what it built.

| Tool | What it does | Cost while building |
| :---- | :---- | :---- |
| GitHub | Stores the code. Vercel deploys from it. | Free |
| Vercel | Hosts the app. Every change gets its own preview link to test before it goes live. | Free (Pro before real clients) |
| Supabase | The database, the emailed sign-in links, and private storage for progress photos. | Free (Pro before real clients) |
| Resend | Sends sign-in emails and check-in reminders from your own domain. | Free tier |
| ExcelJS | The code library that builds the Excel export from your templates. | Free |
| Claude Code | Writes the code, runs it, fixes what breaks and pushes it to GitHub. | Included with a paid Claude plan |

![how the pieces connect · 5 parts][image1]

how the pieces connect · 5 parts

Phones and laptops only ever talk to the app. The app reads and writes Supabase, sends email through Resend, and is redeployed from GitHub every time Claude Code pushes a change.

The design reference is the [Oak Fitness Check-in App canvas](https://claude.ai/artifact/AYdYoA2bUyXb6v5MNxmG3E). The Excel reference is **Oak Fitness \- Sample Client Export.xlsx**.

## **Step 1: Set up your accounts (about an hour, one time)**

Everything here is clicking, no code. Keep a password manager open: you'll collect a few keys along the way.

* ☐ **Pick the web address.** Something like app.\[your domain\]. You'll point it at Vercel in Step 7\.  
* ☐ **GitHub.** Sign in or create an account at github.com.  
* ☐ **Supabase.** Sign up at supabase.com with your GitHub account. Create an organization called Oak Fitness, then two projects:  
  * oak-checkin-dev for testing with fake clients  
  * oak-checkin-prod for real clients  
  * Pick a US East region for both. Save each database password in your password manager.  
  * From each project's API settings, save the Project URL, the public (anon) key and the secret (service role) key. Never paste the secret key into chat, email or code.  
* ☐ **Vercel.** Sign up at vercel.com with your GitHub account. Stay on the free plan for now.  
* ☐ **Resend.** Sign up at resend.com. You'll connect your domain in Step 7\.  
* ☐ **Claude Code.** Install it on your Mac using Anthropic's Claude Code install guide. It runs in the Terminal app.  
* ☐ **Project folder.** Make a folder called oak-checkin in Projects. Inside it, add:  
  * SPEC.md: export this doc as Markdown and save it here, so Claude Code can read it every session  
  * templates/Oak Fitness \- Sample Client Export.xlsx  
  * design/: a screenshot of each of the four canvas screens, so Claude Code can see what to build  
* ☐ **First session.** Open Terminal, go to the oak-checkin folder, start Claude Code, and give it the Step 2 prompt below.

## **Database: what gets stored and who sees it**

Twelve tables cover check-ins, diet plans and programs. Each row of a table holds one record, like one check-in or one meal.

| Table | One row is | Main fields |
| :---- | :---- | :---- |
| profiles | A person who can sign in | name, email, role (client, coach, admin), assigned coach |
| clients | A client's standing info | start date, initial goals, injuries, status (active, paused) |
| intake\_assessments | The Overview tab of the program template | date, primary goal, injuries and considerations, program thoughts, summary, body composition notes, mobility results, optional 5-rep maxes |
| check\_ins | One weekly check-in | week, sent at, current weight, previous weight, current goals, changes to goals, strength and energy, supplements, deviations (yes/no \+ text), additional info, coach reply, reviewed by, reviewed at |
| check\_in\_photos | One progress photo | check-in, file location, order (up to 15\) |
| diet\_plans | One version of a client's diet | name, live from date, body weight, est. body fat, status (draft, live) |
| diet\_meals | One meal on one day type | plan, day type (low, med, high), section (training, regular), name, order, protein, carbs, added fat, example foods |
| foods | One food in your library | name, macro it covers, grams of that macro per 100 g (or per tbsp), food list group (use freely, sparingly, avoid, high-day sugary) |
| programs | One training block | name, weeks (10), injuries, goals and notes, live from date |
| program\_days | One training day | program, label (Day A · Lower), order |
| program\_exercises | One exercise on one day | day, name, order |
| program\_entries | One exercise in one week | exercise, week, sets x reps (coach), performance (client), notes, date done |

**Who can see what.** These rules live in the database itself (Supabase calls them row-level security), so they hold even if a screen has a bug.

| Role | Can see | Can change |
| :---- | :---- | :---- |
| Client | Their own profile, check-ins, photos and live plans | Send check-ins, log their own performance |
| Coach | Clients assigned to them | Review and reply to check-ins, build and edit plans, export |
| Admin (you and Phil) | Everyone | Everything, plus inviting clients and staff and reassigning coaches |

## **Screens and how they behave**

Four screens are already designed on the canvas. The other six are simple pages Claude Code can build in the same style.

| Screen | Who | What it does | On the canvas |
| :---- | :---- | :---- | :---- |
| Sign in | Everyone | Enter email, get a one-tap sign-in link. No passwords. | No |
| Weekly check-in | Client | The PDF's questions, photos, send | Client · Weekly check-in |
| My plan | Client | Diet by day type, program by day, log performance, download Excel | Client · My plan |
| Check-in history | Client | Past check-ins and coach replies | No |
| Food list | Client | Approved foods by group | No |
| Check-in review | Coach | This week's queue, answers, weight trend, reply | Coach · Check-in review |
| Plan builder | Coach | Edit diet and program, export to Excel | Coach · Plan builder |
| Clients | Coach | List of their clients, last check-in, missing check-ins | No |
| Intake | Coach | The Overview tab: goals, injuries, assessment results | No |
| Team | Admin | Invite clients and staff, assign coaches | No |

**Rules the screens follow**

* Check-ins are due Sunday. Clients who haven't sent one get a reminder email Saturday morning and Sunday evening.  
* Last week's weight fills in from the previous check-in. "Same as last week" copies the supplement list.  
* Deviations is None or Yes. Yes opens a text box.  
* Photos: up to 15 per check-in. iPhone photos are converted and shrunk on upload. Only the client and their coaches can view them.  
* The coach queue flags "Goal change" when Changes to goals has text, and "Deviation" when Deviations is Yes.  
* Sending a reply marks the check-in reviewed and emails the client.  
* A plan saved as live replaces the client's current one. Earlier versions are kept, not deleted.  
* Meal portions come from the food library: a meal's macro target times that food's grams per gram of macro. That's the same math as the Meal Examples tab.

## **Excel export: how it fills your templates**

Tabs with a fixed layout are filled into the template file. Tabs whose length changes (more meals, more check-ins) are written by code in the same layout as the sample. Every total, calorie count, percentage and portion stays a live formula.

| Tab | How it's made | What goes where |
| :---- | :---- | :---- |
| Overview | Template | A11 plan date. D14 goal, D16 injuries, D18 program thoughts, D20 summary. A23 assessment date, D24 body composition, D28 mobility summary. Mobility results in D32 to D53, on the line under each label. 5-rep maxes in D57, D59, D61, D63, D65. |
| Start Here | Template | Fixed text, nothing filled |
| Diet Plan | Code | Name, body weight and body fat in B5 to B7, lean body mass formula in B8. One block per day type with its meals, then total grams, calories and percent of calories as formulas. |
| Meal Examples | Code | One row per meal. Portions are formulas: the Diet Plan target times the food's grams per gram of macro from Food Macros. |
| Food List | Code | The food library grouped by Protein, Carbs, Vegetables, Added fats, Drinks and condiments |
| Program | Template | A1 title, A2 injuries, A3 goals. Day blocks start at rows 7, 19, 31 and 43, 12 rows each, up to 10 exercises. Week 1 is columns B to E, Week 2 is F to I, and so on to Week 10 in AL to AO: date on the day's header row, then sets x reps, performance and notes. A fifth day copies the Day A block 12 rows further down. |
| Check-ins | Code | Initial goals in C4. One row per check-in from row 7, every PDF question in its own column. Change in weight is a formula. |
| Food Macros | Code | One row per food in the library |

**Done means:** the file opens in Excel with no repair warning, changing a meal's protein updates its calories and portions, and it imports cleanly into Google Sheets.

I've also sent the Python script that built the sample file. Put it in the project folder as reference/build\_export.py. Claude Code can copy its layout and formulas exactly.

## **Steps 2 to 7: build it, one step per session**

Each step is one Claude Code session: paste the prompt, answer its questions, then do the check before moving on. Claude Code works on a separate branch for each step, so Vercel gives you a preview link and nothing touches real clients until you merge it.

1. **Step 2: Skeleton, sign-in, first deploy (1 session)**  
   * Prompt: "Read SPEC.md and the screenshots in design/. Set up a Next.js app with Tailwind and Supabase for the Oak Fitness check-in app. Add email sign-in links and the three roles. Use the Oak colors and logo from the screenshots. Push it to a new private GitHub repo called oakfitness."  
   * You: in Vercel, import the repo. Under environment variables, give Preview the oak-checkin-dev keys and Production the oak-checkin-prod keys.  
   * Check: open the preview link on your phone and sign in with your email.  
2. **Step 3: Database, access rules, fake clients (1 session)**  
   * Prompt: "Create the database tables and the who-can-see-what rules in SPEC.md as Supabase migrations. Apply them to the dev project only. Add test data: me and Phil as admins, Ella, Alyssa and Grisselle as coaches, and the five sample clients from the canvas."  
   * Check: sign in as a fake client, then paste another client's page address. You should get blocked.  
3. **Step 4: Check-ins (1 to 2 sessions)**  
   * Prompt: "Build the client Weekly check-in screen and the coach Check-in review screen from SPEC.md and the screenshots, including photo upload (up to 15, converted from iPhone format), the Goal change and Deviation flags, and the reply email."  
   * Check: send a check-in from your phone with 3 photos. It shows up flagged in the coach queue, and your reply lands in your inbox.  
4. **Step 5: Diet and program (2 to 3 sessions)**  
   * Prompt: "Build the Plan builder and the client My plan screen. Load the food library from the Food Macros and Food List tabs in templates/. Portions use the math in SPEC.md. Clients can log performance on each exercise."  
   * Check: change Med day protein on a meal and see the client's portions update. Log a set on your phone and see it in the coach's program grid.  
5. **Step 6: Excel export (1 session)**  
   * Prompt: "Build Export to Excel from the Excel export section of SPEC.md, using templates/ and reference/build\_export.py. Coaches and clients can both download it."  
   * Check: the "Done means" list in the Excel section.  
6. **Step 7: Finish and get ready to launch (1 to 2 sessions)**  
   * Prompt: "Add the Clients, Intake, Check-in history, Food list and Team screens. Add Saturday and Sunday check-in reminders through Resend on a Vercel cron job. Make the app installable on a phone's home screen with the Oak logo as the icon."  
   * You: connect your domain in Vercel and in Resend. Both show the DNS records to add at your domain registrar.  
   * Check: a reminder email arrives, and the app opens from your home screen at your own address.

**When something breaks,** tell Claude Code what you did and what you saw, with a screenshot if you can. Don't move to the next step until the check passes.

## **Testing and the pilot**

Test on the dev project with fake clients until every box below is ticked, then run a two-week pilot with real people.

**Before the pilot**

* ☐ A client can't open another client's check-in, plan or photos, even by pasting the address  
* ☐ A coach sees only their own clients. An admin sees everyone.  
* ☐ The sign-in link works when opened from the Gmail app and from Apple Mail on an iPhone  
* ☐ Photos from an iPhone and an Android phone upload, and 15 is the limit  
* ☐ A check-in with a required question left blank won't send, and says which one  
* ☐ Last week's weight and "Same as last week" fill in correctly  
* ☐ Changing a meal target updates the client's portions and the export  
* ☐ The export opens in Excel and Google Sheets with no errors  
* ☐ Reminders go only to clients who haven't sent a check-in  
* ☐ Everything works on a phone screen and a laptop screen

**The pilot (2 weeks)**

1. Switch Vercel and Supabase to their paid plans, then move the code to the prod project (see the launch checklist).  
2. Pick one trainer and 2 to 3 clients who will tell you what's annoying.  
3. Keep your current check-in process running alongside the app, so nothing is lost if something breaks.  
4. After each Sunday, ask the pilot group one question: what took longer than it should have?  
5. Fix what comes up, then invite the rest of the clients a few at a time.

## **Launch, monthly cost and privacy**

Running it for real clients costs about \$45 a month, mostly because both free plans rule out a live business app.

| Service | Plan for launch | Monthly cost | Why not free |
| :---- | :---- | :---- | :---- |
| Vercel | Pro | \$20 | The Hobby plan is for non-commercial, personal use only ([Vercel](https://vercel.com/docs/limits/fair-use-guidelines)) |
| Supabase | Pro | From \$25 | Free projects pause after a week of low activity. Pro adds daily backups. ([Supabase](https://supabase.com/docs/pricing)) |
| Resend | Free tier | \$0 to start | Check its pricing page if you send more than a few thousand emails a month |
| Domain | The one you own | \$0 extra |  |

**Launch checklist**

* ☐ Upgrade Vercel and the Supabase organization to Pro  
* ☐ Have Claude Code apply the database to oak-checkin-prod and load the food library and staff accounts, with no fake clients  
* ☐ Turn on two-factor sign-in for GitHub, Vercel, Supabase and Resend  
* ☐ Verify your domain in Resend so emails come from Oak Fitness, not a test address  
* ☐ Add a short privacy note to the sign-in page: what's collected, who sees it, how to ask for deletion  
* ☐ Send yourself a full check-in on production, then delete it

**Privacy.** Weights, progress photos and the supplements/PEDs question are sensitive.

* Photos sit in private storage, and the app shows them through links that expire.  
* Only the client, their coach and admins can see their records.  
* Every staff member has their own login. No shared accounts.  
* When a client leaves and asks, delete their photos and check-ins.

If you start taking HSA/FSA payments or working with clinicians, ask a lawyer whether health-privacy rules apply to this data.

[image1]: <data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAkAAAADmCAIAAACyIq27AAAvW0lEQVR4Xu2deVQUV9r/3//bk+Rk8iaT+CaZmMmc/BKTOJlM8ksmyzvJLzmZo4lxRcUFEfd935W4EeO+7zvucd8XVEBQUBFkkVUBQUDZEQFZ6vd0P3ItbgE21Uh3dX8/5546z33q1q0uqvp++lY33f+lAAAAAAbkv+QEAAAAYAQgMAAAAIYEAgMAAGBIIDAAAACGBAIDAABgSCAwAAAAhgQCAwAAYEggMAAAAIYEAgMAAGBIIDAAAACGBAIDAABgSAwsMH9///j4eDkLAADANdAvMFNN3Nzc5BaNB+9Cmxw5cqSUdBC0j7ZxeeONN5YsWSJnayMiIuJZP5hGgR7kxo0bpcy7776rzthCXFycIf4OAADrcVyBUZ/3798XsUkz+pgcSWBfffWV+hFqH23jUr/AaO+ff/45xwYSmPQ4qZqSkqLO2AIEBoDzYavA6smImPPSqkuXLnFGu0q9ibbKGeKdd95ZuHChYhnNi4uLeVXbtm15bVVV1XPPPWeySM7X11dspVSP6eXl5bRcs2ZNSUmJWCv6p2WvXr2+/PJLzlRUVHCDt99+mzP5+fmiQ84waWlpnPHz8+PMtm3bKLNixQqKs7KyaBkVFUWZoUOHcoPly5eLfj788EMRkxQVzYGIQ/7tt994c3HIDPXAeZPlQPhgf/jhB86IAxF7X716tXpzYuzYsbyqe/funKE4Nja2devWFLz55pucpMdAp6Bly5bcWGwu4DxBhyAyZ8+e5eTWrVvVjb29vSl54cIFrnp6erZo0UKxHL7oh1fREdGp6d+/v8jQIXCDf/7zn5zRbgWBAeB82Cow/2oos3LlSjFG7N+//9VXX6WgefPmrVq1Onny5CeffCLW8rYvvfQSxTRKivyQIUNoqKWgTZs2lPzxxx8pEO0HDhxIEwsKsrOzlZoCo2Tv3r1pKKfg2LFjYpMJEyb8+c9/fv/998UulOoxnaAHdvjw4boE9sILL3zwwQe8R4opSUMqxXRoohlDD5IOljIU3Lt3T/QzevRo0ZIFZrJo6fbt2zzCfvvtt/Pnz6dg/PjxvJVWYLzVkSNH+EDqOWSmT58+lKHG/Kfjg6UDmThxoqn6QHjv06dPX7VqFQUkD7G5Ytljz549165dS0FkZCRnaNfvvfced26yHBE9hpdffpnOF6mIMnQ61J3wlHTLli3qPz5vq/6zqKHMa6+9JmKeflEwaNCgXbt2NWvWjK8NOqKPPvrIZDl9VJ02bRrFc+fO5QupsrKy1q0gMACcD1sFJhBJDl588UWaY6kzHGdkZHBw5coVTtKIo96cJkYirvUWIgXbt29XagrMy8tLrKWRi4PZs2drN1eqx/R27dpxtS6B1Z+U0N5CTEhIoGDfvn0my1jMAuMHTNB06q233hKNRf+SwJKTk001D6SeQxaY6riFyPM/xbL3zz77TDQWDSQoP3jwYA5Em/bt23PMEuVkYWGh1AlVS0tLRbxnzx4OpD+LehPRIQmeg71796q75Vi6KWp5aI+rPj4+165dq3UrCAwA58NWgUnJSZMmff3117m5ubwqKirKZJmXCGjGw9uqt/rmm2+mTJlCEwJp3KlLYL6+vkpNgYk3hEyWiRoHmZmZnCSbqnvmEZBGOq5aLzCCXulzVWQYrcA4oLkpxeQhFphoQPaivxXH33//Pa8yaQS2adMmU80DqeeQBaY6BMarFMveaTqlPi+iAbehHbWxTIJ79erFmZ9++onX8j1ApabAuI2IpSrF3bp1UyfFn0W0YbiByQIFtHdTzetHqe2I6PoRVaWOrSAwAJyPRhYY53/++WexSt2Ghi2++ydtmJeXx721bNlSJKmampoqYnWHVgpsxIgR2s0VjcC4gQg4Vm8iYnqBf+rUKQr4ztvjjS00VGA0B+K7edyYV9HylVdeEclOnTrxSwH1gdRzyAJT9e01pbbhXrHsXZgyJCSE7wAz9GcR7U0qgYnkv/71L47VAqOJtXovimUTmvCJePfu3Rxwpi6BUZ9DhgwxVU+ypbkUP07tEYlqrTMw3goCA8D5sFVgatR58fnAzz77rFmzZjSykG/UbTgQ8FY0XksZfvnMschbIzAyAcW0d95WbK7UIbDnn3+eP9cwbNgwzohNRMwfpqBjkaZ0xPjx4ynTunXrOXPm8Cacr0tg3ObVV1/t2LGjqfoT5OyGDz74gPfI4zsfSBvLfMhktcCI7777TqltuBfBl19+OWbMGAo++ugj0aCoqIgyv/76K21uqikwOo/8kY2//e1vSrXAXn/9df48RZcuXUQnSvVbcbSK/2icFEFdAouJieF9iYzJ8mH6qVOn0gmirhTNEe3YscNkec3k7u5uqv7AiHYrCAwA50O/wKynvLycBqzQ0FB5hQoaXL7//ns5axuVlZX86vsvf/nLUwev8PBw9USkHqjZw4cP5awu6G+i3WlgYGBiYqI6QwcSEBCgWA5kw4YN6lW2UNchFxQUUF58XlGxnB3+Nwl1ezEDoyR/9lKC//7kJHlFvdAmSUlJ6kxKSgol+d3TuqAG/CcSWLMVAMDQNIXArMGkes+/UaAOJ0+eLOLmzZvXXG8M+OOC6gMpKSmp2aQpEAJTI70HBgAATYxDCOzMmTPNmjWTs7Yh/vOJaVw7NiXSgcirmwQTBAYAcDwcQmAAAABAQ4HAAAAAGBIIDAAAgCGBwAAAABgSCAwAAIAhgcAAAAAYEggMAACAIYHAAAAAGBIIDAAAgCGBwAAATsXVKwGBASdQHL8EXTT/uIctQGAAAOeBhsWrV2r5imrggMTeDA+6eFrONgQIDADgJESEXy7If/KTTMDxiYq8cjFQ/zwMAgMAOAPh4Zeio5/8yB8wCtnZWTRvlrPWAYEBAJwB3YMgsDu6zx0EBgBwBnQPgsDuXL7kJ6esAwIDABieoqJ8CMy4xMdFyinrgMAAAIYHAjM0EBgAwHWBwAwNBAYAcF0gMEMDgQEAXBcIzNBAYAAA18XxBRYbG7ty5cqKigp5hdUkJia2adNGzjoFEBgAwHVxcIE9//zzffr02blzp8lk8vfX+U1XERERtLmcdQogMACA6+LgAhPiSU9Pj4w0D9YiQ2I7c+YMZzw8PEwWeFVRURFXx40bp1QL7K233qLlSy+9xG2OHTvGbS5fvswZrnp5eXG1bdu2VCWDlpSUcMYBgcAAAK6LgwusRYsWZJHvvvsuKCiIM6baBNajR4+srCxS1Nq1azmTkpJCzuPGLLANGzYEBwdTUFZWxm3Ky8sXL17MbUhUr7zyyu3bt6laUVExefJkCsLCwr755huxRwcEAgMAuC4OLjCGRPLBBx/8/e9/V+oQmGjJcWhoqKkapeYtxHPnzv3nP/+hwMfHR93m0KFDHP/000/cjxqe/DkgEBgAwHVxZIFVVlaaqsUjYpHx8PC4cOGCOkMzJ9GGZldilVpgS5cu7devX2pqqsiIgDh58iRVly1bRsv+/fuLvMMCgQEAXBdHFphiscunn35KonrnnXfGjBlDmX/84x/du3f38/NTG+ijjz46cOAABevWreNMXFwcz7GUaoF5eXktWrSIgtLS0qSkJA6+/PJLbkPLjz/++Pjx4xQcPHhw+vTpFMTExPTq1UttOEcDAgMAuC4OLjDi8uXL/v7+Dx8+FJnIyEj1JxJZMHfv3hUZotaPLIaFhamr4uMbguDgYHW1qKhIXXVAIDAAgKuQlBhDusrNuScyji+wp+LIM6RnDQQGAHAVWGBUwq5d5IwTCMxZ/0nZGiAwAICBiYy8wk6yrhyXMk4gMFcGAgMAGBgSWEpKgpytAzEDo5KRkao4xQzMlYHAAAAGRofALl8+JzIQmKGBwAAABqZBAktNSaysrFRnIDBDA4EBAAxMgwSmxSkFdj3sWnHxAzlbLzu2+8opIwCBAQAMjCMI7OrVK+3b/Uylr5envM5CQX5+QEAt/5i1YMG8+Pg4OWszmzdvvH//vpytF3rwcupppKenzZjhLWdVXAwMkFONDQQGADAwDiIwDnJzc7q4day50kxqaupvPrPl7DMTWNPwVIHN+/03OdXYQGAAAAPjUAIjli1bwjMPmnUp1TMbtcC6u3cVeRJY507ty8rK5syeuXbtaspMnjSBlls2b+LGXbt0Eo0pTk1JEVUJTvIyMzNDndy9a6dYGxEeHhoSou1BNKDGoirRx9OjV093CoYMHhgcHEQC42Z9vXpTlQKPXt0Vi8UjIsIVlcBo9llUVEhBt66daXnq5ImtWzYXFhb27NHtcdd6gcAAAAbG0QTm67t1/74/KCgvL6dxnMZ6RTMD4/zDhw9JYEFBj/+lWjgjOjrq2rWrInkrKUnEO7b7UqnVLpQUdylZYOf8zq5ds0qsFUt1lUtdDSRIYGQdjjt2+IUE5u09leKQkMubN2+kQLzx1qF9W0UlMNHbvXtZtLx5M6ZnD3dWmo1AYAAAA+NoAnPr3KGIxubCwvXrzT/NNWrkcEUlMMrTlIvzLLBr1dvyKO/p2Ss7+35xcbHocMP6dbyKrVAP8fFx3JIFFhgYUL/A1Dy1gWIRGP+WmGJpIG4hCoHxV+DzWqU2gfGslJk4YZx7NzdR1QcEBgAwMA4isMmTJlChkTovN5cyaWlpO3du37hh3ZzZM7kNrbpw/hzlu3V14zwLbP26NcFBF2lCw7fdBg3sT0obPmywYrEdbUXzORbArFkzRo8acfFiYI/uT25CCqh65vQptcCIoUMGDh8+pItbx6f6qdYGR44cptmSaEMCGzlyGD1OWpufn68VGOV37945csRQFnBcXOySxQuzs7PpbzJ2zCgxd9yxw3fwoAHLly3t17f2z7xYDwQGADAwjiCwWklOThYzEom68orld78SE2scTnR0lLoq7ihqoXmenKpGaywrIf2ImARGy6SkxCerNajbq6mqqspXTb8Uzdfn6wMCAwAYGIcV2LPm97k+ckoDeSs0JISmTStWLJPXWYH0T98sMIcCAgMAGBiXFRhQIDAAgKGBwFwZCAwAYGAgMFcGAgMAGBgbBVZRUQGBGZfw68FyyjogMACA/bFRYAQEZlx0nzsIDABgfxpFYNnZmXIWODyVlfpnzxAYAMD+2C4wxYYX8sBelJWVWs5albzCOiAwAID9aRSBKXCY0aDzVVxcJGetBgIDANifxhJYZmYajYlUMjJS8/NzUByz3LlzK+jiaTpNFRUV8ilsCBAYAMD+NJbAgEsBgQEA7A8EBnQAgQEA7A8EBnQAgQEA7A8EBnQAgQEA7A8EBnQAgQEA7A8EBnQAgQEA7A8EBnQAgQEA7A8EBnQAgQEA7A8EBnQAgQEA7A8EBnQAgQEA7A8EBnQAgQEA7A8EBnQAgQEA7A8EBnQAgQEA7A8EBnQAgQEA7A8EBnQAgQEA7A8EBnQAgQEA7A8EBnQAgQEA7A8EBnQAgQEA7A8EBnQAgQEA7A8EBnQAgYFnTkp22R+hecvP3ENxpnIoLL+wpFI+2XqBwIAObBVYYMAJKlFRV1OSE1CavMRHR1/jU1BZWSGfGwfg/Ykx701AcfLy9ex4+cQ3nMYSWHFxET8jYm+Ga54vKI5SoiKv8GmSz18D0S+wR4/KaPelpQ/lFaDJSYiPsv1SaHR4dPtxXmJ63iMUZy2fecfSWf546k359DeQxhIYPRGystLlLHBI+NVGeXm5vMJq9AuMdlxUVCBngZ0oKyu9HhYkZ+3HzbulNK7NOpSpHfJQnKy4Lb9N5/rhoyr5ImgIjSIwB3wZB+onPz/HlrOmU2C0S5qByVlgV66E+sfF3ZCzdoJGtDNRhdrBDsUpC71SoTMuXwQNwXaBBQedTkm2qQdgF0pKinU7TL/A5BSwN+XljxzkvOy/kkfDmXaYQ3HiQmc8r1j/G7G2C8xBLn6gA93nTqfAYqKvySngAOi+DhqXAZtSITBXK3TGd1/OlS8Fq4HAXJmI8Mtyyjp0CuzWrVg5BRwAB3kO/99fzW/sa8c4FCcudMbH7UqTLwWrsVFgRUX5DnLxAx3Ex0XKKeuAwJwKB3kOQ2AuWCAwoBsIDJhxkOcwBOaCBQIDuoHAgBkHeQ5DYC5Y6Iz3Wx1+I+Ky7pKVqd9/EJihgcCAGQd5DkNgLlhsnIHZCARmaAwpsJycnB07dlRUPP7o7f79+7/99lsKTCaTm5tbjaZNRZs2bXbv3i1nbYP6nDBhgpx9NjjIc9jBBXYtJnnfMb+03DLtqsYttBepKmV0lC+/+feJ85e1ebsXCMx68vPz/aspLS2VVzcGNOxMnTpVzjoqBhPYlClTyFItW7ZcvHixyQIl165dy4H1BAUFNXST+qHeFi5cKGdtg/qki0nOPhsc5Dns4ALjS+7FP/1Ju6pxy1/earF87RaOyZq004S0PG2zBhXqZO+RM9q83QsEZj08cPlY+Otf//rFF1/ILWyG+u/QoYOcdVQMJjD64/7www/qqqISGC1nzpxJwbp163isOX/+PFXd3d3//e9/v/vuu5SZPn06t2S4nzfeeINiuiAe92shNjaW22zYsIEzUicEV1944QWTRmDcp9iFUr1TynNV27+w8tatW7l969atOZOamsptXn/9dap+/PHHXB02bBg3ePjQpu+WdJDnsOML7MjpQFqqM96z59Gyxdt/FZlL4XF8UlLuP1Rvzi2JXQdOcOZfX//vO38zX0Kjx09Vt7x4NbpZs2Yct/ywFe/xx9Y/8+ZJGeZvKpkzfykFpDpe22fAEF579GwQb9j8f8yXyoetPuaqCQKrDSMKTFQ5rqio4FPftm1bzkvDQnp6OldHjBhB1YiICIrHjx9PyxYtWvAmNLhRtXv37iYIrB5sF5i4cyiQBHb37l0Kdu7cuWrVKgoePXpEAqNg3LhxNO5zy9WrV1NA03CKab7M3dJy3rx5oluq9u7dm4O8vDwOqBPWjGhz+PDho0ePmmoKLCoq6k9/+tO9e/doykgBZciO3t7eOTk5VL158yZvW1hYKK5I2oQC3oQzJgvUPweUad68+csvv8yXY6tWrWhzCiIjI8mjlBd714GDPIcdWWA3k++/1eLtdIsJRJLizz7/V1RSBgVu7j05Q+45fyniOQvqHmjVyg2+wdfNL1zu5JRyZvDwMTN8Fqj7FI1FMOv3xRyc8g+lwqtIYK+/8Wa7jl0mTZ81b7H5Ut998GTb9p157WuvNf/vl1+OupVJVVIgbw6BaTGiwPgW4k8//cT6ocy5c+fi4+NNllGChwXF8vKahwWqdurUKSwszGR5ccwC++STT4YMMb/ooa42btxIwaZNmzw9PU0QWD00gcB4PiTo2bMnC0wxf2dSOQfqFzKlpaXc8v3331d3vmvXLtGJr68v98+rOJg7d+7kyZNFRi0wGsJEzIhtS0pKWGnq/hXLJqKN2IRvIdJBUVxVVSXai62ef/55CqhDujrV2zYUB3kOO7LA6O/8/Y+tqfyf91p+9b/fiiQH4yb/yjEt4+/kUpB8r5hi8YYZBaIxBa1/bq/eXASiUEbty6kzf+OTzvgFXSeBjZ3kLRrTA5M2V8MZCEyLEQXm4+Njqr4NExwcrD7R9NJcqTks0ItydQOCBcYdUrBmzRpa0gxMZCCwOrFdYE+9hfjpp5+K08PULzDm0qVLlKEpjshQdceOHRzUKjBa+8svv4iMWmD0GK5fvy6qimrb0NDQzz//XJ3hQPuwTTUFxplbt26p2zDabRuKgzyHHVZgCWl5pppwXgS/dHDjmJaHTwVQIKZKoqi3GjRstJRRt6SyZJX5RfHilRtIXVRdu3lXj9591Q1IYDT3EpvTbEy91mS5kyllIDAtRhQYBStWrOAgM9M8yZbbKUpKSgoPC3v37pUa1CqwV199VWQgsDqxUWCLFi0yWZg9ezYHikZgfEbXrVu3bNkyk+UOm1ZgWVlZFPTp04fmQz/++CPFSUlJtFS/KUrVOXPmJCeb30KvVWAcTLJgqikwvo1J83rSLb+19s0339CU//z585SnR8jb5uTk0ASRe1NvwhmTRmCvv/46vbZKTU2lPinj5+dHy+PHj7ds2VI8JH04yHPYYQX2zb//n0nlGJPlZiAHr73WfMuuAxR0ce/FGWL+UvOgoL2F2HfgsG17DomutIHUXtrphcsRew+f5qRaYNv/MN/Enuw9+72WH/La5v9jvlSSMgpbvG2+VHhzCEyLQQWmWMaH2FjzcErB6dOnabJFZ7ysrIyHhfz8fDEsmCzvptPYQkGvXr20Atu0aRMFffv2pVndO++8A4HViY0CY2jc9/f3r//XzKqqqupvIMHvh0lER0cXFDzlp8vCw8PlVDW0OV0r6gzZVF0NCAhQV5XaNtEiNaArtbi4WJ3RgV2ew5ma/z91WIHVVdgNsSnZUqauj9qnZpeE3EjQ5q0s8Xdyo27V+UtptzKLrkbdUmeCwm5qmzlaaUqB3cu6K2WMJbC6ePTokXRvJjg4WBoWaNhUV7WwDo2FIQUGGh27PIfj4m7QfgsKnnwTuUEFVn8Gpf7SlAJLSoyhSy4i4slXmDuHwFwWCAyYsctzmAXGJS8vWzGgwKSPTtSaQam/NL3AuOTk3FMgMIMDgQEz4lltx3L7VqzhBIZie6Ez3ntpqPZ6eCbFX85AYIYGAgNm7PIcFjOwK6GP34CEwFyw2GUGFhpyvqqqSsEMzOBAYMCMXZ7DLDAeRxgIzAVL0wssPT1ZZCAwQwOBATMO8hyGwFywNKXAtEBghgYCA2Yc5DnsCALbtnufNony7IpTCmzHdvN/jlrPqZMnDh8+KGdtID09raGPwUquh117Rj3rwJkF1r7dz1y6u3eV1z0zzp49c2D/PjmrYf++P+SUXXkWz2Ed2C4wOt0i7j+gv7aBVNZs2Cpl+vWr8YUXDlVOXbgkrurOncxfRmV98fLqo03aXo6cPK9NNqg4h8CGDR3M54WrIrCScWNHDRzQV87awNWrV/gxdO3SSV5nG5s3b6z/6LZt2yKnnhlOLjAObt1KmjB+DAWVlZUTJ4zbtPHxt78X5Oe7d3M7cfwYV7ds3rRh/Tr12lEjh8+c4c1VQXJysmfvnmFh1yjOzr4f4H/h5MnjYq0Q2JnTp7q7d1m1cjk3uxgYMG7s6N98ZlN13do1nTq2mzxpAm9Cr7xo1YMHDyjevXsnLRcumLdz53bRZxPQKM9h22kUgbl368qxENjc+Qs9PT0CQ24k3yseO258uuUfjSm4HB5L7TkQPRw6bv7lrdTski5dOvnuOaDufPma9erkcb/Avn29aEnxrzNn03LKtOm0TLn/cPyEiRu37uBmXB09dixXqeXSFWvo8VyPTeHMyFEjV6zZoN4RF7WMuZDAfObOE9VV6zZt2b6HAlru2neEggWLl3bv7r597+NHuG3nH7Tf21kP0msT2NBhw/gBk4Rm/zaXgrOBofMXL+W1lBk2fLhoPH7SpJGjRiWkm3/VZf0W87eQ0N/5j0MnevRw5z+p7uIcAqPRg4PAQPO3E4hn9/JlS2lISUpKvHEjIjQk5M6d1Fkzf/X3v1C93WPINwGWJDeYPm2K1CAo6CI5Mjvb/N8mNEqUlZWNHDmssLCQdteta2duU1VVJcYcwtvb/LNeQmAUiAepRQx0Pj6zaEcc04527PCl4Y525D19Ko2HlMzNzeF+eMD06uPxuAtFoZakNyEwGipp7c2YGIr52Ldu3UxxXl5eXy/PK1dCxYa6cQmBzZs3l30w49fptOSLg2TGDRYvWsBrO7Rv++jRI1pLghGbU7M9u3dxP0RGxl2PXt0pGD58SEREOM3TqXrgwJMplxAYX8F8pqkZv7yiq7CLW0cKPDx6cHu62tave7K7BQvmeXr2oqtzzuyZa9eu5jZNQKM8h22nUQQ2eMigLTvMwzoL7EZC2tXIJAoGDhpISxIA+YOmL/FpOdxe6mGz726Rp6H5SmSiWDVqtPkLDHm8Pnr6Ag3oFLi5dYy+ldm7twdtcvFqNG9L/tu1/8iESZNFlQKuUkvyKJmAd0FVeiSrN2zZsfeg2BEX7WMjgU2cMuVc0FUqos2dnFK6dNMtRxpyIz7dfOADaLlo6YplK9eIfiSBDRkyhJa0La9169whKumu2KNH716kPTquRctWplu8yIfADWb9NpdEzj8WM3O2j7pbHcU5BEZ/ma1bNotvA+enc7++nvTylF6/DujvRS9hT508QReeYhlqpK/4OXvmNN+V4QY03KsbBAddnDJ5IgV0mkpKHtIoMcPiG9rL3bvm7xbhkY13SmPO7l3m18GsLl728TRrZvv2bceOHqnu9Qm0YVxcHAdFRYUU8F0r2hGNRTQqcs8kM9pRZmYG750HTHrlzQNm/359qEqK5cZZWVk8VA4dMjAmJpqOnarnzvnxXiy76FK9f/04ucC4zJo1Q53n38hZvXrl5UvBoqVSfenQWprOU+AzZ9aO7b5UeC0zdOig4mLzVEmxnD8yE02exFql5i3E6Oioa9euKhaBDR/2+EUN9yYEJjr38ztD+6IrhiQnrWoCGuU5bDuNIjBe0vDKAhs6dMiaDVupLFu1TrRZsnyVur26sMDoCSwkIQqdcbU51KvIQzzROXY2YMiwobxHbiNVqaW6BxLSNO8Z/OsqotDMidvT8vrN2yJPAiPxcG+cIfnRoMZ2YSeJwptTGT5iBM2xJIGJtTSFEpnIxDSOj5y+IJJiSWXfkZPpFoGdvnCJMxCYICDAX0ws+MkrnsKLFi1ggf2xdw9VN25YR1MubkCFpkpCYNxAsczJOOBmPBbNnetDAxeNEvHxj33DDUYMH8oBjzmjR5l/90stMNrFtatX6OU4N5MgS3FAl7160KMdcZ6rpGfakRAYD5iK5f6naEPMnzeXliNHDF2/fi11RRNQGjbp2MX8j1oePXqYYxtxcoHJKQssMLpQfH3NvxupVLfkMy0EdvDg/ifbVEPXQXi4+Wvm83JzaXZMZuJzKRACi7xxQzF/Utx8vNSsU8d23ID3pRXY6lUrTp8+RVcMvY6TVjUBjfUctpHGEhgHLLDJlrtkovCco2OHX6T2orDAuNC47zNvgdSA3/Xp2tUtMT2fgjMBIcFhMUJLQdeip0z/Vd1eqkoC40JzHS8vL3UzqQEX6RYilZVrN5KE+K4m3w+kEhZjdp60uVZg6urZwNBRY8aIvxV1q24mGi9csizdIjA6TM5AYExCQgIH/LRVLxXL850FxpYSAhMIgYl3x9UNunV1U7unLoFxlcYcrcCYnJyc/v28RFWLNCuqX2CiZ0lgAwf0oyW1SUx8/DdRLJ9Skd74JxPTq3Z1RgeuKzDF0iDA/wItb982fw+mJDDKn/M7u3Hj+uDqKZFSfePxxInjtCwuLq5HYIMG9qeXPDzxomb0eiQiInzsmFHTppl/QuzAgX29erpTcONGBHW1YvlSfrR0xUwYP4b2SCMstVf3/ExplOew7TSiwGg+xAJLyy0bNnz4kVMX+D4bLWnVvIWL51hM4OHRc8KkyQEh5rOwcdvOdNUtxKNn/Gl2cvFqlOicXp9ykuK4lPvUZscfh3iPQktU6JXp+i2+AwYOXLrCfAePqxu37uCqJDD3bl3mLlg0cPCgbbue/ulHEljPXj3GjhtPhR42PQb+KIf5Gs56QG727NP74Ak/7jkw5AYdLO2Xq5LAtu7cu//IqaWr1lIb+hNxG5rMhUWbvw541JjRR09f2LJ9D884zwVf854xi/5o3EwtMPr7/Pb7/KikDHXnDSqSwB49etSUV2NjCYz+Mr7bts6bN/da9dSKlklJie0tc6z169bYIrCCggLq5Pjxo7QsLy+vR2A85mgFRmaiB0AzoUOHDh45clhsKEF6o/kT7YhGKqWBAqP51qVLwfv27eUbmFVVVbTVxYuBdIHRJmqBUZ5iyou7WbpxZoFZg/o1gpaSkhIxuVaTkpIspzSQ6kTn7DlSo/qfdtXQjjgQl2YT0yjPYduxXWB1lZCaP45VTxEzMLKa9kvlpWREfKq2h3TLPE+qxt8xv+VWa6G1/H5So5SQiBpHWs9+b2UU8m1PbWE/xafligw9QmqvbWl7EQKjoTk46Eyg5Zsy5CvjmdFYAlPMPxMRfutWkpy1sHjRAjFF001GhvxV+lrqGdASEuLFD3TQ6+OaK2tgzY5qJe3OHSlzK6n2P8hTf+XDSlxdYE2DdqJWFxDYMxKYlYVnGChigtUEhQUWdPEUq0tHSUlJlK8kq2lEgWm5ezedZ2Dnz5s/vOAgkEq1v2tvUCAwYObZPYcbhN0FhtL0RczAMjJShZPkK6NuIiOvpKTUOe14Ks9UYOBZA4EBMw7yHIbAXLBI74Hdv5/RoKsRAnNlmlpgSYnmf2oDjoaDPIe/nh0PgblaoTM++Q+db7ooNgus+EGhg1z8QAdxsU/5/fq60CmwGxEhcgo4AA7yHO6zPgUCc7VCZ3xb0FN+7b4ebBSY4jAXP9DBtauBcso6dAoM14oDUlZW6iDn5WL8AwjM1Qqd8Yra/7/WKiAwV0b3udMpsOthQWHXnvxbFXAE6CKo61/0m54PJsV8OSteO8yhOGUhe7VbXPsnra3EdoFlZ2fqHgeBHQkNOR8dZf6qIx3oFJhiGS4zMlLlLLAT+fk5ui+CZ0FhSSUNau2Xmv+dFsW5y+cz4uhcy1dAA7FdYIr5ywbPVFQ8/h8pYAhSUhJtedmhX2CKxWEFBblyFjQ5/JvIctbe/GPqTRrXcC/RuQuf4jYL9P8LF9MoAlMsg1Ja2m05CxySvNz7Ng5cNglMMX/3RHHI5XOBmv9JRGmykpgQLZ8Vh6GiUmm7KInHOBSnLEO2NM5tmMYSGEO9aZ8pKA5VroReKC0tkc9cA7FVYABYSUhSMYrTlNBbxfIJto3GFRhwESAwAID9gcCADiAwAID9gcCADiAwAID9gcCADiAwAID9gcCADiAwAID9gcCADiAwAID9gcCADiAwAID9gcCADiAwAID9earAJk+aIKdqIy3tyW+SAacHAgMA2J+nCqx9u5/lVG0kJMTLKeC8QGAAAPtTl8AePHjQ26MHzauEwDZv3jhzhjfHNC0rLy8fN3Z05I0bnBECGzig37x5cylYv25NevrjaRlP47ynT+3fr8+dO43zJVjAjkBgAAD7U6vA8vLy+vfz4pgFJjTWscMvXL17N52CAwf2+fpuVaoFJpqpt5o6ZVJurvknNzMzM2gZERHObYBxgcAAAPanVoEdO3pk797dHAsViZKakiJEVVZWNnhQf6VaYF3cOnJ+wviximXiVVRUJBp369qZYpqHcRUYFwgMAGB/ahXYzZiY8ePGcCzNwESyuNj8tcL+/hcWzP9d0czAOrRvS8uKiorRo0bQLO3JlooycsRQdRUYEQgMAGB/ahUYcc7vLNlo27Ytwknjxo7u2OGXuLg4xSKq69fDqLps6WJeywIrKSmhVb16uvM9Q8Lb+8l8i/K0dtHC+SIDDAoEBgCwP3UJrH6kCVk9WN8SGAgIDABgf56pwG7ciFi3do2cBcYHAgMA2B99AgMuDgQGALA/EBjQAQQGALA/EBjQAQQGALA/jSuwhPjIwIATKI5coqOulpWVymeugUBgAAD701gCi4uNoMExNOTCw4cP5HXAYSgszL8REUJnqvhBobyuIUBgAAD70ygCKy9/RGOinAUODJ2v+/fM3+ylDwgMAGB/bBdYbs492MuIXL587mbMdTlrHRAYAMD+2C4wstcD2+5HAXuh+5UHBAYAsD+NIjA5BQyC7nMHgQEA7I+NAisufqB7EAR2JyYmTE5ZBwQGALA/NgqsqCgfAjMu8XGRcso6IDAAgP2BwFwZCAwAYGAgMFcGAgMAGBgIzJWBwAAABgYCY3x8fC5duiRnnR0IDABgYFxQYCdOnDBZaN68eVZWFiepumTJEgr8/f3T0tJEUmzFm4iqmrryjg8EBgAwMK4msKtXr5JvSkvN32a7Z88eiidNmqRYvJWbm0tLyowdOzY5OVmpQ2DUpqioiIPr183fZMH5wMBAzhsICAwAYGBcTWAkGz8/PzlryZ87d44tRfj4+HBS3YCrtIyIiODg+++/5+C1117jBjS9E5s4PhAYAMDAuKDAROxTDedJYBysWLFCNJbgpFZge/fupeCLL77gNkYBAgMAGBhXE9iLL7546NAhjv39/b/66iuhpVoFVr3dU2Zg3Ob8+fMQGAAANBGuJrCYmBhyTHR0NFdrFdi0adN4bV0C2759OwfDhg3jYPny5RS0atUKAgMAgCbC1QRGPPfcc2wjZunSpYpKYG+++SbFJDZOiq24MQXt2rUT24pVLVq04MyZM2fEJo4PBAYAMDAuKDAggMAAAAYGAnNlIDAAgIGBwFwZCAwAYGCystJTkhN0l4T4SAjMuEBgAADXBTMwQwOBAQBcFwjM0EBgAADXBQIzNBAYAMB1aajA7t+/f+jgATmrISEhXk5ZTVlZWft2P8vZhhAaEiKn6uZmTEx2djbHBw7sE99k/1QqKyuXLF4oZ2vy4MGDA/v3FRc/kFfUxJquagUCAwC4Lg0SGHllxq/Tg4MuUpCXmyuvVnE97JqcshoazSMiwimY9/tvybdvc7Jnj27qNvVz6qRVR3TvXhYdyPr1aydOGMfKJItYr96KioqhQwfJWRXXr4eNHj3i8qXggQP68RHVxVO7qgsIDADgulgvsDOnT8kpRfHs3bNnD3e3zh3IOoq5tyIyQaeO7cQsrbdHjzGjR1KyvLxcbLVgwTxaXjh/bvfunRSc8ztLyz6eHitWLOvapZNiMeWO7b60ZK9wMHnSBIqnTJk4dswoqmZmZlB12tTJXdw6UjUlxfz7KQwJrF9fzxHDh/LmtLswi1BjY2+SFEUz7TxPCIxWjRo5nBvs3/fH2TOnKVi8aMHNmzG8dsjggbQXtg49JHrYHh49+CExGRl3tdKlySU92u7uXUlpnKGuurt3kboSR/dUIDAAgOtivcC8vafKKUVZtsz8G5JEt65uikoJv3qbv40wNDSEGxQUFPT16v14m+pm7t3cOOjfz0uxCOzIkcPqBtoZWGFh4aCB/dVteJmakjJp4njOKxaB0ZyG4/Bw8y9+kWJpyXYUTBg/Vl1VVALjHwY7f978uy2SwIYNHXz3bjpV9/2xl60jPSRm797d27ZtEVWG1M7BnNkzaSl1pT26pwKBAQBcF+sFRtMjOaUocXGxHKh1Qly5EkrL3+f6tLdMnrhUb/S4WccOv6i3IoFJDbQCO3bsqNQhO+nhw4fjxo4Sm6tvIfLDpnmPWApo+qiuKiqB0XRK7EISmDgQmk6xwGo9Rn//C4sWzhdVRjTgW6xSV9qjeyoQGADAdbFeYER39y5VVVUUkC185sziDK+aMH4MLcU0iydk2dnZXn3MWqIZkrhppljuGc6Y4Z12505iYgIFfn7m78/VCmz1qhU0pqsztPfOndorqg961CWwoKCLFNxKShLv1fX26CEaMLNmzSAncUy9JSUlCoHxBM7TsxctKT91ivlHn7u7d62srFy4YN7q1SsV88SxDwuMHxJ3wgFDDR49ekRBeXm5h2XvYoLFKpW60h7dU4HAAACuS4ME9uDBg4ED+tLYevDgfs5QQFX1zIaqNBzzW2LEsaNHKDNl8kTRgBEDtAi0AlPMIuwcHx9HwZrVq9hV4eHXaa34yENdAjt69DA1GzzosTCIHt27ilhw40aEW+cO1JKnekJgPDssKSnhZmvXrKLqiRPHueo9fSpVCwoK+GHQQ+I3rnitmtGjRlCeehMZ2l2H9m3FG4rUFb0IkLqy/gMdEBgAwHVpkMAMTXq6tZ+PNxAQGADAdXEdgTklEBgAwHWBwAwNBAYAcF0gMEMDgQEAXJeSkmIIzLjERIfJKeuAwAAAzgAEZlyCLpr/QU0HEBgAwBmAwIyL7nMHgQEAnIHS0hLd4yCwIxcDT95JTZKz1gGBAQCchKTEmMzMO3IWODBXQi+EhJyXs1YDgQEAnAeahF2+5FdWViqvAI5HePilq1cC5GxDgMAAAM5GQUFeaMh5khmKY5ZrVwPv3bsrn7aGA4EBAAAwJBAYAAAAQwKBAQAAMCQQGAAAAEMCgQEAADAkEBgAAABDAoEBAAAwJBAYAAAAQwKBAQAAMCQQGAAAAEMCgQEAADAkEBgAAABDAoEBAAAwJBAYAAAAQwKBAQAAMCQQGAAAAEMCgQEAADAkEBgAAABDAoEBAAAwJBAYAAAAQwKBAQAAMCQQGAAAAEMCgQEAADAkEBgAAABDAoEBAAAwJBAYAAAAQ/L/Aep+a7tiqylOAAAAAElFTkSuQmCC>