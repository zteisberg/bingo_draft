begin;

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create type public.draft_status as enum ('setup', 'live', 'paused', 'completed');

create table private.admin_discord_allowlist (
  discord_user_id text primary key,
  note text,
  enabled boolean not null default true,
  created_at timestamptz not null default now(),
  constraint admin_discord_allowlist_id_not_blank check (btrim(discord_user_id) <> '')
);

create table public.profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  discord_user_id text not null unique,
  discord_username text not null,
  discord_global_name text,
  avatar_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint profiles_discord_id_not_blank check (btrim(discord_user_id) <> ''),
  constraint profiles_username_not_blank check (btrim(discord_username) <> ''),
  constraint profiles_username_length check (char_length(discord_username) <= 100),
  constraint profiles_global_name_length check (discord_global_name is null or char_length(discord_global_name) <= 100)
);

create table public.drafts (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  wom_group_id bigint not null,
  wom_group_name text not null,
  team_count integer not null,
  roster_size integer not null,
  status public.draft_status not null default 'setup',
  active_team_id uuid,
  next_pick_number integer not null default 1,
  state_version bigint not null default 0,
  snapshot_refreshed_at timestamptz,
  started_at timestamptz,
  completed_at timestamptz,
  created_by uuid not null references public.profiles(user_id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint drafts_slug_format check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  constraint drafts_slug_length check (char_length(slug) <= 100),
  constraint drafts_name_not_blank check (btrim(name) <> ''),
  constraint drafts_name_length check (char_length(name) <= 120),
  constraint drafts_group_id_positive check (wom_group_id > 0),
  constraint drafts_group_name_not_blank check (btrim(wom_group_name) <> ''),
  constraint drafts_team_count_range check (team_count between 2 and 16),
  constraint drafts_roster_size_range check (roster_size between 1 and 20),
  constraint drafts_next_pick_positive check (next_pick_number > 0),
  constraint drafts_state_version_nonnegative check (state_version >= 0),
  constraint drafts_lifecycle check (
    (status = 'setup' and started_at is null and completed_at is null)
    or (status in ('live', 'paused') and started_at is not null and completed_at is null)
    or (status = 'completed' and started_at is not null and completed_at is not null)
  )
);

create table public.teams (
  id uuid primary key default gen_random_uuid(),
  draft_id uuid not null references public.drafts(id) on delete cascade,
  slot integer not null,
  name text not null,
  color text,
  captain_user_id uuid references public.profiles(user_id),
  captain_member_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint teams_slot_positive check (slot > 0),
  constraint teams_name_not_blank check (btrim(name) <> ''),
  constraint teams_name_length check (char_length(name) <= 80),
  constraint teams_color_format check (color is null or color ~ '^#[0-9A-Fa-f]{6}$'),
  constraint teams_captain_pair check ((captain_user_id is null) = (captain_member_id is null)),
  constraint teams_draft_slot_key unique (draft_id, slot),
  constraint teams_draft_name_key unique (draft_id, name),
  constraint teams_id_draft_key unique (id, draft_id)
);

alter table public.drafts
  add constraint drafts_active_team_same_draft_fkey
  foreign key (active_team_id, id) references public.teams(id, draft_id)
  deferrable initially immediate;

create table public.draft_members (
  id uuid primary key default gen_random_uuid(),
  draft_id uuid not null references public.drafts(id) on delete cascade,
  wom_player_id bigint not null,
  username text not null,
  display_name text not null,
  normalized_name text not null,
  clan_rank text not null,
  source_present boolean not null default true,
  is_included boolean not null default true,
  imported_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint draft_members_wom_player_positive check (wom_player_id > 0),
  constraint draft_members_username_not_blank check (btrim(username) <> ''),
  constraint draft_members_display_name_not_blank check (btrim(display_name) <> ''),
  constraint draft_members_normalized_name_not_blank check (btrim(normalized_name) <> ''),
  constraint draft_members_rank_not_blank check (btrim(clan_rank) <> ''),
  constraint draft_members_draft_wom_player_key unique (draft_id, wom_player_id),
  constraint draft_members_id_draft_key unique (id, draft_id)
);

alter table public.teams
  add constraint teams_captain_member_same_draft_fkey
  foreign key (captain_member_id, draft_id)
  references public.draft_members(id, draft_id)
  deferrable initially immediate;

create unique index teams_captain_user_per_draft_idx
  on public.teams (draft_id, captain_user_id) where captain_user_id is not null;
create unique index teams_captain_member_per_draft_idx
  on public.teams (draft_id, captain_member_id) where captain_member_id is not null;
create index draft_members_pool_idx
  on public.draft_members (draft_id, source_present, is_included, display_name);
create index draft_members_normalized_name_idx
  on public.draft_members (draft_id, normalized_name);

create table public.picks (
  id uuid primary key default gen_random_uuid(),
  draft_id uuid not null references public.drafts(id) on delete cascade,
  pick_number integer not null,
  team_id uuid not null,
  member_id uuid not null,
  made_by uuid not null references public.profiles(user_id),
  made_at timestamptz not null default now(),
  voided_at timestamptz,
  voided_by uuid references public.profiles(user_id),
  void_reason text,
  constraint picks_number_positive check (pick_number > 0),
  constraint picks_team_same_draft_fkey
    foreign key (team_id, draft_id) references public.teams(id, draft_id),
  constraint picks_member_same_draft_fkey
    foreign key (member_id, draft_id) references public.draft_members(id, draft_id),
  constraint picks_void_shape check (
    (voided_at is null and voided_by is null and void_reason is null)
    or (voided_at is not null and voided_by is not null and nullif(btrim(void_reason), '') is not null)
  )
);

create unique index picks_live_number_idx on public.picks (draft_id, pick_number) where voided_at is null;
create unique index picks_live_member_idx on public.picks (draft_id, member_id) where voided_at is null;
create index picks_live_team_idx on public.picks (draft_id, team_id, pick_number) where voided_at is null;

create table public.draft_events (
  id bigint generated always as identity primary key,
  draft_id uuid not null references public.drafts(id) on delete cascade,
  event_type text not null,
  state_version bigint not null,
  actor_id uuid not null references public.profiles(user_id),
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  constraint draft_events_type_not_blank check (btrim(event_type) <> ''),
  constraint draft_events_version_nonnegative check (state_version >= 0),
  constraint draft_events_data_object check (jsonb_typeof(data) = 'object')
);

create index teams_draft_slot_idx on public.teams (draft_id, slot);
create index picks_draft_number_idx on public.picks (draft_id, pick_number);
create index draft_events_draft_id_idx on public.draft_events (draft_id, id);

alter table public.profiles enable row level security;
alter table public.drafts enable row level security;
alter table public.teams enable row level security;
alter table public.draft_members enable row level security;
alter table public.picks enable row level security;
alter table public.draft_events enable row level security;

create policy profiles_authenticated_read on public.profiles for select to authenticated using (true);
create policy drafts_public_read on public.drafts for select to anon, authenticated using (true);
create policy teams_public_read on public.teams for select to anon, authenticated using (true);
create policy draft_members_public_read on public.draft_members for select to anon, authenticated using (true);
create policy picks_public_read on public.picks for select to anon, authenticated using (true);
create policy draft_events_public_read on public.draft_events for select to anon, authenticated using (true);

revoke all on public.profiles, public.drafts, public.teams, public.draft_members, public.picks, public.draft_events
  from public, anon, authenticated;
grant select on public.profiles, public.drafts, public.teams, public.draft_members, public.picks, public.draft_events
  to authenticated;
grant select on public.drafts, public.teams, public.draft_members, public.picks, public.draft_events
  to anon;
revoke all on private.admin_discord_allowlist from public, anon, authenticated;

create function private.snake_team_slot(p_pick_number integer, p_team_count integer)
returns integer
language sql
immutable
strict
set search_path = ''
as $$
  select case
    when $1 <= 0 or $2 <= 0 then null
    when (($1 - 1) / $2) % 2 = 0 then (($1 - 1) % $2) + 1
    else $2 - (($1 - 1) % $2)
  end;
$$;

create function private.next_underfilled_team(
  p_draft_id uuid,
  p_start_pick_number integer,
  p_excluded_team_id uuid default null
)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select t.id
  from public.drafts as d
  cross join lateral pg_catalog.generate_series(0, (d.team_count * 2) - 1) as candidate(step_number)
  join public.teams as t
    on t.draft_id = d.id
   and t.slot = private.snake_team_slot($2 + candidate.step_number, d.team_count)
  where d.id = $1
    and ($3 is null or t.id <> $3)
    and (
      select count(*)
      from public.picks as p
      where p.draft_id = d.id and p.team_id = t.id and p.voided_at is null
    ) < d.roster_size - 1
  order by candidate.step_number
  limit 1;
$$;

create function private.require_user()
returns uuid
language plpgsql
stable
security definer
set search_path = ''
as $$
declare v_user_id uuid := auth.uid();
begin
  if v_user_id is null then raise exception using errcode = '28000', message = 'authentication_required'; end if;
  return v_user_id;
end;
$$;

create function private.user_is_admin(p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from auth.identities as i
    join private.admin_discord_allowlist as a on a.discord_user_id = i.provider_id and a.enabled
    where i.user_id = $1 and i.provider = 'discord'
  );
$$;

create function private.require_admin()
returns uuid
language plpgsql
stable
security definer
set search_path = ''
as $$
declare v_user_id uuid := private.require_user();
begin
  if not private.user_is_admin(v_user_id) then raise exception using errcode = '42501', message = 'not_authorized'; end if;
  if not exists (select 1 from public.profiles as p where p.user_id = v_user_id) then
    raise exception using errcode = 'P0001', message = 'profile_not_synced';
  end if;
  return v_user_id;
end;
$$;

create function private.lock_draft(p_draft_id uuid, p_expected_version bigint)
returns public.drafts
language plpgsql
security definer
set search_path = ''
as $$
declare v_draft public.drafts;
begin
  select d.* into v_draft from public.drafts as d where d.id = p_draft_id for update;
  if not found then raise exception using errcode = 'P0002', message = 'draft_not_found'; end if;
  if p_expected_version is null or v_draft.state_version <> p_expected_version then
    raise exception using errcode = '40001', message = 'stale_state';
  end if;
  return v_draft;
end;
$$;

create function private.append_event(
  p_draft_id uuid, p_event_type text, p_state_version bigint, p_actor_id uuid,
  p_data jsonb default '{}'::jsonb
)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare v_id bigint;
begin
  insert into public.draft_events (draft_id, event_type, state_version, actor_id, data)
  values (p_draft_id, p_event_type, p_state_version, p_actor_id, coalesce(p_data, '{}'::jsonb))
  returning id into v_id;
  return v_id;
end;
$$;

create function private.snapshot(p_draft_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'id', d.id, 'slug', d.slug, 'status', d.status, 'state_version', d.state_version,
    'active_team_id', d.active_team_id, 'next_pick_number', d.next_pick_number
  ) from public.drafts as d where d.id = $1;
$$;

revoke all on all functions in schema private from public, anon, authenticated;

create function public.sync_my_profile()
returns public.profiles
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := private.require_user();
  v_identity auth.identities;
  v_profile public.profiles;
  v_username text;
  v_global_name text;
  v_avatar text;
begin
  select i.* into v_identity from auth.identities as i
  where i.user_id = v_user_id and i.provider = 'discord'
  order by i.created_at limit 1;
  if not found then raise exception using errcode = '42501', message = 'discord_identity_required'; end if;
  v_username := coalesce(
    nullif(btrim(v_identity.identity_data ->> 'user_name'), ''),
    nullif(btrim(v_identity.identity_data ->> 'username'), ''), v_identity.provider_id
  );
  v_global_name := coalesce(
    nullif(btrim(v_identity.identity_data ->> 'full_name'), ''),
    nullif(btrim(v_identity.identity_data ->> 'global_name'), ''),
    nullif(btrim(v_identity.identity_data ->> 'name'), '')
  );
  v_avatar := coalesce(
    nullif(btrim(v_identity.identity_data ->> 'avatar_url'), ''),
    nullif(btrim(v_identity.identity_data ->> 'avatar'), '')
  );
  insert into public.profiles (user_id, discord_user_id, discord_username, discord_global_name, avatar_url)
  values (v_user_id, v_identity.provider_id, left(v_username, 100), left(v_global_name, 100), v_avatar)
  on conflict (user_id) do update set
    discord_user_id = excluded.discord_user_id,
    discord_username = excluded.discord_username,
    discord_global_name = excluded.discord_global_name,
    avatar_url = excluded.avatar_url,
    updated_at = now()
  returning * into v_profile;
  return v_profile;
end;
$$;

create function public.is_current_user_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select auth.uid() is not null and private.user_is_admin(auth.uid());
$$;

create function public.create_draft(
  p_name text, p_slug text, p_wom_group_id bigint, p_wom_group_name text,
  p_team_count integer, p_roster_size integer
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare v_actor uuid := private.require_admin(); v_draft_id uuid; v_slot integer;
begin
  if p_name is null or btrim(p_name) = '' or char_length(btrim(p_name)) > 120 then raise exception using errcode = '22023', message = 'invalid_draft_name'; end if;
  if p_slug is null or p_slug !~ '^[a-z0-9]+(-[a-z0-9]+)*$' or char_length(p_slug) > 100 then raise exception using errcode = '22023', message = 'invalid_slug'; end if;
  if p_wom_group_id is null or p_wom_group_id <= 0 or nullif(btrim(p_wom_group_name), '') is null then raise exception using errcode = '22023', message = 'invalid_wom_group'; end if;
  if p_team_count is null or p_team_count not between 2 and 16 then raise exception using errcode = '22023', message = 'invalid_team_count'; end if;
  if p_roster_size is null or p_roster_size not between 1 and 20 then raise exception using errcode = '22023', message = 'invalid_roster_size'; end if;
  insert into public.drafts (slug, name, wom_group_id, wom_group_name, team_count, roster_size, created_by)
  values (p_slug, btrim(p_name), p_wom_group_id, btrim(p_wom_group_name), p_team_count, p_roster_size, v_actor)
  returning id into v_draft_id;
  for v_slot in 1..p_team_count loop
    insert into public.teams (draft_id, slot, name) values (v_draft_id, v_slot, format('Team %s', v_slot));
  end loop;
  perform private.append_event(v_draft_id, 'draft_created', 0, v_actor,
    jsonb_build_object('slug', p_slug, 'team_count', p_team_count, 'roster_size', p_roster_size));
  return jsonb_build_object('id', v_draft_id, 'slug', p_slug, 'state_version', 0);
end;
$$;

create function public.refresh_draft_roster(
  p_draft_id uuid, p_group_id bigint, p_group_name text, p_members jsonb,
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
  if v_draft.status <> 'setup' then raise exception using errcode = '55000', message = 'draft_not_setup'; end if;
  if p_group_id is null or p_group_id <> v_draft.wom_group_id then raise exception using errcode = '22023', message = 'wom_group_mismatch'; end if;
  if nullif(btrim(p_group_name), '') is null then raise exception using errcode = '22023', message = 'invalid_wom_group'; end if;
  if p_members is null or jsonb_typeof(p_members) <> 'array' then raise exception using errcode = '22023', message = 'invalid_member_snapshot'; end if;
  if exists (
    select 1 from jsonb_to_recordset(p_members) as m(
      wom_player_id bigint, username text, display_name text, normalized_name text, clan_rank text
    )
    where m.wom_player_id is null or m.wom_player_id <= 0
       or nullif(btrim(m.username), '') is null or nullif(btrim(m.display_name), '') is null
       or nullif(btrim(m.normalized_name), '') is null or nullif(btrim(m.clan_rank), '') is null
  ) then raise exception using errcode = '22023', message = 'invalid_member_snapshot'; end if;
  if (select count(*) <> count(distinct m.wom_player_id)
      from jsonb_to_recordset(p_members) as m(wom_player_id bigint)) then
    raise exception using errcode = '22023', message = 'duplicate_wom_player';
  end if;
  update public.draft_members set source_present = false, updated_at = now() where draft_id = p_draft_id;
  insert into public.draft_members (
    draft_id, wom_player_id, username, display_name, normalized_name, clan_rank,
    source_present, is_included, imported_at, updated_at
  )
  select p_draft_id, m.wom_player_id, btrim(m.username), btrim(m.display_name),
         btrim(m.normalized_name), btrim(m.clan_rank), true, true, now(), now()
  from jsonb_to_recordset(p_members) as m(
    wom_player_id bigint, username text, display_name text, normalized_name text, clan_rank text
  )
  on conflict (draft_id, wom_player_id) do update set
    username = excluded.username, display_name = excluded.display_name,
    normalized_name = excluded.normalized_name, clan_rank = excluded.clan_rank,
    source_present = true, updated_at = now();
  get diagnostics v_count = row_count;
  update public.teams as t
  set captain_user_id = null, captain_member_id = null, updated_at = now()
  where t.draft_id = p_draft_id and t.captain_member_id is not null
    and not exists (
      select 1 from public.draft_members as dm
      where dm.id = t.captain_member_id and dm.source_present and dm.is_included
    );
  update public.drafts
  set wom_group_name = btrim(p_group_name), snapshot_refreshed_at = now(),
      state_version = state_version + 1, updated_at = now()
  where id = p_draft_id returning state_version into v_version;
  perform private.append_event(p_draft_id, 'roster_refreshed', v_version, v_actor,
    jsonb_build_object('group_id', p_group_id, 'source_member_count', jsonb_array_length(p_members), 'upserted_count', v_count));
  return private.snapshot(p_draft_id);
end;
$$;

create function public.set_members_included(
  p_draft_id uuid, p_member_ids uuid[], p_included boolean, p_expected_version bigint
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := private.require_admin(); v_draft public.drafts;
  v_requested integer; v_found integer; v_version bigint;
begin
  v_draft := private.lock_draft(p_draft_id, p_expected_version);
  if v_draft.status <> 'setup' then raise exception using errcode = '55000', message = 'draft_not_setup'; end if;
  if p_member_ids is null or array_position(p_member_ids, null) is not null or p_included is null then raise exception using errcode = '22023', message = 'invalid_members'; end if;
  select count(distinct x) into v_requested from unnest(p_member_ids) as x;
  select count(*) into v_found from public.draft_members as dm where dm.draft_id = p_draft_id and dm.id = any(p_member_ids);
  if v_requested <> v_found then raise exception using errcode = '22023', message = 'member_not_in_draft'; end if;
  if p_included and exists (
    select 1 from public.draft_members as dm where dm.draft_id = p_draft_id and dm.id = any(p_member_ids) and not dm.source_present
  ) then raise exception using errcode = '55000', message = 'member_not_in_source'; end if;
  if not p_included and exists (
    select 1 from public.teams as t where t.draft_id = p_draft_id and t.captain_member_id = any(p_member_ids)
  ) then raise exception using errcode = '55000', message = 'captain_cannot_be_excluded'; end if;
  update public.draft_members set is_included = p_included, updated_at = now()
  where draft_id = p_draft_id and id = any(p_member_ids);
  update public.drafts set state_version = state_version + 1, updated_at = now()
  where id = p_draft_id returning state_version into v_version;
  perform private.append_event(p_draft_id, 'members_included', v_version, v_actor,
    jsonb_build_object('member_ids', to_jsonb(p_member_ids), 'included', p_included));
  return private.snapshot(p_draft_id);
end;
$$;

create function public.update_team(
  p_team_id uuid, p_name text, p_color text, p_expected_version bigint
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare v_actor uuid := private.require_admin(); v_draft_id uuid; v_draft public.drafts; v_version bigint;
begin
  select t.draft_id into v_draft_id from public.teams as t where t.id = p_team_id;
  if not found then raise exception using errcode = 'P0002', message = 'team_not_found'; end if;
  v_draft := private.lock_draft(v_draft_id, p_expected_version);
  if v_draft.status <> 'setup' then raise exception using errcode = '55000', message = 'draft_not_setup'; end if;
  if p_name is null or btrim(p_name) = '' or char_length(btrim(p_name)) > 80 then raise exception using errcode = '22023', message = 'invalid_team_name'; end if;
  if p_color is not null and p_color !~ '^#[0-9A-Fa-f]{6}$' then raise exception using errcode = '22023', message = 'invalid_team_color'; end if;
  update public.teams set name = btrim(p_name), color = upper(p_color), updated_at = now()
  where id = p_team_id and draft_id = v_draft_id;
  update public.drafts set state_version = state_version + 1, updated_at = now()
  where id = v_draft_id returning state_version into v_version;
  perform private.append_event(v_draft_id, 'team_updated', v_version, v_actor,
    jsonb_build_object('team_id', p_team_id, 'name', btrim(p_name), 'color', p_color));
  return private.snapshot(v_draft_id);
end;
$$;

create function public.assign_captain(
  p_team_id uuid, p_user_id uuid, p_member_id uuid, p_expected_version bigint
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare v_actor uuid := private.require_admin(); v_draft_id uuid; v_draft public.drafts; v_version bigint;
begin
  select t.draft_id into v_draft_id from public.teams as t where t.id = p_team_id;
  if not found then raise exception using errcode = 'P0002', message = 'team_not_found'; end if;
  v_draft := private.lock_draft(v_draft_id, p_expected_version);
  if v_draft.status <> 'setup' then raise exception using errcode = '55000', message = 'draft_not_setup'; end if;
  perform 1 from public.teams where draft_id = v_draft_id for update;
  if not exists (select 1 from public.profiles where user_id = p_user_id) then raise exception using errcode = 'P0002', message = 'captain_profile_not_found'; end if;
  if not exists (
    select 1 from public.draft_members
    where id = p_member_id and draft_id = v_draft_id and source_present and is_included
  ) then raise exception using errcode = '55000', message = 'captain_member_unavailable'; end if;
  update public.teams
  set captain_user_id = null, captain_member_id = null, updated_at = now()
  where draft_id = v_draft_id and id <> p_team_id
    and (captain_user_id = p_user_id or captain_member_id = p_member_id);
  update public.teams set captain_user_id = p_user_id, captain_member_id = p_member_id, updated_at = now()
  where id = p_team_id and draft_id = v_draft_id;
  update public.drafts set state_version = state_version + 1, updated_at = now()
  where id = v_draft_id returning state_version into v_version;
  perform private.append_event(v_draft_id, 'captain_assigned', v_version, v_actor,
    jsonb_build_object('team_id', p_team_id, 'user_id', p_user_id, 'member_id', p_member_id, 'roster_position', 1));
  return private.snapshot(v_draft_id);
end;
$$;

create function public.start_draft(p_draft_id uuid, p_expected_version bigint)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := private.require_admin(); v_draft public.drafts; v_active_team uuid;
  v_version bigint; v_captains integer; v_available integer;
begin
  v_draft := private.lock_draft(p_draft_id, p_expected_version);
  if v_draft.status <> 'setup' then raise exception using errcode = '55000', message = 'draft_not_setup'; end if;
  if v_draft.snapshot_refreshed_at is null then raise exception using errcode = '55000', message = 'roster_not_imported'; end if;
  select count(*) into v_captains from public.teams
  where draft_id = p_draft_id and captain_user_id is not null and captain_member_id is not null;
  if v_captains <> v_draft.team_count then raise exception using errcode = '55000', message = 'captains_incomplete'; end if;
  select count(*) into v_available from public.draft_members as dm
  where dm.draft_id = p_draft_id and dm.source_present and dm.is_included
    and not exists (select 1 from public.teams as t where t.draft_id = p_draft_id and t.captain_member_id = dm.id);
  if v_available < v_draft.team_count * (v_draft.roster_size - 1) then raise exception using errcode = '55000', message = 'insufficient_members'; end if;
  select id into v_active_team from public.teams
  where draft_id = p_draft_id and slot = private.snake_team_slot(1, v_draft.team_count);
  update public.drafts
  set status = case when roster_size = 1 then 'completed'::public.draft_status else 'live'::public.draft_status end,
      active_team_id = case when roster_size = 1 then null else v_active_team end,
      next_pick_number = 1, started_at = now(),
      completed_at = case when roster_size = 1 then now() else null end,
      state_version = state_version + 1, updated_at = now()
  where id = p_draft_id returning state_version into v_version;
  perform private.append_event(p_draft_id, 'draft_started', v_version, v_actor,
    jsonb_build_object('active_team_id', v_active_team, 'captains_roster_position', 1));
  return private.snapshot(p_draft_id);
end;
$$;

create function public.make_pick(
  p_draft_id uuid, p_member_id uuid, p_expected_version bigint
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := private.require_user(); v_draft public.drafts; v_team public.teams;
  v_pick_id uuid; v_next_team uuid; v_version bigint; v_live_count integer;
  v_team_pick_count integer; v_required integer;
begin
  if not exists (select 1 from public.profiles where user_id = v_actor) then raise exception using errcode = 'P0001', message = 'profile_not_synced'; end if;
  v_draft := private.lock_draft(p_draft_id, p_expected_version);
  if v_draft.status <> 'live' then raise exception using errcode = '55000', message = 'draft_not_live'; end if;
  select t.* into v_team from public.teams as t
  where t.id = v_draft.active_team_id and t.draft_id = p_draft_id for update;
  if not found then raise exception using errcode = '55000', message = 'active_team_missing'; end if;
  if not private.user_is_admin(v_actor) and v_team.captain_user_id <> v_actor then raise exception using errcode = '42501', message = 'not_authorized'; end if;
  perform 1 from public.draft_members as dm where dm.id = p_member_id and dm.draft_id = p_draft_id for update;
  if not exists (
    select 1 from public.draft_members as dm
    where dm.id = p_member_id and dm.draft_id = p_draft_id and dm.source_present and dm.is_included
      and not exists (select 1 from public.teams as ct where ct.draft_id = p_draft_id and ct.captain_member_id = dm.id)
      and not exists (select 1 from public.picks as p where p.draft_id = p_draft_id and p.member_id = dm.id and p.voided_at is null)
  ) then raise exception using errcode = '55000', message = 'member_unavailable'; end if;
  select count(*) into v_team_pick_count from public.picks
  where draft_id = p_draft_id and team_id = v_team.id and voided_at is null;
  if v_team_pick_count >= v_draft.roster_size - 1 then raise exception using errcode = '55000', message = 'team_roster_full'; end if;
  insert into public.picks (draft_id, pick_number, team_id, member_id, made_by)
  values (p_draft_id, v_draft.next_pick_number, v_team.id, p_member_id, v_actor)
  returning id into v_pick_id;
  select count(*) into v_live_count from public.picks where draft_id = p_draft_id and voided_at is null;
  v_required := v_draft.team_count * (v_draft.roster_size - 1);
  if v_live_count >= v_required then
    update public.drafts set status = 'completed', active_team_id = null,
      next_pick_number = next_pick_number + 1, completed_at = now(),
      state_version = state_version + 1, updated_at = now()
    where id = p_draft_id returning state_version into v_version;
  else
    v_next_team := private.next_underfilled_team(
      p_draft_id, v_draft.next_pick_number + 1, null
    );
    if v_next_team is null then
      raise exception using errcode = '55000', message = 'no_underfilled_team';
    end if;
    update public.drafts set active_team_id = v_next_team,
      next_pick_number = next_pick_number + 1, state_version = state_version + 1, updated_at = now()
    where id = p_draft_id returning state_version into v_version;
  end if;
  perform private.append_event(p_draft_id, 'pick_made', v_version, v_actor,
    jsonb_build_object('pick_id', v_pick_id, 'pick_number', v_draft.next_pick_number,
      'team_id', v_team.id, 'member_id', p_member_id, 'roster_position', v_team_pick_count + 2));
  return private.snapshot(p_draft_id);
end;
$$;

create function public.pause_draft(p_draft_id uuid, p_expected_version bigint)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_actor uuid := private.require_admin(); v_draft public.drafts; v_version bigint;
begin
  v_draft := private.lock_draft(p_draft_id, p_expected_version);
  if v_draft.status <> 'live' then raise exception using errcode = '55000', message = 'draft_not_live'; end if;
  update public.drafts set status = 'paused', state_version = state_version + 1, updated_at = now()
  where id = p_draft_id returning state_version into v_version;
  perform private.append_event(p_draft_id, 'draft_paused', v_version, v_actor);
  return private.snapshot(p_draft_id);
end; $$;

create function public.resume_draft(p_draft_id uuid, p_expected_version bigint)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_actor uuid := private.require_admin(); v_draft public.drafts; v_version bigint;
begin
  v_draft := private.lock_draft(p_draft_id, p_expected_version);
  if v_draft.status <> 'paused' then raise exception using errcode = '55000', message = 'draft_not_paused'; end if;
  update public.drafts set status = 'live', state_version = state_version + 1, updated_at = now()
  where id = p_draft_id returning state_version into v_version;
  perform private.append_event(p_draft_id, 'draft_resumed', v_version, v_actor);
  return private.snapshot(p_draft_id);
end; $$;

create function public.undo_last_pick(p_draft_id uuid, p_expected_version bigint)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_actor uuid := private.require_admin(); v_draft public.drafts; v_pick public.picks; v_version bigint;
begin
  v_draft := private.lock_draft(p_draft_id, p_expected_version);
  if v_draft.status not in ('paused', 'completed') then raise exception using errcode = '55000', message = 'draft_must_be_paused'; end if;
  select p.* into v_pick from public.picks as p
  where p.draft_id = p_draft_id and p.voided_at is null
  order by p.pick_number desc limit 1 for update;
  if not found then raise exception using errcode = '55000', message = 'no_pick_to_undo'; end if;
  update public.picks set voided_at = now(), voided_by = v_actor, void_reason = 'undo' where id = v_pick.id;
  update public.drafts set status = 'paused', active_team_id = v_pick.team_id,
    next_pick_number = v_pick.pick_number, completed_at = null,
    state_version = state_version + 1, updated_at = now()
  where id = p_draft_id returning state_version into v_version;
  perform private.append_event(p_draft_id, 'pick_undone', v_version, v_actor,
    jsonb_build_object('pick_id', v_pick.id, 'pick_number', v_pick.pick_number,
      'team_id', v_pick.team_id, 'member_id', v_pick.member_id));
  return private.snapshot(p_draft_id);
end; $$;

create function public.set_active_team(p_draft_id uuid, p_team_id uuid, p_expected_version bigint)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_actor uuid := private.require_admin(); v_draft public.drafts;
  v_version bigint; v_team_pick_count integer;
begin
  v_draft := private.lock_draft(p_draft_id, p_expected_version);
  if v_draft.status <> 'paused' then raise exception using errcode = '55000', message = 'draft_not_paused'; end if;
  if not exists (select 1 from public.teams where id = p_team_id and draft_id = p_draft_id) then raise exception using errcode = 'P0002', message = 'team_not_found'; end if;
  select count(*) into v_team_pick_count
  from public.picks
  where draft_id = p_draft_id and team_id = p_team_id and voided_at is null;
  if v_team_pick_count >= v_draft.roster_size - 1 then
    raise exception using errcode = '55000', message = 'team_roster_full';
  end if;
  update public.drafts set active_team_id = p_team_id, state_version = state_version + 1, updated_at = now()
  where id = p_draft_id returning state_version into v_version;
  perform private.append_event(p_draft_id, 'active_team_set', v_version, v_actor,
    jsonb_build_object('team_id', p_team_id, 'pick_number', v_draft.next_pick_number));
  return private.snapshot(p_draft_id);
end; $$;

create function public.skip_active_team(p_draft_id uuid, p_expected_version bigint)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_actor uuid := private.require_admin(); v_draft public.drafts;
  v_next_team uuid; v_version bigint;
begin
  v_draft := private.lock_draft(p_draft_id, p_expected_version);
  if v_draft.status <> 'paused' then raise exception using errcode = '55000', message = 'draft_not_paused'; end if;
  if v_draft.active_team_id is null then raise exception using errcode = '55000', message = 'active_team_missing'; end if;
  v_next_team := private.next_underfilled_team(
    p_draft_id, v_draft.next_pick_number + 1, v_draft.active_team_id
  );
  if v_next_team is null then
    raise exception using errcode = '55000', message = 'no_underfilled_team';
  end if;
  update public.drafts
  set active_team_id = v_next_team,
      next_pick_number = next_pick_number + 1,
      state_version = state_version + 1,
      updated_at = now()
  where id = p_draft_id returning state_version into v_version;
  perform private.append_event(p_draft_id, 'active_team_skipped', v_version, v_actor,
    jsonb_build_object('skipped_team_id', v_draft.active_team_id, 'active_team_id', v_next_team,
      'skipped_pick_number', v_draft.next_pick_number));
  return private.snapshot(p_draft_id);
end; $$;

create function public.reset_draft(p_draft_id uuid, p_expected_version bigint)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_actor uuid := private.require_admin(); v_draft public.drafts; v_version bigint; v_count integer;
begin
  v_draft := private.lock_draft(p_draft_id, p_expected_version);
  if v_draft.status = 'completed' then
    raise exception using errcode = '55000', message = 'draft_completed';
  end if;
  update public.picks set voided_at = now(), voided_by = v_actor, void_reason = 'reset'
  where draft_id = p_draft_id and voided_at is null;
  get diagnostics v_count = row_count;
  update public.drafts set status = 'setup', active_team_id = null, next_pick_number = 1,
    started_at = null, completed_at = null, state_version = state_version + 1, updated_at = now()
  where id = p_draft_id returning state_version into v_version;
  perform private.append_event(p_draft_id, 'draft_reset', v_version, v_actor,
    jsonb_build_object('voided_pick_count', v_count));
  return private.snapshot(p_draft_id);
end; $$;

revoke all on function public.sync_my_profile() from public, anon;
revoke all on function public.is_current_user_admin() from public, anon;
revoke all on function public.create_draft(text, text, bigint, text, integer, integer) from public, anon;
revoke all on function public.refresh_draft_roster(uuid, bigint, text, jsonb, bigint) from public, anon;
revoke all on function public.set_members_included(uuid, uuid[], boolean, bigint) from public, anon;
revoke all on function public.update_team(uuid, text, text, bigint) from public, anon;
revoke all on function public.assign_captain(uuid, uuid, uuid, bigint) from public, anon;
revoke all on function public.start_draft(uuid, bigint) from public, anon;
revoke all on function public.make_pick(uuid, uuid, bigint) from public, anon;
revoke all on function public.pause_draft(uuid, bigint) from public, anon;
revoke all on function public.resume_draft(uuid, bigint) from public, anon;
revoke all on function public.undo_last_pick(uuid, bigint) from public, anon;
revoke all on function public.set_active_team(uuid, uuid, bigint) from public, anon;
revoke all on function public.skip_active_team(uuid, bigint) from public, anon;
revoke all on function public.reset_draft(uuid, bigint) from public, anon;

grant execute on function public.sync_my_profile() to authenticated;
grant execute on function public.is_current_user_admin() to authenticated;
grant execute on function public.create_draft(text, text, bigint, text, integer, integer) to authenticated;
grant execute on function public.refresh_draft_roster(uuid, bigint, text, jsonb, bigint) to authenticated;
grant execute on function public.set_members_included(uuid, uuid[], boolean, bigint) to authenticated;
grant execute on function public.update_team(uuid, text, text, bigint) to authenticated;
grant execute on function public.assign_captain(uuid, uuid, uuid, bigint) to authenticated;
grant execute on function public.start_draft(uuid, bigint) to authenticated;
grant execute on function public.make_pick(uuid, uuid, bigint) to authenticated;
grant execute on function public.pause_draft(uuid, bigint) to authenticated;
grant execute on function public.resume_draft(uuid, bigint) to authenticated;
grant execute on function public.undo_last_pick(uuid, bigint) to authenticated;
grant execute on function public.set_active_team(uuid, uuid, bigint) to authenticated;
grant execute on function public.skip_active_team(uuid, bigint) to authenticated;
grant execute on function public.reset_draft(uuid, bigint) to authenticated;

do $$
begin
  if exists (select 1 from pg_catalog.pg_publication where pubname = 'supabase_realtime')
     and not exists (
       select 1 from pg_catalog.pg_publication_tables
       where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'draft_events'
     ) then
    alter publication supabase_realtime add table public.draft_events;
  end if;
end;
$$;

commit;
