# Draft-day runbook

Use one primary commissioner and one backup commissioner. Both should be allowlisted and should sign in before the event.

## Several days before

- [ ] Confirm the Supabase project is active; free-tier projects may pause after inactivity.
- [ ] Confirm the canonical Vercel URL loads and Discord login completes on that same hostname.
- [ ] Verify both commissioners' Discord provider IDs are enabled in `private.admin_discord_allowlist`.
- [ ] Confirm WOM group search and roster retrieval work.
- [ ] Confirm Realtime shows **Live** from two separate browsers or devices.
- [ ] Confirm a current database backup exists and that the documented restore workflow has passed a recent disposable-project drill.
- [ ] Record the Vercel deployment, Supabase project reference, and operator contacts.
- [ ] Rehearse with a disposable draft, including pause, resume, undo, manual team selection, export, and reset behavior.
- [ ] In a signed-out private session, verify results show assigned public captain names, both exports work, and no Discord message exceeds 2,000 characters.

## One hour before

- [ ] Sign in as the primary and backup commissioners.
- [ ] Create or open the real draft.
- [ ] Refresh the WOM roster once, then review additions and members no longer present.
- [ ] Include only eligible players.
- [ ] Verify team names, order, and colors where applicable.
- [ ] Assign every team's Discord captain and RuneScape/WOM captain.
- [ ] Confirm every captain has signed in and appears in the available profiles.
- [ ] Confirm the eligible non-captain pool can fill all roster slots.
- [ ] Ask captains to open the live draft URL on the device they will use.
- [ ] Create a final pre-draft backup or verify a recent platform backup.
- [ ] Stop changing production configuration unless correcting a confirmed issue.

## Start

1. Announce the team order and snake-draft behavior.
2. Confirm all captains can see the same setup state.
3. Click **Start snake draft** once.
4. Verify the expected first team is active and clients show **Live**.
5. Have the first captain make a confirmed pick before proceeding at normal pace.

## During the draft

- Treat Supabase as the source of truth; Discord voice/chat announcements are secondary.
- Make each pick through the application and wait for the board to update.
- If a stale-state message appears, refresh and retry only after checking the current board.
- If Realtime shows **Refresh**, use manual refresh. Do not duplicate an action just because another screen is delayed.
- Pause before resolving disputes or using recovery controls.
- Use **Undo last pick** only after verifying the most recent pick is the one to reverse.
- Use **Set turn** or **Skip team** only under the event's agreed rules and while paused when the UI requires it.
- Keep the backup commissioner logged in, but avoid simultaneous control actions.
- Never use **Reset draft** during a live event unless the entire draft is intentionally being discarded.

## Incident responses

### Discord login fails

1. Keep already authenticated commissioner sessions open.
2. Check whether the error is at Discord -> Supabase or Supabase -> Next.js using [Discord OAuth](discord-oauth.md).
3. Verify the login origin matches an allowed Supabase redirect URL.
4. Do not rotate credentials mid-draft unless authentication is unusable and the new configuration can be verified.

### WOM is unavailable or rate-limited

Use the stored roster snapshot. Do not refresh repeatedly. WOM is not required for picks after the roster has been imported.

### Realtime is unavailable

Use manual browser refresh after every action. Designate one commissioner to announce when the database-backed board has updated.

### Supabase is unavailable or paused

Stop the draft. Do not maintain a competing offline pick sequence. Wake or recover the project, reconcile all clients to the same board, and resume only after reads and writes are verified.

### Incorrect pick

Pause, confirm the last recorded pick, undo it, verify the member returned to the pool and the expected team is active, then resume.

### Frontend deployment is broken

Promote or redeploy a known-good Vercel deployment. Recheck its environment variables and OAuth callback hostname before resuming.

## Completion

- [ ] Confirm every team has the expected roster size and the draft is marked completed.
- [ ] Download the CSV export.
- [ ] Copy every generated Discord roster message into the event channel; each generated chunk should be at most 2,000 characters.
- [ ] Save a post-draft database backup.
- [ ] Record any manual rulings or interruptions alongside the export.
- [ ] Leave the Supabase project active until exports and backups have been independently verified.
- [ ] Revoke temporary commissioner access by setting the relevant allowlist rows to `enabled = false`.
