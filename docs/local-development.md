# Local development

## Prerequisites

- Node.js 22; `.nvmrc` contains `22`
- Docker Desktop or another running Docker-compatible runtime
- Supabase CLI; use the project-local CLI through npm scripts or `npx supabase`

## Environment variables

Copy `.env.example` to `.env.local`. Next.js loads `.env.local`; it is ignored by Git.

| Variable                               | Required | Purpose                                                                                                                                                                                                                                          |
| -------------------------------------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `NEXT_PUBLIC_SUPABASE_URL`             | Yes      | Local API URL, normally `http://127.0.0.1:54321`, or a hosted project URL. Safe to expose to the browser.                                                                                                                                        |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Yes      | Supabase publishable key. For older projects, use the equivalent legacy anon key. Never use a service-role key here.                                                                                                                             |
| `NEXT_PUBLIC_SITE_URL`                 | No       | Optional operator reference for the intended frontend origin. Application code does not read it; login derives its callback from `window.location.origin`, so Supabase's redirect allowlist must contain every origin that users actually visit. |
| `WOM_USER_AGENT`                       | Yes      | Identifies this application to Wise Old Man. Replace the example contact with a monitored Discord name or other contact.                                                                                                                         |
| `WOM_API_KEY`                          | No       | Wise Old Man API key, when one is available or required. It is read only on the server.                                                                                                                                                          |

## Start the local stack

```bash
nvm use
npm install
cp .env.example .env.local
npm run supabase:start
```

Use the API URL and publishable/anon key printed by `supabase start` in `.env.local`. Apply all migrations from a clean state when needed:

```bash
npm run supabase:reset
```

Then start Next.js:

```bash
npm run dev
```

Local endpoints from `supabase/config.toml`:

- Application: <http://localhost:3000>
- Supabase API: <http://127.0.0.1:54321>
- Postgres: `127.0.0.1:54322`
- Studio: <http://127.0.0.1:54323>
- Inbucket: <http://127.0.0.1:54324>

Stop the containers with `npm run supabase:stop`.

## Local Discord authentication

The checked-in local Supabase configuration has the Discord provider disabled. To exercise Discord OAuth against local Supabase, enable `[auth.external.discord]` in `supabase/config.toml`, provide the client ID and secret referenced there, restart Supabase, and configure the two callback layers in [Discord OAuth](discord-oauth.md). Do not commit provider secrets.

Each Discord user must sign in at least once so `/auth/callback` can run `sync_my_profile`. Add commissioner accounts to the private allowlist as described in [Deployment](deployment.md#4-add-administrators).

## Frontend fallback against hosted Supabase

If Docker or local Supabase is unavailable, the local Next.js frontend can use an existing hosted project. Set:

```dotenv
NEXT_PUBLIC_SUPABASE_URL=https://PROJECT_REF.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=HOSTED_PUBLISHABLE_KEY
```

In the hosted project's Auth URL Configuration, allow `http://localhost:3000/auth/callback`. Keep the Discord Developer Portal callback pointed at the hosted Supabase callback, not at localhost.

This fallback uses hosted authentication and real hosted data. Confirm the migrations are already deployed, avoid destructive commissioner actions, and use a separate non-production project when possible.

## Database workflow

- Add schema changes as new files under `supabase/migrations/`; do not edit a migration that has already reached a shared environment.
- Rebuild the local database with `npm run supabase:reset`.
- Run database pgTAP tests with `npm run supabase:test`.
- Generate local TypeScript database types with `npm run supabase:types` after schema changes.

Available application checks are listed in `package.json`. Before the first browser-backed test run, install Playwright's Chromium build with `npx playwright install chromium`, then use `npm run test:e2e`. Run the checks appropriate to a change before deployment; this documentation does not assert that any command has been run.
