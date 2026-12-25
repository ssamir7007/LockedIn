# LockedIn

A personalized success roadmap and interview prep platform for computer science students.

[Open LockedIn](https://lockedin-sigma-rust.vercel.app) · [Sign in](https://lockedin-sigma-rust.vercel.app/login)

## What’s included

Implemented: Next.js App Router + TypeScript + Tailwind, responsive dark landing/auth screens, Supabase email/password signup and login, email confirmation, Google OAuth with PKCE, server-side session refresh, sign-out, and a protected workspace. PostgreSQL migrations define eight tables, including graduate applications, with RLS, indexes, constraints, automatic profile creation, and thirteen curated resources.

The app includes a three-part onboarding quiz, saved quiz answers, an AI interest conversation for undecided students, and validated roadmap generation. The initial plan covers up to six calendar months, shortened by graduation, grouped into Spring/Summer/Fall terms. Each month has weekly milestones and tasks.

Step 3 adds a live dashboard with daily focus tasks, weekly progress, a task-completion streak, upcoming milestones, and working checklists on both dashboard and roadmap. Students can adjust weekly hours and regenerate based on their progress. Previous plans and completed work stay in read-only plan history.

Step 4 adds `/resources`: title/field search, combined field/type/difficulty/cost filters, a shortcut for the student's saved field, and free-resource browsing. Shared workspace navigation connects dashboard, roadmap, and library. The page requires sign-in but does not require a completed roadmap or an AI key.

Step 5 adds `/leetcode`: manual practice sessions with title, URL, difficulty, topic, status, date, and notes; editable history; confirmed deletion; topic progress; a solving streak; and weakest-topic suggestions. It uses the original `leetcode_logs` table and needs no additional migration or AI key.

Step 6 adds `/interviews`: streaming DSA, system-design, and behavioral mock interviews, up to five questions per session, follow-ups based on answers, early completion, scored feedback, and a STAR breakdown for behavioral practice. Saved sessions can be resumed or reviewed through paginated history. The existing Groq provider and 30-request daily quota are shared with roadmap features.

Step 7 adds `/explore`: personalized career questions about day-to-day work, skills, entry routes, comparisons, and salary context. Follow-ups use bounded recent conversation context. Recommended links come from the resource catalog. Dated U.S. salary cards use a reviewed BLS snapshot; other markets receive qualitative guidance when local figures are unavailable. Exploring does not change the saved profile or roadmap.

Step 8 adds page/root error recovery, reduced-motion support, mobile text wrapping, app icon/theme metadata, synchronous duplicate-submit protection, bounded interview reloads, and cancellation checks before AI quota reservation. CSS defaults use Tailwind's base/component layers so responsive utilities work correctly; native checkboxes no longer inherit text-input padding. `npm run doctor` checks local prerequisites without displaying secrets or changing services; `npm run check` runs the full automated suite and production build. Live authentication and AI verification require the hosted project and keys described below.

AI uses the Vercel AI SDK with Groq directly. The default model is `openai/gpt-oss-120b`, currently listed on [Groq's free plan](https://console.groq.com/docs/rate-limits). Use a free-plan account to avoid paid usage; provider quotas and availability can change. No gateway or paid fallback is configured. API keys stay in `.env.local`, and the generation module imports `server-only`. All AI calls originate in authenticated Next.js route handlers.

## Run Next.js with hosted Supabase

The app runs at [localhost:3000](http://localhost:3000) and connects to Supabase for Postgres and authentication. You need Node.js 22 or later and npm. Docker and a local database are unnecessary.

### Connect the project

1. Use a dedicated hosted Supabase project for LockedIn. For a new, empty project, apply the SQL files from [supabase/migrations](supabase/migrations) in filename order using the connected Supabase integration. If applying manually, open the project's SQL Editor and run each file once in order. The migrations populate all 13 resources. Skip this step if the migrations have already been applied. Applying SQL manually does not maintain CLI migration history.
2. In [Supabase Auth URL Configuration](https://supabase.com/dashboard/project/_/auth/url-configuration), set the Site URL to `http://localhost:3000` for development and allow `http://localhost:3000/auth/callback` as a redirect URL. Keep email/password sign-in, new user registration, and email confirmation enabled. The default signup template uses the callback for the PKCE code exchange. Open the email link in the browser where signup started. See [Supabase redirect URLs](https://supabase.com/docs/guides/auth/redirect-urls).
3. Use your Supabase team email for initial testing. The [built-in email service](https://supabase.com/docs/guides/auth/auth-smtp) only delivers to project team addresses. Before opening email registration to students, configure custom SMTP in Supabase Auth.
4. In the project folder, install dependencies and create an environment file only if one does not already exist.

```powershell
npm ci
if (-not (Test-Path .env.local)) { Copy-Item .env.example .env.local }
```

Copy the HTTPS URL and publishable key from the project's **Connect** dialog. Keep existing values if already configured. Set your [Groq API key](https://console.groq.com/keys) in `.env.local` for AI features.

```dotenv
NEXT_PUBLIC_SUPABASE_URL=https://<project-ref>.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=<publishable key>
APP_URL=http://localhost:3000
AI_API_KEY=<Groq key>
AI_MODEL=openai/gpt-oss-120b
```

The app needs no Supabase database password, secret key, or service-role key. Only the Supabase project URL and publishable key belong in `NEXT_PUBLIC_` variables. Never commit `.env.local`. Restart Next.js after editing environment variables and rebuild before serving a production build.

```powershell
npm run doctor
npm run doctor -- --live
npm run dev
```

The first check validates environment values offline. The second also reads the project's public Auth settings and reports email signup and Google availability. Both exit with code 1 for missing items. They do not send email, change settings, or call Groq. Email authentication and non-AI tools can run while Google or Groq is unconfigured.

Open [LockedIn](http://localhost:3000). Keep the browser origin consistent with `APP_URL` so cookies, redirects, and API origin checks agree. When deploying Next.js, set `APP_URL` and the Supabase Site URL to the HTTPS app origin and allow its exact `/auth/callback` URL. Hosting Supabase alone does not deploy Next.js.

The CLI configuration in `supabase/config.jsonc` and the local start/stop/reset scripts are for optional isolated development. They do not configure hosted Auth. Review the project's migration history before applying future migrations and apply only new changes.

## Test onboarding and roadmap generation

1. Sign in and select **Build my roadmap** on the dashboard.
2. Complete school year, graduation date, target field, weekly hours, languages, DSA level, projects, internships, and one or more goals.
3. For a specific field, review your answers and select **Generate my roadmap**. For **Still exploring**, answer two AI questions, review the 2–3 suggested fields, and choose one. You can also choose a field yourself if the AI is unavailable.
4. Check the saved roadmap at `/roadmap`. Expand months, inspect weekly tasks and time estimates, and follow a resource link. All links and resource names are read from the database catalog, never AI output.
5. Refresh the page and verify the plan persists. In Studio, verify `profiles.onboarding_completed`, `roadmaps.plan`, `roadmaps.quiz_snapshot`, and the associated `roadmap_tasks` rows.
6. Try invalid dates or an empty goal selection. Test a missing/incorrect AI key and provider unavailability: errors should be recoverable and must not create a partial roadmap. Completed quiz answers remain saved if generation fails; partially filled quiz steps and the short interest conversation are kept only in page memory.
7. Open onboarding and roadmap in a signed-out browser; both should redirect to login. Create a second user and verify they cannot see the first user's plan.

Generation uses JSON mode plus strict Zod validation. Structural errors, missing schedule entries, unknown resource IDs, embedded URLs, and over-budget weeks trigger exactly one repair attempt. Provider/network errors are surfaced without SDK retries. Each attempted provider call consumes one of **30 requests per user per UTC day**, shared by discovery, generation, adjustment, interview questions/feedback, and career exploration; validation repairs consume another. Atomic PostgreSQL counters prevent concurrent calls from bypassing the quota. Missing configuration and malformed requests do not consume quota. Free-provider limits may be reached before the app's daily limit.

The plan, profile completion flag, and normalized tasks save in one PostgreSQL transaction. Concurrent/repeated initial saves return the existing active roadmap.

## Test dashboard, checklists, and adjustments

1. After generating a plan, open `/dashboard`. The focus card prioritizes overdue tasks, then tasks due today. If none are due, it suggests the next incomplete tasks. It shows up to three tasks.
2. Complete a task. The checkbox, weekly total (if due this week), active-plan percentage, and streak should update after the save succeeds. Duplicate controls for the same task stay in sync.
3. Refresh and open `/roadmap`; completion should persist in both places. Reopen the task to undo completion. The completion timestamp clears, and the streak is recalculated from remaining completed tasks.
4. Simulate a failed network request in browser developer tools. A save failure should show a recoverable error and leave the displayed task unchanged. A timeout is ambiguous: refresh before retrying because the server may have committed the change.
5. Select **Adjust my roadmap**, change weekly hours and optionally add preferences, then select **Generate adjusted plan**. The AI receives current completed/unfinished tasks. On success, a new active version opens, the old one becomes archived, and its completions remain in history. Active-plan progress starts from the new plan's tasks; streaks include completed work from archived plans.
6. Expand **Plan history** on `/roadmap` and open an older version. It should be read-only. A different user's plan ID should return a not-found page.
7. In a second tab, change task progress while an adjustment is generating. The adjustment should fail with a refresh/retry message rather than overwrite newer progress. The same check prevents two concurrent adjustments from replacing each other.
8. Test an invalid AI key or exhausted quota during adjustment. The existing plan must remain active, including its completion state.

Roadmap scheduling uses the same local Monday–Sunday calendar as the dashboard. A week spanning two months appears once under the month of its Sunday deadline. The last week ends at graduation or the six-month cutoff, whichever comes first. Partial weeks receive a proportional time budget rounded down to 15-minute blocks, with a minimum of one block. New plans include at most 48 tasks. Existing plans retain their saved dates until adjusted.

Graduate school plans must include a first-week deadline check. Students need to verify program and funding dates with each school. When graduation falls within the plan and at least four weeks remain, full-time job seekers get an application task in the first four weeks. Beginner coding practice starts with easy exercises. For ML beginners without listed languages or projects, the planner prioritizes a small baseline model and evaluation. These content checks use text patterns and cannot confirm actual admissions dates, job availability or skill mastery.

Adjustments use completed task titles, up to eight upcoming unfinished tasks and LeetCode topic summaries. Problem notes and links stay out of the model request.

### Grad school deadlines

Open **Grad schools** at `/applications` to add a school, optional program and the application deadline from the program portal. Each program can have its own entry. Use **Edit**, **Mark submitted**, **Reopen** or the removal button to update the list. The dashboard shows the next three dates. Saving the list does not consume AI quota or replace your active plan.

Choose **Adjust my roadmap** and **Generate adjusted plan** to apply the latest deadlines. The first roadmap also uses any applications you saved before onboarding. The planner sends upcoming, unsubmitted school names, programs and dates to Groq. Check official time zones and cutoffs yourself. LockedIn does not submit applications.

The server reserves a final review two days before each in-window deadline, or today for imminent deadlines. It aims to schedule preparation four weeks in advance when time permits. It subtracts this work from the weekly AI budget and validates the combined plan before saving. Dates beyond the planning horizon remain in the tracker, with preparation included when it falls in the current plan. Earlier roadmaps keep their existing checklists and school names.

For an existing database, apply the `grad_applications` migration before starting the updated app. Run `npm test` to check isolation, deadline calculations and simulated model responses. To check the workflow manually, add a program with a Friday deadline five weeks out, refresh the page, then generate an adjusted plan. Check for a Wednesday final review and confirm that the previous plan is in history.

### Progress definitions
- Weekly totals are tasks **due Monday through Sunday**, based on the profile timezone's current date; they are not a count of everything completed this week.
- A streak counts consecutive local calendar days with at least one currently completed task. Multiple completions on a day count once. Yesterday's streak remains active until today ends; a missed full day resets it. Undoing a day's last completed task can reduce the streak.
- Upcoming milestones are incomplete weekly groups with due dates today or later. Overdue work remains in the daily focus card and full roadmap.
- Completion timestamps are set by PostgreSQL, never supplied by the browser. Repeated completion requests preserve their original timestamp.

Task updates use `PATCH /api/tasks/[id]` and a user-scoped, invoker RPC. Adjustments use `POST /api/ai/adjust`, the shared rate limiter and validator, then an atomic archive-and-create transaction. Revision checks prevent stale adjustments from replacing newer progress. Archived task updates are rejected by the completion endpoint.

## Test the resource library

The catalog migrations populate thirteen curated entries. Open `/resources` after applying them.

1. Sign in and open `/resources`, or choose **Resources** in workspace navigation. The library should show thirteen entries sorted by title.
2. Search for `cs50` or `cybersecurity`; search is case-insensitive and matches titles and field labels. Combine field, type, difficulty, and cost filters. **Clear filters** restores all entries.
3. Select **For my path** after choosing a specific onboarding field. It clears other filters and shows that field only. **CS foundations** is a separate category available to everyone; it is not automatically mixed into field results. Students still exploring see no path shortcut.
4. Select **Browse free resources**. Paid/freemium entries should disappear. Choose an incompatible filter combination to check the no-results state, then **Show all resources** to recover.
5. Open a resource and check it uses the catalog URL in a new tab. Try the page at mobile width and navigate filters using the keyboard.
6. Sign out and revisit `/resources`; it should redirect to login. An empty catalog has a separate empty-library message.

Filters stay in page memory and reset on a full reload. The current small catalog is loaded once on the server; filtering makes no AI or network requests. New resources are maintained through reviewed SQL migrations/seed changes, not client writes. Existing RLS keeps the catalog read-only to signed-in users and inaccessible to anonymous clients.

The original five resources are joined by [Hugging Face's LLM Course](https://huggingface.co/learn/llm-course/chapter1/1), [PortSwigger Web Security Academy](https://portswigger.net/web-security), [Kaggle Learn Python](https://www.kaggle.com/learn/python/), and [Ethereum's developer documentation](https://ethereum.org/developers/docs/). Linked learning content was checked on December 7, 2026. Cost labels describe the learning material; optional certificates, tools, or upgrades may cost extra.

## Test the LeetCode tracker

With hosted Supabase configured, start `npm run dev`, sign in, and open `/leetcode` or choose **LeetCode** in workspace navigation. On an existing installation, this step requires no new SQL migration or environment variables.

1. Select **Log a problem**. Enter `Two Sum`, `https://leetcode.com/problems/two-sum/description/`, Easy, Arrays, Solved, today's date, and notes. Save. The history, solved total, topic progress, and streak should update only after a successful save.
2. Refresh to verify persistence. Open the problem link; it should use the normalized `https://leetcode.com/problems/two-sum/` address in a new tab. Common description/solutions/submissions/editorial tabs, query strings, and fragments are removed. Non-LeetCode domains, credentials, non-HTTPS links, and invalid paths are rejected. The app does not fetch or verify the existence of a problem.
3. Log a second session for the same problem with **Needs review**. Both sessions and their notes remain in history, but the unique-problem solved count now uses the newer status. The earlier solved day still contributes to the streak. Use **Edit** to correct an existing session instead of adding a revisit.
4. Log problems in other topics. Progress uses each unique problem's latest entry, assigned to that entry's primary topic. Topic suggestions rank unfinished topics by lowest solved percentage, then most unfinished problems. Unpracticed topics are not labeled weak. Select a suggestion to filter history to that topic.
5. Check title search, topic/status filters, expanded notes, and **Show more sessions** after more than 20 matching sessions. Filters affect history only; summary statistics always cover the full log.
6. Select **Delete**, then **Keep session** to cancel. Confirm deletion on a test entry and verify counts recalculate. This permanently deletes that entry and its notes.
7. Simulate a failed save with browser developer tools. The draft and existing totals should remain unchanged. Retrying the same draft reuses its ID, preventing duplicates if the first request succeeded but its response was lost. Inputs are disabled while saving. A full page reload discards an unsaved draft, so inspect history before adding it again.
8. Open the same entry for editing in two tabs. Save in one, then try saving/deleting the stale entry in the other. It should report a conflict and require a refresh. Edits/deletes match both the owner and the original `updated_at` timestamp.
9. Try tomorrow's date or a foreign website URL; neither should save. Sign out and revisit `/leetcode`; it should redirect to login. Use a second account to verify private history.

Counting rules:
- Each row is a practice session. Repeated URLs are allowed; retries of one draft reuse the same primary key.
- A problem's latest status is determined by practice date, then creation time, then ID as a deterministic tie-breaker. Editing an older session does not promote it above a newer practice date. Canonical URLs prevent `www`, query strings, and tab variants from inflating unique counts.
- Solving streaks count consecutive entered practice dates with at least one **Solved** session. Multiple solves in a day count once; yesterday remains active until today ends. The current date comes from the saved profile timezone. Backdated sessions can extend a streak; future dates are rejected by the app. This streak is separate from the dashboard's roadmap-task streak.
- Weekly sessions count all statuses from Monday through today in the current week. Topic names normalize whitespace and casing. Percentages describe logged practice, not a validated skill assessment.
- Deleting/editing a session can change the latest status, topic assignment, and streak. **Needs review** and **Attempted** are both unfinished for topic progress.

The server reads history in batches of 500 to avoid Supabase's row cap truncating statistics. The current personal-use UI holds the complete history in page memory and displays 20 matching sessions at a time. Mutations use authenticated, same-origin route handlers (`POST /api/leetcode`, `PATCH/DELETE /api/leetcode/[id]`) with strict Zod validation, bounded request bodies, owner filters, and existing RLS. No LeetCode API, scraping, or AI call is involved.

## Test mock interviews and STAR practice

The interview turn migration must be applied to the hosted database.

Use your existing `.env.local` Supabase settings and `AI_API_KEY` (Groq). No new provider or key is needed. Open `/interviews` after signing in.

1. Choose **Practice DSA**, then **Start interview**. The first question should appear incrementally. It becomes a saved transcript message only when generation, validation, and the database transaction succeed.
2. Enter an answer and choose **Send answer**. The interviewer should react to it and ask one follow-up. Try system-design mode too. Code is treated as plain text and is never executed.
3. For behavioral practice, use **Situation, Task, Action, Result** to describe a real experience. Answer follow-ups about your contribution and outcome. Finish with **Finish early & get feedback** or complete the fifth question with **Finish & get feedback**. A typed draft is included when finishing; with an empty draft, feedback evaluates only earlier submitted answers. At least one answer is required.
4. Inspect the overall score, three rubric scores, strengths, improvements, and next steps. Behavioral sessions additionally require separate STAR scores and comments. The overall score is the rounded sum of substance, structure, and communication scores divided by 15 and scaled to 100; the STAR breakdown is explanatory and not counted twice.
5. Return to **All practice sessions**, refresh, and review the completed transcript and feedback. Completed sessions have no answer controls. Resume an in-progress session. History displays 20 sessions per page with Previous/Next navigation.
6. Stop a response midway. The partial interviewer text should disappear, your draft should remain, and the last complete saved turn should be preserved. Use **Reload saved session** before retrying: a disconnected client may have missed a successful save. If a saved turn advanced, reload clears the old draft to prevent sending it as the next answer. Drafts do not survive leaving or fully reloading the page.
7. Retry an interrupted request without changing its draft/action. The same request ID is reused; if that turn already committed, its stored result is returned without another AI call. If a worker died without cleanup, its lease expires after two minutes. A stale worker cannot clear a replacement lease or commit over it.
8. Open the same session in two tabs and submit simultaneously. One request should proceed; the other receives a busy/stale-session error. Reload before continuing. The database saves the answer and full reply together, or the final answer and feedback together.
9. Test a missing/incorrect AI key, provider failure, and exhausted daily quota. These should display recoverable errors without saving half a turn. Each question generation consumes one shared daily request; feedback consumes one, or two if strict JSON validation needs a repair. Starting an empty session and reviewing saved history consume none. An interrupted provider attempt still counts.
10. Sign out and visit an interview URL; it should redirect to login. A second account must not see the session or messages. Check narrow mobile layouts and keyboard operation as well.

Implementation details: `POST /api/interviews` creates an empty owner-bound session. `GET /api/interviews/[id]` reloads saved state. `POST /api/interviews/[id]/turn` accepts only an answer, action, expected sequence, and request ID; the server loads the authoritative transcript rather than trusting client-supplied roles/history. Questions use AI SDK streaming with retries disabled, a 90-second generation timeout, and a 6,000-character output bound. Exactly one final question mark and no embedded URLs are required before saving. Feedback uses strict Zod JSON validation with one repair attempt. AI-generated text is rendered as escaped plain text.

The migration adds request/lease columns to `interview_sessions` and three `SECURITY INVOKER` functions for claim, release, and atomic commit. All use the signed-in owner and existing RLS; no service-role key is used. Leases expire after 120 seconds. Completed output is saved only after validation, with expected sequence checks and replay detection. Streaming uses newline-delimited events for text, confirmed saved state, and sanitized errors; HTTP status codes apply before streaming begins, while later failures arrive as error events.

AI scores are practice guidance, not hiring predictions or independently verified correctness. Prompt instructions encourage one focused question and evidence-based feedback, but content quality still depends on the model. This implementation does not record audio, execute code, or call external tools.

## Test field exploration

Run `npm run dev` with the hosted Supabase project and Groq key configured.

The step 7 migration adds four BLS career-reference entries to the catalog. It does not reset user data or add tables. No new API key or external search service is needed.

1. Sign in and open `/explore` or choose **Explore** in workspace navigation. The field initially matches your profile; students without a chosen field start with **Compare paths / still exploring**.
2. Choose **Day in the life**, **Skills to build**, **How to break in**, or **Salary context**. These buttons fill the draft without making an AI request. Edit the question and choose **Ask career guide**.
3. Inspect the answer, practical next steps, and any resource cards. The model returns only catalog IDs; the server resolves the titles, costs, and URLs. Links open in new tabs. No AI-generated URL is used for a link.
4. Select a follow-up question to fill the draft, then submit it. Only the latest two exchanges are sent as bounded plain-text context. After six answers, choose **New conversation** to continue. Previous answers are kept in page memory only, not the database; leaving or reloading discards them.
5. Select **Compare paths** and ask about SWE versus security or ML. Changing the field, market, or location clears the current conversation so earlier context and salary assumptions do not carry across. These choices do not modify your saved learning profile or roadmap.
6. Ask a U.S. salary question. Where an applicable benchmark exists, the response displays the occupation, national annual wage span, median, source link, and data period. Figures cover all experience levels and are not entry-level, city-specific, internship, or total-compensation estimates. Adding a city does not make the wage data local. ML and Web3 references are explicitly broad occupation proxies.
7. Switch to **Another country / region** and enter a location. Ask about salaries there. U.S. salary-reference IDs are rejected for this mode; the guide should explain that verified local figures are unavailable and suggest checking comparable local postings instead of inventing a range.
8. Test a failed request, missing/incorrect AI key, exhausted daily quota, or cancellation. Your draft and earlier successful answers should remain. Controls disable while waiting to prevent double submission. An attempted AI request still consumes quota if cancelled or if the response is lost; retries are new provider attempts.
9. Sign out and visit `/explore`; it should redirect to login. Check narrow layouts and keyboard use. The page works without a completed roadmap, but answering requires hosted Supabase and a configured Groq key.

`POST /api/ai/explore` verifies the session and origin, bounds JSON bodies, validates the question/context with Zod, and loads the owner's learning profile server-side. It sends a limited profile (year, chosen field, hours, languages, DSA level, goals), not their name or email. Profile/context is untrusted prompt data. The shared generator validates structured output, catalog membership, distinct IDs, market/field salary-reference eligibility, and common monetary-format violations in prose; it retries invalid output once. Each provider attempt consumes the shared 30-per-user-per-UTC-day quota. No web browsing or scraping happens at runtime.

Salary reference snapshot: **May 2025**, checked **December 8, 2026**, from the U.S. Bureau of Labor Statistics Occupational Outlook Handbook:

- [Software developers](https://www.bls.gov/ooh/computer-and-information-technology/software-developers.htm)
- [Data scientists](https://www.bls.gov/ooh/math/data-scientists.htm)
- [Information security analysts](https://www.bls.gov/ooh/computer-and-information-technology/information-security-analysts.htm)
- [Computer and information research scientists](https://www.bls.gov/ooh/computer-and-information-technology/computer-and-information-research-scientists.htm)

The lower/upper card values reflect the reported bottom/top tenth thresholds, not minimum and maximum pay. Figures live in `src/lib/exploration.ts`, keyed by resource ID; the model does not supply or modify them. Update the reviewed numbers, data-period labels, source links, and tests together when refreshing this snapshot. AI career prose can still be mistaken; the interface distinguishes it from the dated reference cards and does not claim access to live vacancies.

## Test email authentication

1. Open `/dashboard` in a signed-out browser; it should redirect to `/login`.
2. Create an account at `/signup` with a name, email, and password of at least 8 characters.
3. Check your email inbox and follow the confirmation link in the same browser. Use a team member address until SMTP is configured.
4. Confirm that `/dashboard` greets you by name. In Studio, verify the `profiles` row has the same ID as the Auth user.
5. Refresh the page to verify the cookie session persists. Sign out, then sign in with email/password.
6. Try an incorrect password and an expired/used confirmation link. Both should display recoverable errors.
7. Sign out and revisit `/dashboard`; access should again redirect to login.

The optional [custom confirmation template](supabase/templates/confirmation.html) uses `/auth/confirm` with a token hash. The hosted default template and Google sign-in use `/auth/callback`. Both handlers redirect to the configured `APP_URL`.

## Enable Google sign-in

1. In [Google Cloud](https://console.cloud.google.com/auth/clients), configure the consent screen and create a **Web application** OAuth client. Add test users if the application is in testing mode.
2. Set the authorized JavaScript origin to `http://localhost:3000`. For the authorized redirect URI, copy the callback from the Google provider in Supabase Auth. It normally looks like `https://<project-ref>.supabase.co/auth/v1/callback`.
3. Enter the client ID and secret in the [Supabase provider settings](https://supabase.com/dashboard/project/_/auth/providers), enable Google, and save. Google credentials stay in Supabase. The app only needs the project's public configuration.
4. Run `npm run doctor -- --live` to check provider availability. Test **Continue with Google**, consent, return to the dashboard, and cancellation. If the provider is disabled, the app offers email sign-in instead.

See [Supabase Google OAuth](https://supabase.com/docs/guides/auth/social-sign-in/auth-google) and [server-side authentication](https://supabase.com/docs/guides/auth/server-side/creating-a-client).

## Database design

| Table | Purpose / access |
| --- | --- |
| `profiles` | Quiz fields and goals; created by an auth trigger, readable/updatable only by the owner |
| `roadmaps` | Versioned plan JSON and quiz snapshot; owner-only, one active plan per user |
| `roadmap_tasks` | Semester/month/week task placement and completion; owner-only |
| `grad_applications` | School, program, application deadline and submission status, private to each student |
| `resources` | Curated library; authenticated reads only, no client writes |
| `leetcode_logs` | Manual problem entries, topic, date, status, notes; owner-only |
| `interview_sessions` | Interview type, status, score, feedback; owner-only |
| `interview_messages` | Ordered user/assistant messages; owner-only |

Child rows use composite foreign keys `(parent_id, user_id)`, so a user cannot attach their task/message to somebody else's roadmap/session. Task resources reference `resources.id`; unknown IDs are rejected. Nested plan JSON is validated with strict Zod schemas, a catalog ID allowlist, deterministic calendar bounds, and a weekly time budget before persistence. RLS alone does not validate AI output.

Every public table enables RLS. Explicit grants restrict anonymous clients. Update policies check both current and new ownership. Privileged functions live in the unexposed `private` schema with fixed search paths: the profile trigger cannot be called directly; the quota helper checks `auth.uid()` and has no user-ID/limit parameters. Authenticated users have schema usage and execute permission only for that quota helper, not read/write access to its table. The exposed quota wrapper, roadmap save/replacement functions, and task completion function are `SECURITY INVOKER`. User metadata is used for the display name only, never authorization. API POST/PATCH handlers require a matching `Origin`, bound request sizes, and a verified user. AI errors are sanitized; prompts and keys are not logged.

Resource seed IDs are stable. The seed includes NeetCode 150, CS50x, MIT OpenCourseWare, Cracking the Coding Interview, roadmap.sh, and field-specific resources listed above. Both the library and AI generator read the same table; generated roadmaps can reference only IDs from that catalog.

## Automated checks

```powershell
npm run check
```

This runs lint, TypeScript, all tests, and a production build in order. Each can also run separately with `npm run lint`, `npm run typecheck`, `npm test`, and `npm run build`. To serve a successful production build: `npm run start`.

`test:db` applies the actual migrations and seed to PGlite (an embedded PostgreSQL engine). It stubs only Supabase's `auth.users`, `auth.uid()`, and client roles. Twenty tests cover profile provisioning, RLS, ownership, catalog integrity, quota boundaries, transaction rollback, task completion, revision conflicts, archive preservation, practice-session duplicates/stale writes, and interview leases/replay/atomic feedback.

`test:ai` runs server/domain checks covering hosted Auth settings, roadmap validation/retries, quota and request guards, cancellation before generation/repair, progress/streak calculations, tracker validation, interview turn bounds, STAR schemas, streaming provider errors, and exploration profile isolation, catalog allowlists, market-specific salary references, and bounded context. The script's historical name also covers non-AI domain tests. Provider tests run the real Groq adapter against mocked HTTP responses, including streaming responses. No Docker or API keys are needed; tests do not contact Groq.

`test:ui` runs twenty-three React DOM interaction tests covering dashboard completion/undo and failures, simultaneous duplicate submissions, error recovery, archived views, library filtering, tracker CRUD/retries, interview streaming/recovery, STAR feedback, exploration follow-ups, context resets, dated salary cards, non-U.S. salary handling, and conversation bounds. These use JSDOM with mocked HTTP responses, not a live database. Database checks also confirm migration-only catalog population, seed idempotency, and coverage across every field.

These tests do **not** run live Supabase Auth, PostgREST, Google consent, or real model inference. Complete the manual authentication and onboarding checklists after connecting the hosted project and configuring your keys.

## Project layout

```text
src/app/                 Pages, layouts, server auth actions, callback handlers
src/components/          Auth, onboarding, dashboard, checklists, roadmap, library, tracker
src/lib/supabase/        Browser/server client factories and public configuration
src/lib/env.ts           Server-only app URL and AI secret access
src/lib/ai/              Server-only provider calls and bounded validation retries
src/lib/onboarding/      Shared quiz and interest conversation schemas
src/lib/roadmap/         Strict plan schema, schedule, validation, task flattening
src/lib/api.ts           Authenticated API guards, body limits, sanitized errors
src/lib/progress.ts      Daily focus, weekly progress, streaks, and milestones
src/lib/progress-server.ts Paginated completion history
src/lib/leetcode.ts      Log validation, canonical URLs, topic progress, solving streak
src/lib/leetcode-server.ts Practice date checks and paginated log loading
src/lib/interview.ts     Turn limits, feedback schemas, and transcript types
src/lib/interview-server.ts Owner-scoped transcript loading and database errors
src/lib/interview-stream.ts Bounded streaming event reader
src/lib/exploration.ts   Career schemas, context limits, and dated wage benchmarks
src/lib/ai/exploration.ts Profile-aware generation and catalog reference resolution
src/proxy.ts             Cookie session refresh and private cache headers
supabase/config.jsonc    Local stack and auth configuration (Supabase CLI 3.x)
supabase/migrations/     Versioned SQL schema
supabase/seed.sql        Stable, curated resource IDs
supabase/templates/     Confirmation email
tests/database.test.mjs  Executable PostgreSQL/RLS checks
tests/*.test.ts          Roadmap, provider, and API guard checks
tests/ui/*.test.tsx      Dashboard, checklist, library, and tracker interaction checks
```

## Hosted acceptance checklist

Run the feature-specific checklists above with the connected project, then verify:

1. **Authentication:** sign up, confirm through your email inbox, sign out/in, refresh a protected page, and test Google after configuring its optional OAuth credentials.
2. **Persistence:** complete onboarding, generate a plan, toggle a task, log a problem, finish an interview, refresh, and confirm the same data remains. Adjust the plan and check archived history.
3. **Isolation:** use a second account and verify it cannot read or change the first account's roadmap, logs, sessions, or messages. Automated database tests also exercise these RLS boundaries directly.
4. **AI failures:** test missing/invalid AI configuration and exhausted daily quota. Existing saved work should remain visible, errors should be understandable, and no invalid AI result should be saved. Interrupted interview previews must not appear as completed turns.
5. **Responsive/accessibility:** check 375px and desktop widths, keyboard-only navigation, visible focus, labeled fields, status/error announcements, long notes, and reduced-motion settings. Confirm no horizontal page overflow.

All AI paths share the same database-backed daily counter:

| Route | Work counted |
| --- | --- |
| `/api/ai/discover` | Interest questions and field suggestions |
| `/api/ai/roadmap` | Initial roadmap generation |
| `/api/ai/adjust` | Roadmap regeneration |
| `/api/interviews/[id]/turn` | Streamed questions and scored feedback |
| `/api/ai/explore` | Career answers |

Each provider attempt reserves one request; a JSON repair reserves a second. Streaming questions do not retry automatically. An already-cancelled request does not reserve quota; cancellation after reservation does not refund it. Replaying a successfully saved interview request returns its stored result without another provider call. If the limiter cannot be reached, AI requests fail closed. Reading saved work, editing tasks/logs, browsing resources, and creating an empty interview session do not consume AI quota.
