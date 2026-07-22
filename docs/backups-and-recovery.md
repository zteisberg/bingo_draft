# Backups and recovery

## Free-tier expectations

Supabase free-tier projects may pause after a period of inactivity. While paused, authentication, database queries, and Realtime are unavailable, so the application will not function. Plan and feature details can change; verify the project's current pause and backup status in the Supabase Dashboard before each event.

Do not treat free-tier retention or platform snapshots as the only recovery plan. Wake the project several days before draft day and generate an operator-controlled backup after the final setup changes.

## What must be protected

- Checked-in migrations: schema, RLS, RPCs, and Realtime configuration
- `public` data: profiles, drafts, teams, roster snapshots, picks, and events
- `private.admin_discord_allowlist`
- Supabase Auth identities, which map users to Discord provider IDs
- Vercel and Supabase environment/configuration values, stored in the platforms' secret managers rather than Git

The repository reconstructs database structure, but not event data or Auth users.

## Backup procedure

Prefer a Supabase platform backup when the project's plan provides one. For an operator-controlled logical backup, follow Supabase's [CLI backup and restore workflow](https://supabase.com/docs/guides/platform/migrating-within-supabase/backup-restore). Use `supabase db dump` rather than an unfiltered full `pg_dump`: the CLI applies Supabase-specific handling for managed schemas that already exist in a replacement project.

1. Confirm the hosted project is active and that the connection string belongs to the intended source project.
2. Record the project reference, deployed commit, migration state, frontend domain, callback URLs, enabled extensions, Database Webhooks, and Realtime publication settings.
3. Create the role, schema, and data files in a new timestamped directory:

```bash
export SOURCE_DATABASE_URL='postgresql://...'
export BACKUP_DIR="bingo-draft-$(date -u +%Y%m%d-%H%M%S)"
mkdir -p "$BACKUP_DIR"

npx supabase db dump \
  --db-url "$SOURCE_DATABASE_URL" \
  --file "$BACKUP_DIR/roles.sql" \
  --role-only

npx supabase db dump \
  --db-url "$SOURCE_DATABASE_URL" \
  --file "$BACKUP_DIR/schema.sql"

npx supabase db dump \
  --db-url "$SOURCE_DATABASE_URL" \
  --file "$BACKUP_DIR/data.sql" \
  --data-only \
  --use-copy \
  --exclude 'storage.buckets_vectors' \
  --exclude 'storage.vector_indexes'
```

4. Check that all three commands succeeded and that none of the files are empty. Inspect the generated files and confirm the backup covers `auth.users`, `auth.identities`, the application tables in `public`, and `private.admin_discord_allowlist`; CLI behavior can change, so do not assume coverage from the command alone.
5. Store the directory encrypted in a location separate from the laptop and Supabase project. These files contain Discord identity and profile data; restrict access accordingly.
6. Run the disposable-project restore drill below after changing the backup procedure, after upgrading the Supabase or PostgreSQL tooling, and before relying on a new recovery process for draft day.

Keep the source database URL out of shell history where practical. If the database role cannot read Auth or private data, the backup is incomplete; use a platform backup or a privileged connection rather than accepting a partial archive.

For a lightweight, human-readable event record, also download the completed or current CSV export and save the Discord-formatted rosters. These exports do not replace a database backup.

## Restore into a replacement Supabase project

This workflow restores the source schema and data directly. **Do not run `npx supabase db push` first.** Applying the repository migrations before `schema.sql` would create the same application objects twice and cause the restore to fail. Do not replace this workflow with an unfiltered full custom-format dump; managed Supabase schemas and objects already exist in every new project.

1. Install a current PostgreSQL client (`psql`) and create a disposable replacement Supabase project in the required region. Obtain its database connection string and use the Session pooler unless direct connectivity is available.
2. Before restoring, enable the source project's required non-default extensions and Database Webhooks as directed by Supabase's restore guide.
3. Restore the files in role, schema, then data order:

```bash
export NEW_DATABASE_URL='postgresql://...'

psql \
  --single-transaction \
  --variable ON_ERROR_STOP=1 \
  --file "$BACKUP_DIR/roles.sql" \
  --file "$BACKUP_DIR/schema.sql" \
  --command 'SET session_replication_role = replica' \
  --file "$BACKUP_DIR/data.sql" \
  --dbname "$NEW_DATABASE_URL"
```

`ON_ERROR_STOP=1` and `--single-transaction` make the restore fail atomically instead of leaving a partially loaded database. The replication-role setting suppresses trigger side effects while loading already-processed data.

4. Re-enable and verify Realtime publication membership, then reconfigure Discord Auth, the Supabase Site URL and Redirect URLs, and the Discord Developer Portal's Supabase callback.
5. Verify Auth identities and `private.admin_discord_allowlist` mappings before granting commissioner access.
6. Reconcile Supabase CLI migration history before running a future `db push`. The logical restore recreates the source schema, but migration-history handling depends on the CLI workflow and version; compare `npx supabase migration list --linked` with the files under `supabase/migrations/` and repair the linked history deliberately rather than reapplying the initial migration over restored objects.
7. Update Vercel's Supabase URL and publishable key, redeploy, and complete the production verification checklist in [Deployment](deployment.md).

If the source relied on platform-managed features not represented in these SQL files, such as Storage objects, Edge Functions, project secrets, or provider settings, migrate or recreate them separately. Do not delete or pause the source project until the replacement passes the restore drill.

## Required restore drill

A backup is not verified merely because the dump commands exited successfully. Restore it into a disposable Supabase project and run at least these checks:

```bash
psql "$NEW_DATABASE_URL" --variable ON_ERROR_STOP=1 <<'SQL'
select count(*) as auth_users from auth.users;
select count(*) as auth_identities from auth.identities;
select count(*) as profiles from public.profiles;
select count(*) as drafts from public.drafts;
select count(*) as teams from public.teams;
select count(*) as draft_members from public.draft_members;
select count(*) as picks from public.picks;
select count(*) as draft_events from public.draft_events;
select count(*) as enabled_admins
from private.admin_discord_allowlist
where enabled;
SQL
```

Compare the counts with the source project. Then point a non-production frontend deployment at the disposable project and verify:

- Discord sign-in returns to the expected hostname.
- An allowlisted commissioner is recognized.
- An anonymous spectator can open an existing draft and its results.
- A captain can perform a disposable RPC action on a test draft.
- Realtime refreshes another browser.
- CSV and Discord exports match the restored roster.

Record the drill date, source backup timestamp, destination project reference, command versions, row counts, and any accepted warnings. Delete the disposable project only after the evidence has been retained.

## Operational recovery

- **Project paused:** restore/wake it from the Dashboard, then verify Auth, database reads, WOM routes, and Realtime before resuming operations.
- **Frontend regression:** redeploy or promote a known-good Vercel deployment; avoid database rollback unless the schema changed incompatibly.
- **Bad draft action:** use the application's pause, undo, active-team, or reset controls as appropriate. Do not edit pick rows directly during a live event.
- **Database outage:** stop all picks and record no unofficial offline mutations. Resume only after the source-of-truth board is reachable and reconciled.
- **WOM outage:** an already imported roster remains in Supabase. Avoid refreshing until WOM recovers; live drafting does not require WOM once the roster is stored.
