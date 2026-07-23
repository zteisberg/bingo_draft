begin;

create extension if not exists pgtap with schema extensions;
set local search_path = extensions, public, private;

select plan(38);

select is(private.snake_team_slot(1, 4), 1, 'snake pick 1 is team slot 1');
select is(private.snake_team_slot(2, 4), 2, 'snake pick 2 is team slot 2');
select is(private.snake_team_slot(3, 4), 3, 'snake pick 3 is team slot 3');
select is(private.snake_team_slot(4, 4), 4, 'snake pick 4 is team slot 4');
select is(private.snake_team_slot(5, 4), 4, 'snake pick 5 reverses at slot 4');
select is(private.snake_team_slot(6, 4), 3, 'snake pick 6 is team slot 3');
select is(private.snake_team_slot(8, 4), 1, 'snake pick 8 is team slot 1');
select is(private.snake_team_slot(9, 4), 1, 'snake pick 9 starts forward again');
select is(private.snake_team_slot(12, 4), 4, 'snake pick 12 ends the third round');
select is(private.snake_team_slot(1, 1), 1, 'one-team helper is stable');
select is(private.snake_team_slot(5, 1), 1, 'one-team helper remains stable');
select is(private.snake_team_slot(0, 4), null::integer, 'invalid pick number returns null');
select is(private.snake_team_slot(1, 0), null::integer, 'invalid team count returns null');

select has_table('public', 'profiles', 'profiles table exists');
select has_table('public', 'drafts', 'drafts table exists');
select has_table('public', 'teams', 'teams table exists');
select has_table('public', 'draft_members', 'draft_members table exists');
select has_table('public', 'picks', 'picks table exists');
select has_table('public', 'draft_events', 'draft_events table exists');
select has_table('private', 'admin_discord_allowlist', 'private admin allowlist exists');

select ok(
  (select count(*) = 5 from information_schema.columns
   where table_schema = 'public' and table_name = 'profiles'
     and column_name = any(array[
       'user_id', 'discord_user_id', 'discord_username', 'discord_global_name', 'avatar_url'
     ])),
  'profiles exposes the application profile columns'
);
select ok(
  (select count(*) = 15 from information_schema.columns
   where table_schema = 'public' and table_name = 'drafts'
     and column_name = any(array[
       'id', 'slug', 'name', 'wom_group_id', 'wom_group_name', 'team_count',
       'status', 'active_team_id', 'next_pick_number', 'state_version',
       'snapshot_refreshed_at', 'started_at', 'completed_at', 'created_at', 'updated_at'
     ]))
  and not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'drafts' and column_name = 'roster_size'
  ),
  'drafts exposes the pool-driven columns without roster_size'
);
select ok(
  (select count(*) = 8 from information_schema.columns
   where table_schema = 'public' and table_name = 'teams'
     and column_name = any(array[
       'id', 'draft_id', 'slot', 'name', 'color', 'captain_user_id',
       'captain_member_id', 'updated_at'
     ])),
  'teams exposes slots and both captain references'
);
select ok(
  (select count(*) = 11 from information_schema.columns
   where table_schema = 'public' and table_name = 'draft_members'
     and column_name = any(array[
       'id', 'draft_id', 'wom_player_id', 'username', 'display_name', 'normalized_name',
       'clan_rank', 'source_present', 'is_included', 'imported_at', 'updated_at'
     ]))
  and not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'draft_members' and column_name = 'profile_id'
  ),
  'draft members store a WOM snapshot rather than profile references'
);
select ok(
  (select count(*) = 10 from information_schema.columns
   where table_schema = 'public' and table_name = 'picks'
     and column_name = any(array[
       'id', 'draft_id', 'pick_number', 'team_id', 'member_id', 'made_by',
       'made_at', 'voided_at', 'voided_by', 'void_reason'
     ])),
  'picks exposes numbered picks and audit fields'
);
select ok(
  (select enum_range(null::public.draft_status)::text = '{setup,live,paused,completed}'),
  'draft status values match the application contract'
);

select ok(
  (select bool_and(c.relrowsecurity)
   from pg_catalog.pg_class as c
   join pg_catalog.pg_namespace as n on n.oid = c.relnamespace
   where n.nspname = 'public'
     and c.relname = any(array['profiles', 'drafts', 'teams', 'draft_members', 'picks', 'draft_events'])),
  'RLS is enabled on every public application table'
);
select ok(
  not has_table_privilege('authenticated', 'public.drafts', 'INSERT')
  and not has_table_privilege('authenticated', 'public.drafts', 'UPDATE')
  and not has_table_privilege('authenticated', 'public.picks', 'INSERT')
  and not has_table_privilege('anon', 'public.drafts', 'INSERT'),
  'authenticated and anonymous users have no direct writes'
);
select ok(
  has_table_privilege('anon', 'public.drafts', 'SELECT')
  and has_table_privilege('anon', 'public.teams', 'SELECT')
  and has_table_privilege('anon', 'public.draft_members', 'SELECT')
  and has_table_privilege('anon', 'public.picks', 'SELECT')
  and has_table_privilege('anon', 'public.draft_events', 'SELECT')
  and not has_table_privilege('anon', 'public.profiles', 'SELECT'),
  'anonymous spectators can read draft state without reading Discord profiles'
);
select ok(
  to_regprocedure('public.create_draft(text,text,bigint,text,integer)') is not null
  and to_regprocedure('public.create_draft(text,text,bigint,text,integer,integer)') is null
  and to_regprocedure('public.refresh_draft_roster(uuid,bigint,text,jsonb,bigint)') is not null
  and to_regprocedure('public.refresh_draft_roster(uuid,bigint,text,jsonb)') is null
  and to_regprocedure('public.set_members_included(uuid,uuid[],boolean,bigint)') is not null
  and to_regprocedure('public.update_team(uuid,text,text,bigint)') is not null
  and to_regprocedure('public.assign_captain(uuid,uuid,uuid,bigint)') is not null
  and to_regprocedure('public.start_draft(uuid,bigint)') is not null
  and to_regprocedure('public.make_pick(uuid,uuid,bigint)') is not null
  and to_regprocedure('public.pause_draft(uuid,bigint)') is not null
  and to_regprocedure('public.resume_draft(uuid,bigint)') is not null
  and to_regprocedure('public.undo_last_pick(uuid,bigint)') is not null
  and to_regprocedure('public.set_active_team(uuid,uuid,bigint)') is not null
  and to_regprocedure('public.skip_active_team(uuid,bigint)') is not null
  and to_regprocedure('public.reset_draft(uuid,bigint)') is not null
  and to_regprocedure('public.delete_draft(uuid,bigint)') is not null,
  'application-facing RPC signatures exist exactly'
);
select ok(
  has_function_privilege('authenticated', 'public.is_current_user_admin()', 'EXECUTE')
  and has_function_privilege('authenticated', 'public.create_draft(text,text,bigint,text,integer)', 'EXECUTE')
  and has_function_privilege('authenticated', 'public.refresh_draft_roster(uuid,bigint,text,jsonb,bigint)', 'EXECUTE')
  and has_function_privilege('authenticated', 'public.make_pick(uuid,uuid,bigint)', 'EXECUTE')
  and has_function_privilege('authenticated', 'public.delete_draft(uuid,bigint)', 'EXECUTE'),
  'authenticated users can invoke approved RPCs'
);
select ok(
  not has_schema_privilege('authenticated', 'private', 'USAGE'),
  'authenticated users cannot access the private schema'
);
select ok(
  (select bool_and('search_path=""' = any(coalesce(p.proconfig, array[]::text[])))
   from pg_catalog.pg_proc as p
   join pg_catalog.pg_namespace as n on n.oid = p.pronamespace
   where p.prosecdef and n.nspname in ('public', 'private')),
  'every security-definer function has an empty search_path'
);
select ok(
  not exists (
    select 1 from pg_catalog.pg_publication where pubname = 'supabase_realtime'
  ) or exists (
    select 1 from pg_catalog.pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'draft_events'
  ),
  'draft events are published to Supabase Realtime when the publication exists'
);
select ok(
  to_regprocedure('private.next_underfilled_team(uuid,integer,uuid)') is null
  and to_regprocedure('private.team_for_pick(uuid,integer,integer)') is not null
  and to_regprocedure('private.next_distinct_snake_turn(uuid,integer,uuid)') is not null
  and to_regprocedure('private.draftable_members(uuid)') is not null
  and to_regprocedure('private.has_draftable_member(uuid)') is not null,
  'pool-driven turn and availability helpers replace roster-capacity scanning'
);
select ok(
  position('private.team_for_pick' in pg_get_functiondef(
    to_regprocedure('public.make_pick(uuid,uuid,bigint)')
  )) > 0
  and position('private.draftable_members' in pg_get_functiondef(
    to_regprocedure('public.make_pick(uuid,uuid,bigint)')
  )) > 0
  and position('private.next_distinct_snake_turn' in pg_get_functiondef(
    to_regprocedure('public.skip_active_team(uuid,bigint)')
  )) > 0,
  'pick completion and skipped turns are driven by the eligible pool and snake order'
);
select ok(
  position('team_roster_full' in pg_get_functiondef(
    to_regprocedure('public.set_active_team(uuid,uuid,bigint)')
  )) = 0
  and position('no_eligible_members' in pg_get_functiondef(
    to_regprocedure('public.set_active_team(uuid,uuid,bigint)')
  )) > 0,
  'active-team override requires an eligible pool without a roster-fullness gate'
);
select ok(
  (select column_default = 'false'
   from information_schema.columns
   where table_schema = 'public' and table_name = 'draft_members' and column_name = 'is_included')
  and position('delete from public.drafts' in pg_get_functiondef(
    to_regprocedure('public.delete_draft(uuid,bigint)')
  )) > 0,
  'new members default excluded and draft deletion uses the draft cascade root'
);

select * from finish();
rollback;
