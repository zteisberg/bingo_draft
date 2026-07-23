begin;

revoke execute on function public.create_draft(text, text, bigint, text, integer, integer) from authenticated;
drop function public.create_draft(text, text, bigint, text, integer, integer);
drop function private.next_underfilled_team(uuid, integer, uuid);

alter table public.drafts drop constraint drafts_roster_size_range;
alter table public.drafts drop column roster_size;
alter table public.draft_members alter column is_included set default false;

create function private.team_for_pick(
  p_draft_id uuid,
  p_pick_number integer,
  p_team_count integer
)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select t.id
  from public.teams as t
  where t.draft_id = $1
    and t.slot = private.snake_team_slot($2, $3);
$$;

create function private.next_distinct_snake_turn(
  p_draft_id uuid,
  p_start_pick_number integer,
  p_excluded_team_id uuid
)
returns table(team_id uuid, pick_number integer)
language sql
stable
security definer
set search_path = ''
as $$
  select t.id, $2 + candidate.step_number
  from public.drafts as d
  cross join lateral pg_catalog.generate_series(0, (d.team_count * 2) - 1) as candidate(step_number)
  join public.teams as t
    on t.draft_id = d.id
   and t.slot = private.snake_team_slot($2 + candidate.step_number, d.team_count)
  where d.id = $1 and t.id <> $3
  order by candidate.step_number
  limit 1;
$$;

create function private.draftable_members(p_draft_id uuid)
returns setof public.draft_members
language sql
stable
security definer
set search_path = ''
as $$
  select dm.*
  from public.draft_members as dm
  where dm.draft_id = $1
    and dm.source_present
    and dm.is_included
    and not exists (
      select 1
      from public.teams as t
      where t.draft_id = $1 and t.captain_member_id = dm.id
    )
    and not exists (
      select 1
      from public.picks as p
      where p.draft_id = $1 and p.member_id = dm.id and p.voided_at is null
    );
$$;

create function private.has_draftable_member(p_draft_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from private.draftable_members($1));
$$;

revoke all on function private.team_for_pick(uuid, integer, integer) from public, anon, authenticated;
revoke all on function private.next_distinct_snake_turn(uuid, integer, uuid) from public, anon, authenticated;
revoke all on function private.draftable_members(uuid) from public, anon, authenticated;
revoke all on function private.has_draftable_member(uuid) from public, anon, authenticated;

create function public.create_draft(
  p_name text,
  p_slug text,
  p_wom_group_id bigint,
  p_wom_group_name text,
  p_team_count integer
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := private.require_admin();
  v_draft_id uuid;
  v_slot integer;
begin
  if p_name is null or btrim(p_name) = '' or char_length(btrim(p_name)) > 120 then
    raise exception using errcode = '22023', message = 'invalid_draft_name';
  end if;
  if p_slug is null or p_slug !~ '^[a-z0-9]+(-[a-z0-9]+)*$' or char_length(p_slug) > 100 then
    raise exception using errcode = '22023', message = 'invalid_slug';
  end if;
  if p_wom_group_id is null or p_wom_group_id <= 0 or nullif(btrim(p_wom_group_name), '') is null then
    raise exception using errcode = '22023', message = 'invalid_wom_group';
  end if;
  if p_team_count is null or p_team_count not between 2 and 16 then
    raise exception using errcode = '22023', message = 'invalid_team_count';
  end if;

  insert into public.drafts (slug, name, wom_group_id, wom_group_name, team_count, created_by)
  values (p_slug, btrim(p_name), p_wom_group_id, btrim(p_wom_group_name), p_team_count, v_actor)
  returning id into v_draft_id;

  for v_slot in 1..p_team_count loop
    insert into public.teams (draft_id, slot, name)
    values (v_draft_id, v_slot, format('Team %s', v_slot));
  end loop;

  perform private.append_event(
    v_draft_id,
    'draft_created',
    0,
    v_actor,
    jsonb_build_object('slug', p_slug, 'team_count', p_team_count)
  );

  return jsonb_build_object('id', v_draft_id, 'slug', p_slug, 'state_version', 0);
end;
$$;

create or replace function public.refresh_draft_roster(
  p_draft_id uuid,
  p_group_id bigint,
  p_group_name text,
  p_members jsonb,
  p_expected_version bigint
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := private.require_admin();
  v_draft public.drafts;
  v_version bigint;
  v_count integer;
begin
  v_draft := private.lock_draft(p_draft_id, p_expected_version);
  if v_draft.status <> 'setup' then
    raise exception using errcode = '55000', message = 'draft_not_setup';
  end if;
  if p_group_id is null or p_group_id <> v_draft.wom_group_id then
    raise exception using errcode = '22023', message = 'wom_group_mismatch';
  end if;
  if nullif(btrim(p_group_name), '') is null then
    raise exception using errcode = '22023', message = 'invalid_wom_group';
  end if;
  if p_members is null or jsonb_typeof(p_members) <> 'array' then
    raise exception using errcode = '22023', message = 'invalid_member_snapshot';
  end if;
  if exists (
    select 1
    from jsonb_to_recordset(p_members) as m(
      wom_player_id bigint,
      username text,
      display_name text,
      normalized_name text,
      clan_rank text
    )
    where m.wom_player_id is null or m.wom_player_id <= 0
       or nullif(btrim(m.username), '') is null
       or nullif(btrim(m.display_name), '') is null
       or nullif(btrim(m.normalized_name), '') is null
       or nullif(btrim(m.clan_rank), '') is null
  ) then
    raise exception using errcode = '22023', message = 'invalid_member_snapshot';
  end if;
  if (
    select count(*) <> count(distinct m.wom_player_id)
    from jsonb_to_recordset(p_members) as m(wom_player_id bigint)
  ) then
    raise exception using errcode = '22023', message = 'duplicate_wom_player';
  end if;

  update public.draft_members
  set source_present = false, updated_at = now()
  where draft_id = p_draft_id;

  insert into public.draft_members (
    draft_id,
    wom_player_id,
    username,
    display_name,
    normalized_name,
    clan_rank,
    source_present,
    is_included,
    imported_at,
    updated_at
  )
  select
    p_draft_id,
    m.wom_player_id,
    btrim(m.username),
    btrim(m.display_name),
    btrim(m.normalized_name),
    btrim(m.clan_rank),
    true,
    false,
    now(),
    now()
  from jsonb_to_recordset(p_members) as m(
    wom_player_id bigint,
    username text,
    display_name text,
    normalized_name text,
    clan_rank text
  )
  on conflict (draft_id, wom_player_id) do update set
    username = excluded.username,
    display_name = excluded.display_name,
    normalized_name = excluded.normalized_name,
    clan_rank = excluded.clan_rank,
    source_present = true,
    updated_at = now();
  get diagnostics v_count = row_count;

  update public.teams as t
  set captain_user_id = null, captain_member_id = null, updated_at = now()
  where t.draft_id = p_draft_id
    and t.captain_member_id is not null
    and not exists (
      select 1
      from public.draft_members as dm
      where dm.id = t.captain_member_id
        and dm.source_present
        and dm.is_included
    );

  update public.drafts
  set wom_group_name = btrim(p_group_name),
      snapshot_refreshed_at = now(),
      state_version = state_version + 1,
      updated_at = now()
  where id = p_draft_id
  returning state_version into v_version;

  perform private.append_event(
    p_draft_id,
    'roster_refreshed',
    v_version,
    v_actor,
    jsonb_build_object(
      'group_id', p_group_id,
      'source_member_count', jsonb_array_length(p_members),
      'upserted_count', v_count
    )
  );

  return private.snapshot(p_draft_id);
end;
$$;

create or replace function public.start_draft(p_draft_id uuid, p_expected_version bigint)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := private.require_admin();
  v_draft public.drafts;
  v_active_team uuid;
  v_version bigint;
  v_captains integer;
begin
  v_draft := private.lock_draft(p_draft_id, p_expected_version);
  if v_draft.status <> 'setup' then
    raise exception using errcode = '55000', message = 'draft_not_setup';
  end if;
  if v_draft.snapshot_refreshed_at is null then
    raise exception using errcode = '55000', message = 'roster_not_imported';
  end if;

  select count(*) into v_captains
  from public.teams
  where draft_id = p_draft_id
    and captain_user_id is not null
    and captain_member_id is not null;
  if v_captains <> v_draft.team_count then
    raise exception using errcode = '55000', message = 'captains_incomplete';
  end if;
  if not private.has_draftable_member(p_draft_id) then
    raise exception using errcode = '55000', message = 'no_eligible_members';
  end if;

  v_active_team := private.team_for_pick(p_draft_id, 1, v_draft.team_count);
  update public.drafts
  set status = 'live',
      active_team_id = v_active_team,
      next_pick_number = 1,
      started_at = now(),
      completed_at = null,
      state_version = state_version + 1,
      updated_at = now()
  where id = p_draft_id
  returning state_version into v_version;

  perform private.append_event(
    p_draft_id,
    'draft_started',
    v_version,
    v_actor,
    jsonb_build_object('active_team_id', v_active_team, 'captains_roster_position', 1)
  );

  return private.snapshot(p_draft_id);
end;
$$;

create or replace function public.make_pick(
  p_draft_id uuid,
  p_member_id uuid,
  p_expected_version bigint
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := private.require_user();
  v_draft public.drafts;
  v_team public.teams;
  v_pick_id uuid;
  v_next_team uuid;
  v_version bigint;
  v_team_pick_count integer;
begin
  if not exists (select 1 from public.profiles where user_id = v_actor) then
    raise exception using errcode = 'P0001', message = 'profile_not_synced';
  end if;

  v_draft := private.lock_draft(p_draft_id, p_expected_version);
  if v_draft.status <> 'live' then
    raise exception using errcode = '55000', message = 'draft_not_live';
  end if;

  select t.* into v_team
  from public.teams as t
  where t.id = v_draft.active_team_id and t.draft_id = p_draft_id
  for update;
  if not found then
    raise exception using errcode = '55000', message = 'active_team_missing';
  end if;
  if not private.user_is_admin(v_actor) and v_team.captain_user_id <> v_actor then
    raise exception using errcode = '42501', message = 'not_authorized';
  end if;

  perform 1
  from public.draft_members as dm
  where dm.id = p_member_id and dm.draft_id = p_draft_id
  for update;
  if not exists (
    select 1
    from private.draftable_members(p_draft_id) as dm
    where dm.id = p_member_id
  ) then
    raise exception using errcode = '55000', message = 'member_unavailable';
  end if;

  select count(*) into v_team_pick_count
  from public.picks
  where draft_id = p_draft_id and team_id = v_team.id and voided_at is null;

  insert into public.picks (draft_id, pick_number, team_id, member_id, made_by)
  values (p_draft_id, v_draft.next_pick_number, v_team.id, p_member_id, v_actor)
  returning id into v_pick_id;

  if not private.has_draftable_member(p_draft_id) then
    update public.drafts
    set status = 'completed',
        active_team_id = null,
        next_pick_number = next_pick_number + 1,
        completed_at = now(),
        state_version = state_version + 1,
        updated_at = now()
    where id = p_draft_id
    returning state_version into v_version;
  else
    v_next_team := private.team_for_pick(
      p_draft_id,
      v_draft.next_pick_number + 1,
      v_draft.team_count
    );
    if v_next_team is null then
      raise exception using errcode = '55000', message = 'active_team_missing';
    end if;
    update public.drafts
    set active_team_id = v_next_team,
        next_pick_number = next_pick_number + 1,
        state_version = state_version + 1,
        updated_at = now()
    where id = p_draft_id
    returning state_version into v_version;
  end if;

  perform private.append_event(
    p_draft_id,
    'pick_made',
    v_version,
    v_actor,
    jsonb_build_object(
      'pick_id', v_pick_id,
      'pick_number', v_draft.next_pick_number,
      'team_id', v_team.id,
      'member_id', p_member_id,
      'roster_position', v_team_pick_count + 2
    )
  );

  return private.snapshot(p_draft_id);
end;
$$;

create or replace function public.resume_draft(p_draft_id uuid, p_expected_version bigint)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := private.require_admin();
  v_draft public.drafts;
  v_version bigint;
begin
  v_draft := private.lock_draft(p_draft_id, p_expected_version);
  if v_draft.status <> 'paused' then
    raise exception using errcode = '55000', message = 'draft_not_paused';
  end if;
  if not private.has_draftable_member(p_draft_id) then
    raise exception using errcode = '55000', message = 'no_eligible_members';
  end if;

  update public.drafts
  set status = 'live', state_version = state_version + 1, updated_at = now()
  where id = p_draft_id
  returning state_version into v_version;

  perform private.append_event(p_draft_id, 'draft_resumed', v_version, v_actor);
  return private.snapshot(p_draft_id);
end;
$$;

create or replace function public.set_active_team(
  p_draft_id uuid,
  p_team_id uuid,
  p_expected_version bigint
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := private.require_admin();
  v_draft public.drafts;
  v_version bigint;
begin
  v_draft := private.lock_draft(p_draft_id, p_expected_version);
  if v_draft.status <> 'paused' then
    raise exception using errcode = '55000', message = 'draft_not_paused';
  end if;
  if not exists (
    select 1 from public.teams where id = p_team_id and draft_id = p_draft_id
  ) then
    raise exception using errcode = 'P0002', message = 'team_not_found';
  end if;
  if not private.has_draftable_member(p_draft_id) then
    raise exception using errcode = '55000', message = 'no_eligible_members';
  end if;

  update public.drafts
  set active_team_id = p_team_id,
      state_version = state_version + 1,
      updated_at = now()
  where id = p_draft_id
  returning state_version into v_version;

  perform private.append_event(
    p_draft_id,
    'active_team_set',
    v_version,
    v_actor,
    jsonb_build_object('team_id', p_team_id, 'pick_number', v_draft.next_pick_number)
  );

  return private.snapshot(p_draft_id);
end;
$$;

create or replace function public.skip_active_team(p_draft_id uuid, p_expected_version bigint)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := private.require_admin();
  v_draft public.drafts;
  v_next_team uuid;
  v_next_pick_number integer;
  v_version bigint;
begin
  v_draft := private.lock_draft(p_draft_id, p_expected_version);
  if v_draft.status <> 'paused' then
    raise exception using errcode = '55000', message = 'draft_not_paused';
  end if;
  if v_draft.active_team_id is null then
    raise exception using errcode = '55000', message = 'active_team_missing';
  end if;
  if not private.has_draftable_member(p_draft_id) then
    raise exception using errcode = '55000', message = 'no_eligible_members';
  end if;

  select turn.team_id, turn.pick_number
  into v_next_team, v_next_pick_number
  from private.next_distinct_snake_turn(
    p_draft_id,
    v_draft.next_pick_number + 1,
    v_draft.active_team_id
  ) as turn;
  if v_next_team is null then
    raise exception using errcode = '55000', message = 'active_team_missing';
  end if;

  update public.drafts
  set active_team_id = v_next_team,
      next_pick_number = v_next_pick_number,
      state_version = state_version + 1,
      updated_at = now()
  where id = p_draft_id
  returning state_version into v_version;

  perform private.append_event(
    p_draft_id,
    'active_team_skipped',
    v_version,
    v_actor,
    jsonb_build_object(
      'skipped_team_id', v_draft.active_team_id,
      'active_team_id', v_next_team,
      'skipped_pick_number', v_draft.next_pick_number,
      'next_pick_number', v_next_pick_number
    )
  );

  return private.snapshot(p_draft_id);
end;
$$;

create function public.delete_draft(p_draft_id uuid, p_expected_version bigint)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := private.require_admin();
  v_draft public.drafts;
begin
  v_draft := private.lock_draft(p_draft_id, p_expected_version);

  set constraints drafts_active_team_same_draft_fkey deferred;
  set constraints teams_captain_member_same_draft_fkey deferred;
  delete from public.drafts where id = p_draft_id;

  return jsonb_build_object('id', p_draft_id, 'deleted', true, 'deleted_by', v_actor);
end;
$$;

revoke all on function public.create_draft(text, text, bigint, text, integer) from public, anon;
revoke all on function public.delete_draft(uuid, bigint) from public, anon;
grant execute on function public.create_draft(text, text, bigint, text, integer) to authenticated;
grant execute on function public.delete_draft(uuid, bigint) to authenticated;

commit;
