# Deployment

The supported hosted layout is Supabase for Auth/Postgres/Realtime and Vercel for Next.js. The checked-in migrations are the frontend/database contract; review the migration plan and deploy the application revision that was verified against those migrations.

## 1. Create and link Supabase

Create a hosted Supabase project, record its project reference, then authenticate and link the CLI:

```bash
npx supabase login
npx supabase link --project-ref PROJECT_REF
npx supabase db push
```

`db push` applies the checked-in migrations, including RLS, RPCs, Realtime publication membership, and the private administrator allowlist. Review the migration plan before confirming against a production project.

From **Project Settings → API**, obtain the project URL and publishable key. A legacy anon key is equivalent for this application's public client role. Do not use or expose the service-role key.

## 2. Configure Discord Auth

Enable Discord in Supabase Auth and configure both callback layers exactly as described in [Discord OAuth](discord-oauth.md):

- Discord Developer Portal -> hosted Supabase `/auth/v1/callback`
- Supabase Auth Redirect URLs -> production Next.js `/auth/callback`

Set the Supabase Site URL to the canonical production frontend origin.

## 3. Deploy to Vercel

Import the repository into Vercel as a Next.js project. Set the Production environment variables that the application consumes:

```dotenv
NEXT_PUBLIC_SUPABASE_URL=https://PROJECT_REF.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=YOUR_PUBLISHABLE_KEY
WOM_USER_AGENT=osrs-bingo-draft/0.1 (contact: monitored-contact)
WOM_API_KEY=optional-key
```

Deploy, attach the custom domain if used, then make the custom domain consistent across the Supabase Site URL and Redirect URLs. The application does not read `NEXT_PUBLIC_SITE_URL`; it may be retained only as an operator reference. Vercel environment-variable changes require a new deployment to affect that deployment.

The WOM user agent and optional key are server-side values even though Vercel stores them alongside other project variables. Only variables prefixed with `NEXT_PUBLIC_` are bundled for browser use.

## 4. Add administrators

A user should sign in once before operating the application so the OAuth callback creates or updates `public.profiles`. In the Supabase SQL Editor, identify the Discord provider ID:

```sql
select
  i.user_id,
  i.provider_id as discord_user_id,
  i.identity_data ->> 'user_name' as discord_username
from auth.identities as i
where i.provider = 'discord';
```

Grant commissioner access with privileged SQL:

```sql
insert into private.admin_discord_allowlist (
  discord_user_id,
  note,
  enabled
)
values (
  '123456789012345678',
  'Primary draft commissioner',
  true
)
on conflict (discord_user_id) do update
set note = excluded.note,
    enabled = true;
```

Revoke access without deleting the audit context:

```sql
update private.admin_discord_allowlist
set enabled = false
where discord_user_id = '123456789012345678';
```

The allowlist must be managed through the Supabase SQL Editor, a direct privileged database connection, or equivalent service tooling. It is intentionally inaccessible through the public API roles.

## 5. Production verification

Before announcing the deployment:

1. Open the canonical production URL in a private browser session.
2. Complete Discord sign-in and confirm the app returns to the same hostname.
3. Confirm a normal authenticated user can view drafts but cannot see commissioner controls.
4. Confirm an allowlisted user can access commissioner workflows.
5. Confirm WOM group search returns results.
6. Confirm a non-production draft can be created and viewed from a second browser.
7. In a signed-out private session, confirm the draft board and results are readable, assigned captains use their public RuneScape/WOM names, and Discord profile identities remain hidden.
8. Confirm the live indicator connects and a state change appears after refresh.
9. From the signed-out session, confirm CSV and Discord exports contain the expected public roster and that every Discord message is at most 2,000 characters.

Use [Backups and recovery](backups-and-recovery.md) and the [Draft-day runbook](draft-day-runbook.md) before a real event.
