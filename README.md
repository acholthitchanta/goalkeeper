# goalkeeper

A personal vision board and goal planner. 

Built with Next.js (App Router), React, TypeScript, Tailwind CSS and Supabase. AI planning through OpenAI is optional.

**Try it without installing:** download [docs/demo.html](docs/demo.html) and open it in a browser. It's a static copy of the app with about three months of sample data. Nothing is saved, and the AI breakdown is simulated.

## Screenshots

### Vision board and today's overview

![Home page with four goal cards and the Today, This week and This month overview](docs/screenshots/home.png)

### Weekly plan

The daily, weekly and monthly views list your steps for a period, next to a sidebar of your big goals.

![Weekly view listing four weekly goals beside the Big goals sidebar](docs/screenshots/weekly.png)

### Progress

![Progress tab with totals, a heatmap, a weekly bar chart and recent wins](docs/screenshots/progress.png)

### AI goal breakdown

Describe your time and constraints, and optionally set a finish date. The plan comes back as milestones, weekly goals and daily tasks with minute estimates, which you can edit before saving.

<p>
  <img src="docs/screenshots/breakdown.png" alt="Break down this goal dialog with constraints and a finish date" width="49%">
  <img src="docs/screenshots/breakdown-plan.png" alt="Generated plan with a December milestone, a weekly goal and a task for each day" width="49%">
</p>

## Features

- **Vision board:** goals with private cover photos (JPEG, PNG or WebP, up to 10 MB). Click the pencil icon on a card to edit or delete a goal.
- **Monthly → weekly → daily:** link steps into a hierarchy, check them off, reschedule them or delete them. Deleting a step also removes the steps under it.
- **AI breakdown:** an optional finish date sets the plan's scope.
  - Within a week, you get a task for each day.
  - Within a month, you get weekly goals and daily tasks.
  - Longer goals get a milestone for each month, plus weekly goals and daily tasks for the near term.
- **Progress:** 4, 12 or 26 week ranges, an activity heatmap, steps per week and recent wins.
- **Accounts:** email/password or Google sign-in through Supabase Auth. Row-level security keeps each user's data private.
- **Light and dark themes.**

## Why the AI doesn't work

I don't have the money right now for ChatGPT API credits right now... Will deploy a working site later when I have the funds to do so