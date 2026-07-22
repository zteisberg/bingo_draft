begin;

create extension if not exists pgtap with schema extensions;
set local search_path = extensions, public, private;

select plan(71);

create temporary table test_ids (
  key text primary key,
  id uuid not null
);
create temporary table test_values (
  key text primary key,
  value jsonb not null
);
grant select, insert, update on table test_ids, test_values to authenticated;

insert into auth.users (
  id, aud, role, email, raw_app_meta_data, raw_user_meta_data, created_at, updated_at
)
values
  ('10000000-0000-0000-0000-000000000001', 'authenticated', 'authenticated', 'admin@example.test', '{}'::jsonb, '{}'::jsonb, now(), now()),
  ('10000000-0000-0000-0000-000000000002', 'authenticated', 'authenticated', 'captain-one@example.test', '{}'::jsonb, '{}'::jsonb, now(), now()),
  ('10000000-0000-0000-0000-000000000003', 'authenticated', 'authenticated', 'captain-two@example.test', '{}'::jsonb, '{}'::jsonb, now(), now()),
  ('10000000-0000-0000-0000-000000000004', 'authenticated', 'authenticated', 'outsider@example.test', '{}'::jsonb, '{}'::jsonb, now(), now());

insert into auth.identities (
  provider_id, user_id, identity_data, provider, created_at, updated_at
)
values
  ('discord-admin', '10000000-0000-0000-0000-000000000001', '{"sub":"discord-admin","user_name":"commissioner","global_name":"Commissioner"}'::jsonb, 'discord', now(), now()),
  ('discord-captain-one', '10000000-0000-0000-0000-000000000002', '{"sub":"discord-captain-one","user_name":"captain_one","global_name":"Captain One"}'::jsonb, 'discord', now(), now()),
  ('discord-captain-two', '10000000-0000-0000-0000-000000000003', '{"sub":"discord-captain-two","user_name":"captain_two","global_name":"Captain Two"}'::jsonb, 'discord', now(), now()),
  ('discord-outsider', '10000000-0000-0000-0000-000000000004', '{"sub":"discord-outsider","user_name":"outsider","global_name":"Outsider"}'::jsonb, 'discord', now(), now());

insert into private.admin_discord_allowlist (discord_user_id, note)
values ('discord-admin', 'pgTAP commissioner');

insert into test_values (key, value)
values
  ('members', '[
    {"wom_player_id":101,"username":"captain_one_rs","display_name":"Captain One RS","normalized_name":"captain one rs","clan_rank":"owner"},
    {"wom_player_id":102,"username":"captain_two_rs","display_name":"Captain Two RS","normalized_name":"captain two rs","clan_rank":"deputy_owner"},
    {"wom_player_id":103,"username":"member_three","display_name":"Member Three","normalized_name":"member three","clan_rank":"general"},
    {"wom_player_id":104,"username":"member_four","display_name":"Member Four","normalized_name":"member four","clan_rank":"general"},
    {"wom_player_id":105,"username":"member_five","display_name":"Member Five","normalized_name":"member five","clan_rank":"general"},
    {"wom_player_id":106,"username":"member_six","display_name":"Member Six","normalized_name":"member six","clan_rank":"general"},
    {"wom_player_id":107,"username":"member_seven","display_name":"Member Seven","normalized_name":"member seven","clan_rank":"general"},
    {"wom_player_id":108,"username":"member_eight","display_name":"Member Eight","normalized_name":"member eight","clan_rank":"general"}
  ]'::jsonb),
  ('stale_members', '[
    {"wom_player_id":999,"username":"stale_replacement","display_name":"Stale Replacement","normalized_name":"stale replacement","clan_rank":"general"}
  ]'::jsonb);

set local role authenticated;
set local "request.jwt.claim.role" = 'authenticated';
set local "request.jwt.claim.sub" = '10000000-0000-0000-0000-000000000001';

select is(public.is_current_user_admin(), true, 'allowlisted Discord identity is an admin before profile sync');
select throws_ok(
  $$select public.create_draft('Unsynced', 'unsynced', 42, 'Bingo Clan', 2, 3)$$,
  'P0001', 'profile_not_synced',
  'admin mutations require a synced profile'
);
select lives_ok('select public.sync_my_profile()', 'admin can sync a Discord profile');
select ok(
  exists (
    select 1 from public.profiles
    where user_id = '10000000-0000-0000-0000-000000000001'
      and discord_user_id = 'discord-admin'
      and discord_username = 'commissioner'
      and discord_global_name = 'Commissioner'
  ),
  'profile sync copies Discord identity fields'
);

set local "request.jwt.claim.sub" = '10000000-0000-0000-0000-000000000002';
select lives_ok('select public.sync_my_profile()', 'first captain can sync a Discord profile');
set local "request.jwt.claim.sub" = '10000000-0000-0000-0000-000000000003';
select lives_ok('select public.sync_my_profile()', 'second captain can sync a Discord profile');
set local "request.jwt.claim.sub" = '10000000-0000-0000-0000-000000000004';
select lives_ok('select public.sync_my_profile()', 'non-admin user can sync a Discord profile');
select is(public.is_current_user_admin(), false, 'unallowlisted Discord identity is not an admin');
select throws_ok(
  $$select public.create_draft('Forbidden', 'forbidden', 42, 'Bingo Clan', 2, 3)$$,
  '42501', 'not_authorized',
  'non-admin cannot create a draft'
);

set local "request.jwt.claim.sub" = '10000000-0000-0000-0000-000000000001';
select lives_ok(
  $$insert into test_ids (key, id)
    select 'draft', (public.create_draft('RPC Engine Test', 'rpc-engine-test', 42, 'Bingo Clan', 2, 3) ->> 'id')::uuid$$,
  'admin can create a draft through the RPC'
);
select ok(
  exists (
    select 1 from public.drafts
    where id = (select id from test_ids where key = 'draft')
      and status = 'setup' and state_version = 0 and next_pick_number = 1
  ),
  'new draft starts in setup at version zero'
);
select is(
  (select count(*)::integer from public.teams where draft_id = (select id from test_ids where key = 'draft')),
  2,
  'draft creation creates the requested team slots'
);
select ok(
  exists (
    select 1 from public.draft_events
    where draft_id = (select id from test_ids where key = 'draft')
      and event_type = 'draft_created' and state_version = 0
      and actor_id = '10000000-0000-0000-0000-000000000001'
  ),
  'draft creation emits the version-zero event'
);

select lives_ok(
  format(
    $$select public.refresh_draft_roster(%L::uuid, 42, 'Bingo Clan',
      (select value from test_values where key = 'members'), 0)$$,
    (select id from test_ids where key = 'draft')
  ),
  'admin can refresh a setup roster at the expected version'
);
select ok(
  exists (
    select 1 from public.drafts
    where id = (select id from test_ids where key = 'draft')
      and state_version = 1 and snapshot_refreshed_at is not null
  ),
  'roster refresh advances the board to version one'
);
select is(
  (select count(*)::integer from public.draft_members
   where draft_id = (select id from test_ids where key = 'draft') and source_present and is_included),
  8,
  'roster refresh imports every available WOM member'
);
select ok(
  exists (
    select 1 from public.draft_events
    where draft_id = (select id from test_ids where key = 'draft')
      and event_type = 'roster_refreshed' and state_version = 1
      and data ->> 'source_member_count' = '8'
  ),
  'roster refresh emits its new state version and source count'
);
select throws_ok(
  format(
    $$select public.refresh_draft_roster(%L::uuid, 42, 'Stale Clan',
      (select value from test_values where key = 'stale_members'), 0)$$,
    (select id from test_ids where key = 'draft')
  ),
  '40001', 'stale_state',
  'a second roster refresh based on the stale version is rejected'
);
select is(
  (select state_version from public.drafts where id = (select id from test_ids where key = 'draft')),
  1::bigint,
  'stale roster refresh does not advance the version'
);
select ok(
  exists (
    select 1 from public.draft_members
    where draft_id = (select id from test_ids where key = 'draft')
      and wom_player_id = 101 and source_present
  )
  and not exists (
    select 1 from public.draft_members
    where draft_id = (select id from test_ids where key = 'draft') and wom_player_id = 999
  ),
  'stale roster refresh rolls back all snapshot replacement work'
);
select is(
  (select count(*)::integer from public.draft_events
   where draft_id = (select id from test_ids where key = 'draft') and event_type = 'roster_refreshed'),
  1,
  'stale roster refresh does not emit an event'
);

insert into test_ids (key, id)
select 'team-1', id from public.teams
where draft_id = (select id from test_ids where key = 'draft') and slot = 1
union all
select 'team-2', id from public.teams
where draft_id = (select id from test_ids where key = 'draft') and slot = 2
union all
select 'member-' || wom_player_id::text, id from public.draft_members
where draft_id = (select id from test_ids where key = 'draft');

select lives_ok(
  format(
    $$select public.set_members_included(%L::uuid, array[%L::uuid], false, 1)$$,
    (select id from test_ids where key = 'draft'),
    (select id from test_ids where key = 'member-108')
  ),
  'admin can exclude an available roster member'
);
select ok(
  exists (
    select 1 from public.drafts as d
    join public.draft_members as dm on dm.draft_id = d.id
    where d.id = (select id from test_ids where key = 'draft')
      and d.state_version = 2 and dm.id = (select id from test_ids where key = 'member-108')
      and not dm.is_included
  ),
  'member exclusion advances the version and removes availability'
);
select lives_ok(
  format(
    $$select public.assign_captain(%L::uuid, %L::uuid, %L::uuid, 2)$$,
    (select id from test_ids where key = 'team-1'),
    '10000000-0000-0000-0000-000000000002',
    (select id from test_ids where key = 'member-101')
  ),
  'admin can assign the first captain'
);
select throws_ok(
  format(
    $$select public.start_draft(%L::uuid, 3)$$,
    (select id from test_ids where key = 'draft')
  ),
  '55000', 'captains_incomplete',
  'draft cannot start until every team has a captain'
);
select is(
  (select state_version from public.drafts where id = (select id from test_ids where key = 'draft')),
  3::bigint,
  'failed start leaves the setup version unchanged'
);
select lives_ok(
  format(
    $$select public.assign_captain(%L::uuid, %L::uuid, %L::uuid, 3)$$,
    (select id from test_ids where key = 'team-2'),
    '10000000-0000-0000-0000-000000000003',
    (select id from test_ids where key = 'member-102')
  ),
  'admin can assign the second captain'
);
select is(
  (select count(*)::integer from public.teams
   where draft_id = (select id from test_ids where key = 'draft')
     and captain_user_id is not null and captain_member_id is not null),
  2,
  'both teams have linked Discord and WOM captains'
);
select lives_ok(
  format(
    $$select public.start_draft(%L::uuid, 4)$$,
    (select id from test_ids where key = 'draft')
  ),
  'admin can start a fully configured draft'
);
select ok(
  exists (
    select 1 from public.drafts
    where id = (select id from test_ids where key = 'draft')
      and status = 'live' and state_version = 5 and next_pick_number = 1
      and active_team_id = (select id from test_ids where key = 'team-1')
      and started_at is not null
  ),
  'start transitions setup to live on the first snake slot'
);
select ok(
  exists (
    select 1 from public.draft_events
    where draft_id = (select id from test_ids where key = 'draft')
      and event_type = 'draft_started' and state_version = 5
  ),
  'start emits the version-five lifecycle event'
);

set local "request.jwt.claim.sub" = '10000000-0000-0000-0000-000000000004';
select throws_ok(
  format(
    $$select public.make_pick(%L::uuid, %L::uuid, 5)$$,
    (select id from test_ids where key = 'draft'),
    (select id from test_ids where key = 'member-103')
  ),
  '42501', 'not_authorized',
  'non-admin non-captain cannot pick for the active team'
);
set local "request.jwt.claim.sub" = '10000000-0000-0000-0000-000000000003';
select throws_ok(
  format(
    $$select public.make_pick(%L::uuid, %L::uuid, 5)$$,
    (select id from test_ids where key = 'draft'),
    (select id from test_ids where key = 'member-103')
  ),
  '42501', 'not_authorized',
  'captain of an inactive team cannot make the active pick'
);
set local "request.jwt.claim.sub" = '10000000-0000-0000-0000-000000000002';
select throws_ok(
  format(
    $$select public.make_pick(%L::uuid, %L::uuid, 5)$$,
    (select id from test_ids where key = 'draft'),
    (select id from test_ids where key = 'member-102')
  ),
  '55000', 'member_unavailable',
  'captain WOM members cannot be drafted again'
);
select throws_ok(
  format(
    $$select public.make_pick(%L::uuid, %L::uuid, 5)$$,
    (select id from test_ids where key = 'draft'),
    (select id from test_ids where key = 'member-108')
  ),
  '55000', 'member_unavailable',
  'excluded WOM members cannot be drafted'
);
select lives_ok(
  format(
    $$select public.make_pick(%L::uuid, %L::uuid, 5)$$,
    (select id from test_ids where key = 'draft'),
    (select id from test_ids where key = 'member-103')
  ),
  'active captain can make an available pick'
);
select ok(
  exists (
    select 1 from public.picks
    where draft_id = (select id from test_ids where key = 'draft')
      and pick_number = 1 and team_id = (select id from test_ids where key = 'team-1')
      and member_id = (select id from test_ids where key = 'member-103')
      and made_by = '10000000-0000-0000-0000-000000000002'
      and voided_at is null
  ),
  'successful pick records team, member, actor, and pick number'
);
select ok(
  exists (
    select 1 from public.drafts
    where id = (select id from test_ids where key = 'draft')
      and state_version = 6 and next_pick_number = 2
      and active_team_id = (select id from test_ids where key = 'team-2')
  ),
  'first pick advances version and active snake team'
);
select ok(
  exists (
    select 1 from public.draft_events
    where draft_id = (select id from test_ids where key = 'draft')
      and event_type = 'pick_made' and state_version = 6
      and data ->> 'pick_number' = '1' and data ->> 'roster_position' = '2'
  ),
  'pick emits versioned event metadata'
);
set local "request.jwt.claim.sub" = '10000000-0000-0000-0000-000000000003';
select throws_ok(
  format(
    $$select public.make_pick(%L::uuid, %L::uuid, 5)$$,
    (select id from test_ids where key = 'draft'),
    (select id from test_ids where key = 'member-104')
  ),
  '40001', 'stale_state',
  'pick based on a stale board version is rejected'
);
select ok(
  (select state_version = 6 from public.drafts where id = (select id from test_ids where key = 'draft'))
  and not exists (
    select 1 from public.picks
    where draft_id = (select id from test_ids where key = 'draft')
      and member_id = (select id from test_ids where key = 'member-104')
  ),
  'stale pick rolls back without a row or version change'
);
select lives_ok(
  format(
    $$select public.make_pick(%L::uuid, %L::uuid, 6)$$,
    (select id from test_ids where key = 'draft'),
    (select id from test_ids where key = 'member-104')
  ),
  'second active captain can make the next available pick'
);
select ok(
  exists (
    select 1 from public.drafts
    where id = (select id from test_ids where key = 'draft')
      and state_version = 7 and next_pick_number = 3
      and active_team_id = (select id from test_ids where key = 'team-2')
  ),
  'snake reversal keeps team two active for pick three'
);

set local "request.jwt.claim.sub" = '10000000-0000-0000-0000-000000000001';
select lives_ok(
  format($$select public.pause_draft(%L::uuid, 7)$$, (select id from test_ids where key = 'draft')),
  'admin can pause a live draft'
);
select ok(
  exists (
    select 1 from public.drafts
    where id = (select id from test_ids where key = 'draft') and status = 'paused' and state_version = 8
  ),
  'pause transitions live to paused and advances the version'
);
select lives_ok(
  format(
    $$select public.set_active_team(%L::uuid, %L::uuid, 8)$$,
    (select id from test_ids where key = 'draft'),
    (select id from test_ids where key = 'team-1')
  ),
  'admin can override the active team while paused'
);
select ok(
  exists (
    select 1 from public.drafts
    where id = (select id from test_ids where key = 'draft')
      and state_version = 9 and active_team_id = (select id from test_ids where key = 'team-1')
  ),
  'active-team override advances the version without changing pick number'
);
select lives_ok(
  format($$select public.skip_active_team(%L::uuid, 9)$$, (select id from test_ids where key = 'draft')),
  'admin can skip the paused active team'
);
select ok(
  exists (
    select 1 from public.drafts
    where id = (select id from test_ids where key = 'draft')
      and state_version = 10 and next_pick_number = 4
      and active_team_id = (select id from test_ids where key = 'team-2')
  )
  and exists (
    select 1 from public.draft_events
    where draft_id = (select id from test_ids where key = 'draft')
      and event_type = 'active_team_skipped' and state_version = 10
  ),
  'skip advances pick number, selects another underfilled team, and emits an event'
);
select lives_ok(
  format($$select public.resume_draft(%L::uuid, 10)$$, (select id from test_ids where key = 'draft')),
  'admin can resume a paused draft'
);
select ok(
  exists (
    select 1 from public.drafts
    where id = (select id from test_ids where key = 'draft') and status = 'live' and state_version = 11
  ),
  'resume transitions paused back to live'
);

set local "request.jwt.claim.sub" = '10000000-0000-0000-0000-000000000003';
select lives_ok(
  format(
    $$select public.make_pick(%L::uuid, %L::uuid, 11)$$,
    (select id from test_ids where key = 'draft'),
    (select id from test_ids where key = 'member-105')
  ),
  'team two can fill its final non-captain roster slot'
);
select ok(
  exists (
    select 1 from public.drafts
    where id = (select id from test_ids where key = 'draft')
      and state_version = 12 and next_pick_number = 5
      and active_team_id = (select id from test_ids where key = 'team-1')
  ),
  'full team is skipped when advancing to the next underfilled team'
);

set local "request.jwt.claim.sub" = '10000000-0000-0000-0000-000000000001';
select lives_ok(
  format($$select public.pause_draft(%L::uuid, 12)$$, (select id from test_ids where key = 'draft')),
  'admin can pause before a manual active-team check'
);
select throws_ok(
  format(
    $$select public.set_active_team(%L::uuid, %L::uuid, 13)$$,
    (select id from test_ids where key = 'draft'),
    (select id from test_ids where key = 'team-2')
  ),
  '55000', 'team_roster_full',
  'manual active-team override rejects a full roster'
);
select ok(
  exists (
    select 1 from public.drafts
    where id = (select id from test_ids where key = 'draft')
      and status = 'paused' and state_version = 13
      and active_team_id = (select id from test_ids where key = 'team-1')
  ),
  'rejected full-team override leaves paused state unchanged'
);
select lives_ok(
  format($$select public.resume_draft(%L::uuid, 13)$$, (select id from test_ids where key = 'draft')),
  'admin can resume after the rejected override'
);

set local "request.jwt.claim.sub" = '10000000-0000-0000-0000-000000000002';
select lives_ok(
  format(
    $$select public.make_pick(%L::uuid, %L::uuid, 14)$$,
    (select id from test_ids where key = 'draft'),
    (select id from test_ids where key = 'member-106')
  ),
  'final required pick succeeds'
);
select ok(
  exists (
    select 1 from public.drafts
    where id = (select id from test_ids where key = 'draft')
      and status = 'completed' and state_version = 15 and active_team_id is null
      and next_pick_number = 6 and completed_at is not null
  ),
  'final required pick completes the draft'
);
select is(
  (select count(*)::integer from public.picks
   where draft_id = (select id from test_ids where key = 'draft') and voided_at is null),
  4,
  'completion counts exactly the required non-captain picks'
);
select ok(
  exists (
    select 1 from public.draft_events
    where draft_id = (select id from test_ids where key = 'draft')
      and event_type = 'pick_made' and state_version = 15 and data ->> 'pick_number' = '5'
  ),
  'completion is emitted with the final pick event version'
);

set local "request.jwt.claim.sub" = '10000000-0000-0000-0000-000000000001';
select throws_ok(
  format($$select public.reset_draft(%L::uuid, 15)$$, (select id from test_ids where key = 'draft')),
  '55000', 'draft_completed',
  'completed draft cannot be reset before an undo'
);
select is(
  (select state_version from public.drafts where id = (select id from test_ids where key = 'draft')),
  15::bigint,
  'rejected completed reset leaves version unchanged'
);
select lives_ok(
  format($$select public.undo_last_pick(%L::uuid, 15)$$, (select id from test_ids where key = 'draft')),
  'admin can undo the final pick from a completed draft'
);
select ok(
  exists (
    select 1 from public.drafts
    where id = (select id from test_ids where key = 'draft')
      and status = 'paused' and state_version = 16
      and active_team_id = (select id from test_ids where key = 'team-1')
      and next_pick_number = 5 and completed_at is null
  )
  and exists (
    select 1 from public.picks
    where draft_id = (select id from test_ids where key = 'draft')
      and member_id = (select id from test_ids where key = 'member-106')
      and void_reason = 'undo' and voided_at is not null
  ),
  'undo reopens the draft, restores the picking team, and voids the pick'
);
select ok(
  not exists (
    select 1 from public.picks
    where draft_id = (select id from test_ids where key = 'draft')
      and member_id = (select id from test_ids where key = 'member-106') and voided_at is null
  ),
  'undone member returns to the available live-pick pool'
);
select lives_ok(
  format($$select public.reset_draft(%L::uuid, 16)$$, (select id from test_ids where key = 'draft')),
  'admin can reset the reopened paused draft'
);
select ok(
  exists (
    select 1 from public.drafts
    where id = (select id from test_ids where key = 'draft')
      and status = 'setup' and state_version = 17 and active_team_id is null
      and next_pick_number = 1 and started_at is null and completed_at is null
  ),
  'reset returns lifecycle and turn state to setup'
);
select is(
  (select count(*)::integer from public.picks
   where draft_id = (select id from test_ids where key = 'draft') and voided_at is not null),
  4,
  'reset leaves every historical pick voided for auditability'
);
select ok(
  exists (
    select 1 from public.draft_events
    where draft_id = (select id from test_ids where key = 'draft')
      and event_type = 'draft_reset' and state_version = 17
      and data ->> 'voided_pick_count' = '3'
  ),
  'reset emits the number of picks it voided'
);
select ok(
  exists (
    select 1
    from public.draft_events
    where draft_id = (select id from test_ids where key = 'draft')
    having count(*) = 18
       and count(distinct state_version) = 18
       and min(state_version) = 0
       and max(state_version) = 17
  ),
  'successful mutations emit one event for every committed state version'
);

select * from finish();
rollback;
