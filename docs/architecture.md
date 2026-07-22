# Architecture

## Request flow

```text
Browser
  -> Next.js 16 App Router on Vercel or localhost
     -> Supabase Auth/Postgres/Realtime
     -> server-side WOM proxy routes -> Wise Old Man v2 API
```

The application uses both Server Components and Client Components:

- Server Components load draft views with the cookie-aware Supabase server client for both anonymous spectators and signed-in users.
- Client Components initiate Discord login, invoke draft RPCs, subscribe to Realtime, and refresh the current route after state changes.
- `proxy.ts` runs the Supabase session refresh helper for application requests.
- Route handlers provide the OAuth callback, WOM proxy, and CSV/Discord exports.

## Authentication and authorization

Supabase Auth owns Discord OAuth identities and session cookies. `/auth/callback` exchanges the application authorization code for a session and invokes `sync_my_profile` so Discord identity data is represented in `public.profiles`.

Authorization is enforced in Postgres, not only in the UI:

- Anonymous spectators can read drafts, teams, WOM snapshot members, picks, and draft events through RLS policies.
- Discord profile records remain readable only to authenticated users.
- Tables do not grant anonymous or authenticated users direct insert, update, or delete access.
- Captains and administrators perform mutations through security-definer RPCs.
- Administrative RPCs compare the current user's Discord `auth.identities.provider_id` with an enabled row in `private.admin_discord_allowlist`.
- The `private` schema is not exposed to `anon` or `authenticated` roles.

## Draft state

The migration under `supabase/migrations/` is the database contract. It defines profiles, drafts, teams, draft members, picks, an append-only draft event history, and transactional commands for setup and draft operation.

Draft mutations lock the draft row and compare a caller-supplied `state_version`. This optimistic concurrency check prevents two stale clients from silently applying conflicting actions. Clients should refresh and retry when the board has changed.

Snake order is calculated in Postgres. Picks, undo, pause/resume, active-team changes, skips, and resets are recorded as draft events.

## Realtime

The migration adds the public draft tables to the `supabase_realtime` publication. The live board subscribes to inserts on `public.draft_events` for one draft and debounces a Next.js route refresh. Realtime is a refresh signal; Postgres remains the source of truth. The UI also refreshes when a tab becomes visible and offers a manual refresh control.

## Wise Old Man integration

The browser calls authenticated, admin-only Next.js routes under `/api/wom/groups`. Those routes call WOM v2 with:

- `WOM_USER_AGENT`
- optional `WOM_API_KEY`
- a 10-second timeout
- no response caching
- Zod response validation

WOM credentials therefore remain server-side. Group members are normalized and deduplicated before the roster snapshot is passed to the database workflow. A draft uses a snapshot; refreshing WOM is an explicit commissioner action.

## Exports

The results page and both export route handlers use the same anonymous-capable draft view. Public RLS allows spectators to read team names, RuneScape/WOM captain members, roster members, and picks without signing in:

- CSV download for archival or spreadsheet use
- Discord-formatted messages split so every message fits Discord's 2,000-character limit

Discord profile records are private. Signed-in viewers may see a captain's Discord display name in the results UI and CSV; anonymous exports leave the Discord-specific CSV field blank while retaining the public RuneScape/WOM captain name and complete roster.

## Deployment boundary

Vercel hosts stateless Next.js code. Supabase hosts durable state, authentication, authorization, and Realtime. WOM is an external upstream dependency needed for group search and roster refresh, but not for reading an already stored draft.
