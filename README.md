# MIORA

An AI-native personal canvas. You start with an empty canvas, describe what you need in plain Turkish, preview the widget that is proposed, and keep it only if you approve it.

> **Status: in development (YZM301).** The interface, widget system, canvas interactions and the Supabase connection (schema, access rules, sign-in settings) are in place. The live AI connection and the public deployment are not built yet, so widgets cannot be created from text in the real app yet.

## Architecture

- **Client:** React, TypeScript and Vite. It talks to Supabase with the public *publishable* key only.
- **Supabase Auth:** email and password. The client library stores the session in the browser and sends the user's JWT with every request.
- **Supabase Postgres:** one table, `public.widgets`. Row Level Security decides which rows a user can reach; client code is not trusted to do that.
- **AI (planned):** a server function will call the model. Its output will be validated and shown as a proposal. It never writes to the database.

The model never produces HTML or JavaScript. It may only propose one of seven known widget types as JSON, which is validated against `shared/widgets.ts` before it is shown or stored.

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

## User isolation

RLS is enabled, with one policy per operation for the `authenticated` role:

| Operation | Rule |
|---|---|
| `SELECT`, `DELETE` | `auth.uid() = user_id` |
| `INSERT` | the new row must satisfy `auth.uid() = user_id` |
| `UPDATE` | both the old and the new row must satisfy `auth.uid() = user_id` |

Grants are a second layer. Visitors who are not signed in (`anon`) have no privileges on the table. Signed-in users have no `UPDATE` privilege on `user_id`, so ownership cannot be changed.

## Run locally

Requires Node.js 22.12 or newer.

```powershell
npm install
Copy-Item .env.example .env.local   # then fill in the two VITE_ values
npm run dev
```

| Variable | Where it is used | Secret |
|---|---|---|
| `VITE_SUPABASE_URL` | Browser | No |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Browser, starts with `sb_publishable_` | No, access is limited by RLS |
| `GEMINI_API_KEY` | Server only, not used yet | **Yes**, never add a `VITE_` prefix |

`.env.local` is ignored by Git. Supabase secret or `service_role` keys bypass RLS and are not used by this project.

Supabase Auth settings used: email provider on, *Confirm email* off, minimum password length 8.

The design lab at `http://localhost:5173/dev/lab.html?dolu=1` uses in-memory data and fixed responses. It is not part of the production build.

## Checks

```powershell
npm run typecheck
npm test             # unit tests, plus the migration on a local PostgreSQL engine (PGlite)
npm run test:e2e     # design lab interactions in the installed Google Chrome
npm run test:live    # real Supabase project: creates two throwaway accounts
npm run build
```

`npm test` checks the access rules locally with a minimal stand-in for Supabase Auth. Only `npm run test:live` checks them on the real project with real user sessions. It deletes its widgets, but the two `miora-deneme-` accounts must be removed in the dashboard.

## Known limitations

- **Email addresses are not verified.** Supabase's built-in mail service only delivers to project members, so *Confirm email* is off to let anyone sign up. Someone can therefore register with an address they do not own, and there is no self-service password reset. A production release needs its own SMTP provider and confirmation turned on.
- Leaked-password protection requires a paid Supabase plan and is off.
- There is no limit on the number of widgets per user.
- Free Supabase projects can be paused after a period of low activity.
