# Vision planner

A personal vision board and goal planner built with Next.js App Router, React, TypeScript, Tailwind CSS and Supabase. The OpenAI integration is optional.

## Start locally

Use Node.js 24 LTS with npm and start Docker Desktop first. In the extracted planner folder run:

```sh
npm install
npm run setup:local
npm run dev
```

Open http://localhost:3000 and choose **create account**. Local email confirmation is off. The board starts empty. Add a goal, upload your own photo, and write why it matters. Click its image or title later to edit it.

The first command installs the Supabase CLI as a project dependency and generates package-lock.json. Commit that lockfile once installed. The second starts Supabase in Docker, runs the migrations on first initialization, and creates .env.local if absent. It never overwrites an existing configuration. Keep the key output of local CLI commands private.

If the setup helper cannot detect your credentials, run `npx supabase status`. Copy .env.example to .env.local, set NEXT_PUBLIC_SUPABASE_URL to your local API URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY to the publishable key (or local anon key). Restart the dev server after changing environment variables. Never use a secret or service role key in the browser.

Stop the web server with Ctrl+C. Run `npm run db:stop` to stop Supabase. For later sessions use `npm run db:start`, then `npm run dev`. To apply new migrations locally use `npx supabase migration up --local`.

## Use hosted Supabase instead (no Docker needed)

1. Create a fresh project at https://supabase.com/dashboard. Run `npm install` in this repo.
2. Run these commands, replacing YOUR_PROJECT_REF with the reference from the project settings:

```sh
npx supabase login
npx supabase link --project-ref YOUR_PROJECT_REF
npm run db:push
```

Review the listed migrations before applying. Alternatively use the SQL Editor to run both files in supabase/migrations in filename order once on the fresh project. Use one migration method.
3. Copy .env.example to .env.local. Paste the project URL and publishable key from the Connect panel into the NEXT_PUBLIC_SUPABASE_* fields.
4. In Authentication, enable email/password sign-in. Set the Site URL to http://localhost:3000 for development, or your deployed origin when publishing. Confirm the signup email if enabled.
5. Run `npm run dev`. A hosted project and a local project have separate users and data.

## Optional AI planning

After signup, copy your user UUID from Supabase Studio → Authentication → Users. Set PLANNER_AI_USER_ID to that UUID and OPENAI_API_KEY to a server-side API key in .env.local. Restart Next.js. Only this account can use the AI route. Model access and API billing are required for generation.

Choose **break down goal**. You can supply constraints like “I have two evenings free and 15 minutes today.” Review the monthly milestone, weekly goal, daily task and minutes. Saving adds these three linked items together for the selected date. The AI receives the title, date and constraints only. Photos and personal reflections stay out of the request. Manual planning works without AI.

## How the planner works

- **Home** shows your ongoing goals, motivations and next open steps. The year in the heading follows your device. Goals carry over until edited. The progress line measures daily tasks completed out of all planned daily tasks for that goal.
- **Monthly → weekly → daily** lets you create a hierarchy with the + week and + task actions. Click a step to edit or reschedule it. Parent milestones have their own checkboxes. Moving one item leaves the others in place.
- **Progress** includes the current partial week and the preceding weeks for the selected range. One completed item counts as one step. Weekly and monthly items are milestones. Calendar days use the viewing device’s time zone and weeks start Monday. Reopening an item removes it from the totals. Checking it again records a fresh timestamp. Select a square for that day’s wins or select a goal to filter the charts.
- Photos are private JPEG, PNG or WebP files up to 10 MB each. Replacing a cover uploads the new file before deleting the old one. No public URL or third-party time tracking is required.

## Development

- app/planner.tsx, app/editor.tsx, app/progress.tsx — main views, edits and charts
- app/api/plan/route.ts — authenticated server-only generation and output validation
- supabase/migrations — schema, row-level security, private Storage policies and completion timestamps
- `npm run lint`, `npm run typecheck`, `npm run build` — development checks

The archive includes a local Git repository on main. No remote, deployment, hosted database or personal credentials are bundled. Keep .env.local out of source control.
