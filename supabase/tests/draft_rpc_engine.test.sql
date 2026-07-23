begin;

create extension if not exists pgtap with schema extensions;
set local search_path = extensions, public, private;

select plan(74);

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
  ('initial_members', '[
    {"wom_player_id":101,"username":"captain_one_rs","display_name":"Captain One RS","normalized_name":"captain one rs","clan_rank":"owner"},
    {"wom_player_id":102,"username":"captain_two_rs","display_name":"Captain Two RS","normalized_name":"captain two rs","clan_rank":"deputy_owner"},
    {"wom_player_id":103,"username":"member_three","display_name":"Member Three","normalized_name":"member three","clan_rank":"general"},
    {"wom_player_id":104,"username":"member_four","display_name":"Member Four","normalized_name":"member four","clan_rank":"general"},
    {"wom_player_id":105,"username":"departing_member","display_name":"Departing Member","normalized_name":"departing member","clan_rank":"general"}
  ]'::jsonb),
  ('refreshed_members', '[
    {"wom_player_id":101,"username":"captain_one_renamed","display_name":"Captain One Renamed","normalized_name":"captain one renamed","clan_rank":"owner"},
    {"wom_player_id":102,"username":"captain_two_rs","display_name":"Captain Two RS","normalized_name":"captain two rs","clan_rank":"deputy_owner"},
    {"wom_player_id":103,"username":"member_three","display_name":"Member Three","normalized_name":"member three","clan_rank":"general"},
    {"wom_player_id":104,"username":"member_four","display_name":"Member Four","normalized_name":"member four","clan_rank":"general"},
    {"wom_player_id":106,"username":"new_member","display_name":"New Member","normalized_name":"new member","clan_rank":"general"}
  ]'::jsonb),
  ('single_pick_members', '[
    {"wom_player_id":201,"username":"single_captain_one","display_name":"Single Captain One","normalized_name":"single captain one","clan_rank":"owner"},
    {"wom_player_id":202,"username":"single_captain_two","display_name":"Single Captain Two","normalized_name":"single captain two","clan_rank":"deputy_owner"},
    {"wom_player_id":203,"username":"only_draftable","display_name":"Only Draftable","normalized_name":"only draftable","clan_rank":"general"}
  ]'::jsonb);

set local role authenticated;
set local "request.jwt.claim.role" = 'authenticated';
set local "request.jwt.claim.sub" = '10000000-0000-0000-0000-000000000001';

select is(public.is_current_user_admin(), true, 'allowlisted Discord identity is an admin before profile sync');
select throws_ok(
  $$select public.create_draft('Unsynced', 'unsynced', 42, 'Bingo Clan', 2)$$,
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
  $$select public.create_draft('Forbidden', 'forbidden', 42, 'Bingo Clan', 2)$$,
  '42501', 'not_authorized',
  'non-admin cannot create a draft'
);

set local "request.jwt.claim.sub" = '10000000-0000-0000-0000-000000000001';
select lives_ok(
  $$insert into test_ids (key, id)
    select 'draft', (public.create_draft('Pool Draft', 'pool-draft', 42, 'Bingo Clan', 2) ->> 'id')::uuid$$,
  'admin can create a draft with the five-argument RPC'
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
      and data = '{"slug":"pool-draft","team_count":2}'::jsonb
  ),
  'draft-created metadata no longer contains roster_size'
);

select lives_ok(
  format(
    $$select public.refresh_draft_roster(%L::uuid, 42, 'Bingo Clan',
      (select value from test_values where key = 'initial_members'), 0)$$,
    (select id from test_ids where key = 'draft')
  ),
  'admin can import the initial WOM roster'
);
select ok(
  exists (
    select 1 from public.drafts
    where id = (select id from test_ids where key = 'draft')
      and state_version = 1 and snapshot_refreshed_at is not null
  ),
  'roster import advances the draft to version one'
);
select is(
  (select count(*)::integer from public.draft_members
   where draft_id = (select id from test_ids where key = 'draft') and source_present),
  5,
  'roster import records every source member'
);
select is(
  (select count(*)::integer from public.draft_members
   where draft_id = (select id from test_ids where key = 'draft') and is_included),
  0,
  'imported members are excluded from the draft pool by default'
);
select ok(
  exists (
    select 1 from public.draft_events
    where draft_id = (select id from test_ids where key = 'draft')
      and event_type = 'roster_refreshed' and state_version = 1
      and data ->> 'source_member_count' = '5'
  ),
  'roster import emits its source count'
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
    $$select public.set_members_included(%L::uuid, array[%L::uuid, %L::uuid], true, 1)$$,
    (select id from test_ids where key = 'draft'),
    (select id from test_ids where key = 'member-101'),
    (select id from test_ids where key = 'member-102')
  ),
  'admin can explicitly include captain members'
);
select ok(
  (select state_version = 2 from public.drafts where id = (select id from test_ids where key = 'draft'))
  and (select count(*) = 2 from public.draft_members
       where draft_id = (select id from test_ids where key = 'draft') and is_included),
  'explicit inclusion advances the version and only changes requested members'
);
select lives_ok(
  format(
    $$select public.assign_captain(%L::uuid, %L::uuid, %L::uuid, 2)$$,
    (select id from test_ids where key = 'team-1'),
    '10000000-0000-0000-0000-000000000002',
    (select id from test_ids where key = 'member-101')
  ),
  'admin can assign the first included captain'
);
select lives_ok(
  format(
    $$select public.assign_captain(%L::uuid, %L::uuid, %L::uuid, 3)$$,
    (select id from test_ids where key = 'team-2'),
    '10000000-0000-0000-0000-000000000003',
    (select id from test_ids where key = 'member-102')
  ),
  'admin can assign the second included captain'
);
select throws_ok(
  format($$select public.start_draft(%L::uuid, 4)$$, (select id from test_ids where key = 'draft')),
  '55000', 'no_eligible_members',
  'draft cannot start without at least one non-captain draftable member'
);
select ok(
  exists (
    select 1 from public.drafts
    where id = (select id from test_ids where key = 'draft')
      and status = 'setup' and state_version = 4
  ),
  'failed start leaves setup state unchanged'
);

select lives_ok(
  format(
    $$select public.refresh_draft_roster(%L::uuid, 42, 'Bingo Clan Renamed',
      (select value from test_values where key = 'refreshed_members'), 4)$$,
    (select id from test_ids where key = 'draft')
  ),
  'admin can refresh the setup roster after selecting members'
);
select ok(
  exists (
    select 1 from public.drafts
    where id = (select id from test_ids where key = 'draft')
      and state_version = 5 and wom_group_name = 'Bingo Clan Renamed'
  ),
  'refresh advances the version and updates group metadata'
);
select ok(
  (select bool_and(is_included) from public.draft_members
   where draft_id = (select id from test_ids where key = 'draft') and wom_player_id in (101, 102))
  and exists (
    select 1 from public.draft_members
    where draft_id = (select id from test_ids where key = 'draft')
      and wom_player_id = 101 and username = 'captain_one_renamed'
  ),
  'refresh preserves inclusion while updating existing member details'
);
select ok(
  not exists (
    select 1 from public.draft_members
    where draft_id = (select id from test_ids where key = 'draft')
      and wom_player_id in (103, 104) and is_included
  ),
  'refresh preserves exclusion for existing source members'
);
select ok(
  exists (
    select 1 from public.draft_members
    where draft_id = (select id from test_ids where key = 'draft')
      and wom_player_id = 106 and source_present and not is_included
  ),
  'members first seen on refresh remain excluded by default'
);
select ok(
  exists (
    select 1 from public.draft_members
    where draft_id = (select id from test_ids where key = 'draft')
      and wom_player_id = 105 and not source_present and not is_included
  ),
  'members absent from the refreshed source remain stored but unavailable'
);
select is(
  (select count(*)::integer from public.teams
   where draft_id = (select id from test_ids where key = 'draft')
     and captain_user_id is not null and captain_member_id is not null),
  2,
  'refresh preserves captains whose included members remain in the source'
);

insert into test_ids (key, id)
select 'member-106', id from public.draft_members
where draft_id = (select id from test_ids where key = 'draft') and wom_player_id = 106;

select lives_ok(
  format(
    $$select public.set_members_included(%L::uuid, array[%L::uuid, %L::uuid, %L::uuid], true, 5)$$,
    (select id from test_ids where key = 'draft'),
    (select id from test_ids where key = 'member-103'),
    (select id from test_ids where key = 'member-104'),
    (select id from test_ids where key = 'member-106')
  ),
  'admin can explicitly add an uneven three-member draft pool'
);
select ok(
  (select state_version = 6 from public.drafts where id = (select id from test_ids where key = 'draft'))
  and (select count(*) = 3 from public.draft_members as dm
       where dm.draft_id = (select id from test_ids where key = 'draft')
         and dm.source_present and dm.is_included
         and not exists (
           select 1 from public.teams as t
           where t.draft_id = dm.draft_id and t.captain_member_id = dm.id
         )),
  'the draftable pool can be uneven across teams'
);
select lives_ok(
  format($$select public.start_draft(%L::uuid, 6)$$, (select id from test_ids where key = 'draft')),
  'admin can start with an uneven pool instead of fixed roster capacity'
);
select ok(
  exists (
    select 1 from public.drafts
    where id = (select id from test_ids where key = 'draft')
      and status = 'live' and state_version = 7 and next_pick_number = 1
      and active_team_id = (select id from test_ids where key = 'team-1')
  ),
  'start activates the first snake team'
);
select ok(
  exists (
    select 1 from public.draft_events
    where draft_id = (select id from test_ids where key = 'draft')
      and event_type = 'draft_started' and state_version = 7
  ),
  'start emits the versioned lifecycle event'
);

set local "request.jwt.claim.sub" = '10000000-0000-0000-0000-000000000004';
select throws_ok(
  format(
    $$select public.make_pick(%L::uuid, %L::uuid, 7)$$,
    (select id from test_ids where key = 'draft'),
    (select id from test_ids where key = 'member-103')
  ),
  '42501', 'not_authorized',
  'non-admin non-captain cannot pick for the active team'
);

set local "request.jwt.claim.sub" = '10000000-0000-0000-0000-000000000002';
select lives_ok(
  format(
    $$select public.make_pick(%L::uuid, %L::uuid, 7)$$,
    (select id from test_ids where key = 'draft'),
    (select id from test_ids where key = 'member-103')
  ),
  'first active captain can make the opening pick'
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
  'opening pick records its team, member, actor, and pick number'
);
select ok(
  exists (
    select 1 from public.drafts
    where id = (select id from test_ids where key = 'draft')
      and state_version = 8 and next_pick_number = 2
      and active_team_id = (select id from test_ids where key = 'team-2')
  ),
  'opening pick advances to team two'
);

set local "request.jwt.claim.sub" = '10000000-0000-0000-0000-000000000001';
select lives_ok(
  format($$select public.pause_draft(%L::uuid, 8)$$, (select id from test_ids where key = 'draft')),
  'admin can pause before the snake turnaround'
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
      and active_team_id = (select id from test_ids where key = 'team-1')
  )
  and exists (
    select 1 from public.draft_events
    where draft_id = (select id from test_ids where key = 'draft')
      and event_type = 'active_team_skipped' and state_version = 10
      and data ->> 'skipped_pick_number' = '2'
      and data ->> 'next_pick_number' = '4'
  ),
  'skip crosses the repeated team-two snake turnaround to the next distinct team'
);
select lives_ok(
  format(
    $$select public.set_active_team(%L::uuid, %L::uuid, 10)$$,
    (select id from test_ids where key = 'draft'),
    (select id from test_ids where key = 'team-2')
  ),
  'admin can set any paused team without a roster-fullness restriction'
);
select ok(
  exists (
    select 1 from public.drafts
    where id = (select id from test_ids where key = 'draft')
      and state_version = 11 and next_pick_number = 4
      and active_team_id = (select id from test_ids where key = 'team-2')
  ),
  'active-team override preserves the current pick number'
);
select lives_ok(
  format($$select public.resume_draft(%L::uuid, 11)$$, (select id from test_ids where key = 'draft')),
  'admin can resume after turn controls'
);

set local "request.jwt.claim.sub" = '10000000-0000-0000-0000-000000000003';
select lives_ok(
  format(
    $$select public.make_pick(%L::uuid, %L::uuid, 12)$$,
    (select id from test_ids where key = 'draft'),
    (select id from test_ids where key = 'member-104')
  ),
  'manually active team two can make pick four'
);
select ok(
  exists (
    select 1 from public.picks
    where draft_id = (select id from test_ids where key = 'draft')
      and pick_number = 4 and team_id = (select id from test_ids where key = 'team-2')
      and member_id = (select id from test_ids where key = 'member-104')
      and voided_at is null
  )
  and exists (
    select 1 from public.drafts
    where id = (select id from test_ids where key = 'draft')
      and state_version = 13 and next_pick_number = 5
      and active_team_id = (select id from test_ids where key = 'team-1')
  ),
  'pick four records the skipped numbering and resumes snake order'
);

set local "request.jwt.claim.sub" = '10000000-0000-0000-0000-000000000002';
select lives_ok(
  format(
    $$select public.make_pick(%L::uuid, %L::uuid, 13)$$,
    (select id from test_ids where key = 'draft'),
    (select id from test_ids where key = 'member-106')
  ),
  'team one can consume the final draftable member'
);
select ok(
  exists (
    select 1 from public.drafts
    where id = (select id from test_ids where key = 'draft')
      and status = 'completed' and state_version = 14
      and active_team_id is null and next_pick_number = 6 and completed_at is not null
  ),
  'exhausting the eligible pool completes the draft'
);
select ok(
  (select count(*) = 2 from public.picks
   where draft_id = (select id from test_ids where key = 'draft')
     and team_id = (select id from test_ids where key = 'team-1') and voided_at is null)
  and (select count(*) = 1 from public.picks
       where draft_id = (select id from test_ids where key = 'draft')
         and team_id = (select id from test_ids where key = 'team-2') and voided_at is null),
  'pool exhaustion permits uneven final team sizes'
);
select ok(
  exists (
    select 1 from public.draft_events
    where draft_id = (select id from test_ids where key = 'draft')
      and event_type = 'pick_made' and state_version = 14
      and data ->> 'pick_number' = '5'
  ),
  'pool-exhausting pick emits the completion version'
);

set local "request.jwt.claim.sub" = '10000000-0000-0000-0000-000000000001';
select lives_ok(
  format($$select public.undo_last_pick(%L::uuid, 14)$$, (select id from test_ids where key = 'draft')),
  'admin can undo the final pick from a completed draft'
);
select ok(
  exists (
    select 1 from public.drafts
    where id = (select id from test_ids where key = 'draft')
      and status = 'paused' and state_version = 15
      and active_team_id = (select id from test_ids where key = 'team-1')
      and next_pick_number = 5 and completed_at is null
  )
  and exists (
    select 1 from public.picks
    where draft_id = (select id from test_ids where key = 'draft')
      and member_id = (select id from test_ids where key = 'member-106')
      and void_reason = 'undo' and voided_at is not null
  ),
  'final-pick undo reopens paused state and returns the member to the pool'
);
select lives_ok(
  format($$select public.resume_draft(%L::uuid, 15)$$, (select id from test_ids where key = 'draft')),
  'admin can resume after undoing the pool-exhausting pick'
);

set local "request.jwt.claim.sub" = '10000000-0000-0000-0000-000000000002';
select lives_ok(
  format(
    $$select public.make_pick(%L::uuid, %L::uuid, 16)$$,
    (select id from test_ids where key = 'draft'),
    (select id from test_ids where key = 'member-106')
  ),
  'restored active captain can draft the returned final member again'
);
select ok(
  exists (
    select 1 from public.drafts
    where id = (select id from test_ids where key = 'draft')
      and status = 'completed' and state_version = 17 and completed_at is not null
  )
  and (select count(*) = 1 from public.picks
       where draft_id = (select id from test_ids where key = 'draft')
         and member_id = (select id from test_ids where key = 'member-106') and voided_at is null)
  and (select count(*) = 1 from public.picks
       where draft_id = (select id from test_ids where key = 'draft')
         and member_id = (select id from test_ids where key = 'member-106') and voided_at is not null),
  'replayed final pick completes with one live and one audited voided row'
);

set local "request.jwt.claim.sub" = '10000000-0000-0000-0000-000000000001';
select lives_ok(
  $$insert into test_ids (key, id)
    select 'single-draft',
      (public.create_draft('Single Pick Draft', 'single-pick-draft', 84, 'Small Clan', 2) ->> 'id')::uuid$$,
  'admin can create a second draft for the one-member boundary'
);
select lives_ok(
  format(
    $$select public.refresh_draft_roster(%L::uuid, 84, 'Small Clan',
      (select value from test_values where key = 'single_pick_members'), 0)$$,
    (select id from test_ids where key = 'single-draft')
  ),
  'single-pick draft can import its source roster'
);

insert into test_ids (key, id)
select 'single-team-1', id from public.teams
where draft_id = (select id from test_ids where key = 'single-draft') and slot = 1
union all
select 'single-team-2', id from public.teams
where draft_id = (select id from test_ids where key = 'single-draft') and slot = 2
union all
select 'single-member-' || wom_player_id::text, id from public.draft_members
where draft_id = (select id from test_ids where key = 'single-draft');

select lives_ok(
  format(
    $$select public.set_members_included(%L::uuid, array[%L::uuid, %L::uuid, %L::uuid], true, 1)$$,
    (select id from test_ids where key = 'single-draft'),
    (select id from test_ids where key = 'single-member-201'),
    (select id from test_ids where key = 'single-member-202'),
    (select id from test_ids where key = 'single-member-203')
  ),
  'admin can explicitly include both captains and the only draftable member'
);
select lives_ok(
  format(
    $$select public.assign_captain(%L::uuid, %L::uuid, %L::uuid, 2)$$,
    (select id from test_ids where key = 'single-team-1'),
    '10000000-0000-0000-0000-000000000002',
    (select id from test_ids where key = 'single-member-201')
  ),
  'single-pick draft can assign its first captain'
);
select lives_ok(
  format(
    $$select public.assign_captain(%L::uuid, %L::uuid, %L::uuid, 3)$$,
    (select id from test_ids where key = 'single-team-2'),
    '10000000-0000-0000-0000-000000000003',
    (select id from test_ids where key = 'single-member-202')
  ),
  'single-pick draft can assign its second captain'
);
select ok(
  (select count(*) = 1 from public.draft_members as dm
   where dm.draft_id = (select id from test_ids where key = 'single-draft')
     and dm.source_present and dm.is_included
     and not exists (
       select 1 from public.teams as t
       where t.draft_id = dm.draft_id and t.captain_member_id = dm.id
     ))
  and (select team_count = 2 from public.drafts where id = (select id from test_ids where key = 'single-draft')),
  'the available pool may contain fewer members than teams'
);
select lives_ok(
  format($$select public.start_draft(%L::uuid, 4)$$, (select id from test_ids where key = 'single-draft')),
  'draft starts with exactly one draftable member'
);
select ok(
  exists (
    select 1 from public.drafts
    where id = (select id from test_ids where key = 'single-draft')
      and status = 'live' and state_version = 5
      and active_team_id = (select id from test_ids where key = 'single-team-1')
  ),
  'one-member pool starts live rather than requiring equal team capacity'
);
select lives_ok(
  format(
    $$select public.make_pick(%L::uuid, %L::uuid, 5)$$,
    (select id from test_ids where key = 'single-draft'),
    (select id from test_ids where key = 'single-member-203')
  ),
  'admin can make the only available pick'
);
select ok(
  exists (
    select 1 from public.drafts
    where id = (select id from test_ids where key = 'single-draft')
      and status = 'completed' and state_version = 6
      and active_team_id is null and next_pick_number = 2
  )
  and (select count(*) = 1 from public.picks
       where draft_id = (select id from test_ids where key = 'single-draft') and voided_at is null),
  'single pick exhausts the smaller pool and completes the draft'
);

set local "request.jwt.claim.sub" = '10000000-0000-0000-0000-000000000004';
select throws_ok(
  format($$select public.delete_draft(%L::uuid, 17)$$, (select id from test_ids where key = 'draft')),
  '42501', 'not_authorized',
  'non-admin cannot delete a draft'
);
select ok(
  exists (select 1 from public.drafts where id = (select id from test_ids where key = 'draft')),
  'rejected non-admin deletion leaves the draft intact'
);

set local "request.jwt.claim.sub" = '10000000-0000-0000-0000-000000000001';
select throws_ok(
  format($$select public.delete_draft(%L::uuid, 16)$$, (select id from test_ids where key = 'draft')),
  '40001', 'stale_state',
  'admin deletion rejects a stale expected version'
);
select ok(
  exists (select 1 from public.drafts where id = (select id from test_ids where key = 'draft')),
  'stale deletion leaves the draft and children intact'
);
select lives_ok(
  format(
    $$insert into test_values (key, value)
      select 'delete-result', public.delete_draft(%L::uuid, 17)$$,
    (select id from test_ids where key = 'draft')
  ),
  'admin can delete a draft at the current version'
);
select ok(
  (select value ->> 'id' = (select id::text from test_ids where key = 'draft')
          and value ->> 'deleted' = 'true'
          and value ->> 'deleted_by' = '10000000-0000-0000-0000-000000000001'
   from test_values where key = 'delete-result'),
  'delete RPC returns the deleted draft and admin identity'
);
select ok(
  not exists (select 1 from public.drafts where id = (select id from test_ids where key = 'draft'))
  and not exists (select 1 from public.teams where draft_id = (select id from test_ids where key = 'draft'))
  and not exists (select 1 from public.draft_members where draft_id = (select id from test_ids where key = 'draft'))
  and not exists (select 1 from public.picks where draft_id = (select id from test_ids where key = 'draft'))
  and not exists (select 1 from public.draft_events where draft_id = (select id from test_ids where key = 'draft')),
  'draft deletion cascades through teams, members, picks, and events'
);

select * from finish();
rollback;
