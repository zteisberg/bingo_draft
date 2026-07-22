# Bingo Draft

A Discord-authenticated OSRS bingo team draft application. Commissioners import a clan roster from [Wise Old Man (WOM)](https://wiseoldman.net/), prepare teams and captains, run a synchronized snake draft, and export the result for CSV or Discord.

## Stack

- Next.js 16 App Router, React 19, and TypeScript
- Supabase Auth, Postgres, Row Level Security, RPCs, and Realtime
- Wise Old Man v2 API, accessed only through server-side Next.js routes
- Vercel for the hosted frontend

## Prerequisites

- Node.js 22 (`.nvmrc`)
- Docker Desktop or another Docker-compatible runtime
- Supabase CLI (also installed as a project dev dependency)

## Quick start

```bash
nvm use
npm install
cp .env.example .env.local
npm run supabase:start
```

Copy the local API URL and publishable/anon key reported by Supabase into `.env.local`, then start Next.js:

```bash
npm run dev
```

Open <http://localhost:3000>. Discord sign-in requires the additional provider configuration described in [Discord OAuth](docs/discord-oauth.md).

Useful project commands:

```bash
npm run dev
npm run build
npm run lint
npm run typecheck
npm run test
npm run test:e2e
npm run supabase:reset
npm run supabase:test
npm run supabase:types
```

## Documentation

- [Architecture](docs/architecture.md)
- [Local development](docs/local-development.md)
- [Discord OAuth](docs/discord-oauth.md)
- [Hosted Supabase and Vercel deployment](docs/deployment.md)
- [Backups and recovery](docs/backups-and-recovery.md)
- [Draft-day runbook](docs/draft-day-runbook.md)

## Security model

Anonymous spectators can read draft boards, rosters, picks, events, and results without signing in. Discord profile records remain private to authenticated users. Captains and administrators sign in with Discord before invoking transactional Postgres RPCs; administrative access is authorized by Discord user ID through `private.admin_discord_allowlist`. Do not expose a Supabase service-role key to the browser or add it to the application environment.
