# Leave Calendar

A small team leave-tracking web app. Users log in, mark days as planned or approved leave on a calendar, and see their teammates' leave alongside their own.

## Stack

- React 18 + TypeScript + Vite
- Supabase (Postgres, Google/email auth, realtime)
- Motion (Framer Motion v12)
- Vitest + Testing Library

## Running locally

```bash
npm install
npm run dev
```

Create a `.env` file in the project root:

```env
VITE_SUPABASE_URL=...
VITE_SUPABASE_ANON_KEY=...
```

Then apply `supabase/schema.sql` in the Supabase SQL editor (it provisions the tables, Row Level Security policies, and the `find_team_by_invite_code` RPC). In Supabase Auth, enable the Google provider if you want Google sign-in and add your local/production URLs to the redirect allow-list.

### Scripts

| Command | Description |
|---|---|
| `npm run dev` | Start the Vite dev server |
| `npm run build` | Type-check and build to `dist/` |
| `npm run preview` | Preview the production build |
| `npm test` | Run the test suite once |
| `npm run test:watch` | Run tests in watch mode |

## Features

- Google OAuth and email/password sign-in
- Create or join teams via invite link (`?join=<code>`) or code
- Multiple teams per user, with a team picker and switcher
- Click a day to cycle leave status: none → planned → approved → none
- Month view and a 12-month overview in a fixed-size stage; switching between them is an anchored zoom transition
- Bulgarian public holidays (fixed dates + Orthodox Easter) with weekend substitutes; holidays and weekends are blocked
- Teammates' leave shown as coloured dots with hover/long-press tooltip
- Team settings: invite link copy/regenerate, rename team (owner), display name, colour palette, remove member (owner), leave team, switch team, sign out
- Realtime updates across devices via Supabase subscriptions

## Project structure

```
src/
├── components/
│   ├── Auth/        LoginPage
│   ├── Calendar/    CalendarGrid, YearView, MiniMonth, DayCell, DayTooltip,
│   │                CalendarNav, calendarUtils, bulgarianHolidays
│   ├── Header/      Header, AllowanceConfig
│   ├── LeaveCounter/
│   └── Team/        TeamSetup, TeamPicker, TeamSettings
├── context/         AuthContext, TeamContext, AppContext, reducer, initialState
├── lib/             supabase client/types, shared colours
├── __tests__/       Vitest unit/component tests
└── styles/          global CSS
supabase/schema.sql  Tables, RLS policies, RPC
```

## Data model

| Table | Columns |
|---|---|
| `teams` | `id`, `name`, `invite_code` (unique), `owner_id` |
| `team_members` | `team_id`, `user_id` (composite PK), `color`, `display_name` |
| `leave_days` | `id`, `user_id`, `team_id`, `date` (`YYYY-MM-DD`), `status` (`planned` \| `approved`), unique on `(user_id, team_id, date)` |

RPC: `find_team_by_invite_code(code)` looks up a team by invite code without exposing a general list of teams.
