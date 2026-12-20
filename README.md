# MIORA

An AI-native personal canvas. You start with an empty canvas, describe what you need in plain Turkish, preview the widget that is proposed, and keep it only if you approve it.

**Live demo:** https://miora-bice.vercel.app  
**Demo video:** https://youtu.be/NOtw-Vu0CC4

![The empty canvas of a new account](docs/screenshots/01-empty-canvas.png)

| Desktop | Mobile |
|---|---|
| ![Canvas with four widgets on desktop](docs/screenshots/02-canvas-desktop.png) | ![The same canvas on a phone-sized screen](docs/screenshots/04-canvas-mobile.png) |

![A countdown proposed by the AI, waiting for approval](docs/screenshots/03-ai-preview.png)

_Screenshots are from the live deployment, with real Gemini answers and real Supabase records. The mobile view is a 390 × 844 viewport in Chrome._

## Overview

- **Start empty.** A new account has no widgets and no sample data.
- **Ask in plain Turkish.** "15 Ocak 09.00'daki final sınavıma geri sayım koy" becomes a countdown proposal.
- **Nothing is saved without approval.** Every create, update and delete is previewed first. "Hayır" or "Vazgeç" leaves no record.
- **Arrange freely.** Drag, resize and pin cards. Phones have their own layout and move or resize cards with buttons.
- **Edit by asking.** "Geri sayıma ilerleme çubuğu ekle" shows the card before and after the change.
- **Come back later.** Content, position and size are stored per user.

### Widget types

| Type | What it does |
|---|---|
| `countdown` | Counts down to a date and time, with an optional progress bar |
| `todo` | Checklist |
| `note` | Free text |
| `pomodoro` | Focus and break timer |
| `clock` | Current time in a chosen time zone |
| `link` | Saved link |
| `progress` | Progress towards a numeric goal |

## Tech stack

| Area | Tools |
|---|---|
| Client | React 19, TypeScript, Vite, react-grid-layout |
| Auth and data | Supabase Auth, Postgres with Row Level Security |
| AI | Gemini through `@google/genai`, JSON Schema, Zod |
| Hosting | Vercel (static client and one Node.js function) |
| Tests | Vitest, Testing Library, PGlite, Playwright |

## Architecture

- **Client:** React, TypeScript and Vite. It talks to Supabase with the public *publishable* key only.
- **Supabase Auth:** email and password. The client library stores the session in the browser and sends the user's JWT with every request.
- **Supabase Postgres:** one table, `public.widgets`. Row Level Security decides which rows a user can reach; client code is not trusted to do that.
- **AI endpoint:** `POST /api/intent`, a serverless function and the only place that knows the Gemini key. It returns a proposal and never writes to the database.

## Authentication

Sign-up and sign-in use Supabase Auth with email and password. The AI endpoint accepts no request without a valid access token: it verifies the token with Supabase on every call and answers `401` otherwise. A user id sent by the client is never trusted.

## AI integration: how a request becomes a widget

1. The browser sends the sentence with the user's Supabase access token.
2. The endpoint asks Supabase who the token belongs to. A user id sent by the client is rejected.
3. It reads that user's widgets with the same token, so RLS applies to the AI as well. The model sees short aliases such as `k1`, never database ids.
4. It makes **one** Gemini call with a 20-second limit. A `503`, a per-minute `429` or a dropped connection is retried once; nothing else is.
5. **JSON Schema and Zod validation:** Gemini is constrained by a JSON Schema, and the server validates the result again with Zod. Both come from one definition in [`server/aiSchema.ts`](server/aiSchema.ts).
6. Plain code in [`server/plan.ts`](server/plan.ts) applies the rules that should not depend on a model: converting local time to UTC, asking when no date was given, and asking when two cards match.
7. The browser validates the proposal and shows a preview. Only an explicit approval saves, changes or deletes a widget.

| Model action | Result |
|---|---|
| `CREATE`, `UPDATE` | Preview, then "Saklayayım mı?" |
| `DELETE` | Separate confirmation, "Sileyim mi?" |
| `ASK_CLARIFICATION` | One short question, nothing is saved |
| `UNSUPPORTED` | An explanation and, where possible, the closest widget type |

The model never produces HTML or JavaScript. It fills in a form for one of seven known widget types.

**Model:** `gemini-3.5-flash-lite` through the official `@google/genai` SDK (Interactions API, `store: false`). It is a stable model with structured output and a free tier, and this task is short extraction rather than long reasoning. `GEMINI_MODEL` changes it without touching code.

## Privacy

Each request sends the sentence and the user's widgets to Google Gemini. Long notes are shortened unless the card is selected. **On the free tier, Google may use this content to improve its products.** The app says so next to the command field and asks people not to enter passwords, national ID numbers, financial or health information. Server logs contain an error code and a duration, not prompts, widget contents, tokens or keys.

## Database schema

Defined in [`supabase/migrations/0001_widgets.sql`](supabase/migrations/0001_widgets.sql).

| Column | Type | Notes |
|---|---|---|
| `id` | `uuid` | Primary key |
| `user_id` | `uuid` | Owner, references `auth.users`; rows are deleted with the account |
| `type` | `text` | One of `note`, `todo`, `countdown`, `pomodoro`, `clock`, `link`, `progress` |
| `config` | `jsonb` | Widget content, an object of at most 64 KB |
| `position`, `size` | `jsonb` | Layout, kept separate from content |
| `pinned` | `boolean` | Pinned cards cannot be dragged |
| `created_at`, `updated_at` | `timestamptz` | `updated_at` is set by a trigger |

Run the migration once, in the Supabase SQL Editor. It is a single transaction. A second run fails with "already exists" and changes nothing.

## Row Level Security and user isolation

RLS is enabled, with one policy per operation for the `authenticated` role:

| Operation | Rule |
|---|---|
| `SELECT`, `DELETE` | `auth.uid() = user_id` |
| `INSERT` | the new row must satisfy `auth.uid() = user_id` |
| `UPDATE` | both the old and the new row must satisfy `auth.uid() = user_id` |

Grants are a second layer. Visitors who are not signed in (`anon`) have no privileges on the table. Signed-in users have no `UPDATE` privilege on `user_id`, so ownership cannot be changed.

## Local installation

Requires Node.js 24.

```powershell
npm install
Copy-Item .env.example .env.local   # then fill in the values
npm run dev
```

### Environment variables

| Variable | Where it is used | Secret |
|---|---|---|
| `VITE_SUPABASE_URL` | Browser | No |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Browser, starts with `sb_publishable_` | No, access is limited by RLS |
| `GEMINI_API_KEY` | Server only, created in [Google AI Studio](https://aistudio.google.com/apikey) | **Yes**, never add a `VITE_` prefix |
| `GEMINI_MODEL` | Server only, optional | No |

`.env.local` is ignored by Git. `npm run dev` also serves `/api/intent` with the same code that runs in production ([`server/devApi.ts`](server/devApi.ts)). Supabase secret or `service_role` keys bypass RLS and are not used by this project.

Supabase Auth settings used: email provider on, *Confirm email* off, minimum password length 8.

The design lab at `http://localhost:5173/dev/lab.html?dolu=1` uses in-memory data and fixed responses. It is not part of the production build.

## Deploy to Vercel

`vercel.json` selects the Vite preset, runs `POST /api/intent` in Dublin (`dub1`), close to the Supabase project, and sets basic security headers.

Set these in **Project Settings > Environment Variables** before the first deployment:

| Name | Secret | Used by |
|---|---|---|
| `VITE_SUPABASE_URL` | No | Browser and function |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | No | Browser and function |
| `GEMINI_API_KEY` | **Yes** | Function only |
| `GEMINI_MODEL` | No, optional | Function only |

The `VITE_` values are embedded at build time, so redeploy after changing them.

## Testing

```powershell
npm run typecheck
npm test             # unit tests, plus the migration on a local PostgreSQL engine (PGlite)
npm run test:e2e     # design lab interactions in the installed Google Chrome
npm run test:live    # real Supabase project: creates two throwaway accounts
npm run smoke:gemini # real Gemini: 3 calls, add "-- --all" for the whole golden set
npm run build
```

[`tests/golden.json`](tests/golden.json) holds 16 requests with a fixed model answer and the exact proposal expected from it. `npm test` replays them with a fake model and no network. `npm run smoke:gemini` sends the same requests to the real model, compares the fields that must be right and checks which model answered.

`npm test` checks the access rules locally with a minimal stand-in for Supabase Auth. Only `npm run test:live` checks them on the real project with real user sessions. It deletes its widgets, but the two `miora-deneme-` accounts must be removed in the dashboard.

## Limitations

- **Email addresses are not verified.** Supabase's built-in mail service only delivers to project members, so *Confirm email* is off to let anyone sign up. Someone can therefore register with an address they do not own, and there is no self-service password reset. A production release needs its own SMTP provider and confirmation turned on.
- Leaked-password protection requires a paid Supabase plan and is off.
- The per-user AI limit (10 requests a minute, 100 a day) is kept in memory. It resets when the server instance restarts and is not shared between instances.
- Google does not publish fixed free-tier limits for this model. The project's own limits are shown in AI Studio and are shared by all users of the app.
- There is no limit on the number of widgets per user. The AI sees the oldest 60.
- Free Supabase projects can be paused after a period of low activity.
