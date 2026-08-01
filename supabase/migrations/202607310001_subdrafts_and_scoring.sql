begin;

alter table public.drafts
  add column parent_draft_id uuid references public.drafts(id) on delete cascade;

alter table public.drafts
  add constraint drafts_parent_not_self check (parent_draft_id is null or parent_draft_id <> id);

create index drafts_parent_draft_id_idx on public.drafts(parent_draft_id);

alter table public.draft_members
  add column source_member_id uuid references public.draft_members(id) on delete cascade,
  add column points numeric(12, 2) not null default 0;

alter table public.draft_members
  add constraint draft_members_points_finite check (
    points between -9999999999.5 and 9999999999.5
    and points * 2 = trunc(points * 2)
  );

create index draft_members_source_member_id_idx on public.draft_members(source_member_id);

create function private.protect_subdraft_pool()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if exists (
    select 1 from public.drafts as d
    where d.id = old.draft_id and d.parent_draft_id is not null
  ) then
    raise exception using errcode = '55000', message = 'subdraft_pool_is_shared';
  end if;
  return new;
end;
$$;

create trigger protect_subdraft_pool_before_update
before update on public.draft_members
for each row execute function private.protect_subdraft_pool();

revoke all on function private.protect_subdraft_pool() from public, anon, authenticated;

create function public.create_subdraft(
  p_parent_draft_id uuid,
  p_name text,
  p_slug text,
  p_team_count integer
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := private.require_admin();
  v_parent public.drafts;
  v_draft_id uuid;
  v_slot integer;
begin
  select d.* into v_parent
  from public.drafts as d
  where d.id = p_parent_draft_id and d.parent_draft_id is null;
  if not found then
    raise exception using errcode = 'P0002', message = 'main_draft_not_found';
  end if;
  if v_parent.status <> 'completed' then
    raise exception using errcode = '55000', message = 'main_draft_not_completed';
  end if;
  if p_name is null or btrim(p_name) = '' or char_length(btrim(p_name)) > 120 then
    raise exception using errcode = '22023', message = 'invalid_draft_name';
  end if;
  if p_slug is null or p_slug !~ '^[a-z0-9]+(-[a-z0-9]+)*$' or char_length(p_slug) > 100 then
    raise exception using errcode = '22023', message = 'invalid_slug';
  end if;
  if p_team_count is null or p_team_count not between 2 and 16 then
    raise exception using errcode = '22023', message = 'invalid_team_count';
  end if;

  insert into public.drafts (
    slug, name, wom_group_id, wom_group_name, import_source, team_count,
    snapshot_refreshed_at, created_by, parent_draft_id
  ) values (
    p_slug, btrim(p_name), v_parent.wom_group_id, v_parent.wom_group_name,
    v_parent.import_source, p_team_count, now(), v_actor, v_parent.id
  ) returning id into v_draft_id;

  insert into public.draft_members (
    draft_id, wom_player_id, username, display_name, normalized_name, clan_rank,
    group_color, source_present, is_included, source_member_id
  )
  select v_draft_id, dm.wom_player_id, dm.username, dm.display_name,
    dm.normalized_name, dm.clan_rank, dm.group_color, true, true, dm.id
  from public.draft_members as dm
  where dm.draft_id = v_parent.id and dm.source_present and dm.is_included;

  for v_slot in 1..p_team_count loop
    insert into public.teams (draft_id, slot, name)
    values (v_draft_id, v_slot, format('Team %s', v_slot));
  end loop;

  perform private.append_event(
    v_draft_id, 'subdraft_created', 0, v_actor,
    jsonb_build_object('parent_draft_id', v_parent.id, 'team_count', p_team_count)
  );
  return jsonb_build_object('id', v_draft_id, 'slug', p_slug, 'state_version', 0);
end;
$$;

create function public.set_member_points(
  p_draft_id uuid,
  p_member_id uuid,
  p_points numeric,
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
  if v_draft.parent_draft_id is not null then
    raise exception using errcode = '55000', message = 'points_main_draft_only';
  end if;
  if p_points is null or p_points < -9999999999.5 or p_points > 9999999999.5 then
    raise exception using errcode = '22023', message = 'invalid_points';
  end if;

  update public.draft_members
  set points = round(p_points * 2) / 2, updated_at = now()
  where id = p_member_id and draft_id = p_draft_id;
  if not found then
    raise exception using errcode = 'P0002', message = 'member_not_found';
  end if;

  update public.drafts
  set state_version = state_version + 1, updated_at = now()
  where id = p_draft_id
  returning state_version into v_version;

  perform private.append_event(
    p_draft_id, 'member_points_set', v_version, v_actor,
    jsonb_build_object('member_id', p_member_id, 'points', round(p_points * 2) / 2)
  );
  return private.snapshot(p_draft_id);
end;
$$;

revoke all on function public.create_subdraft(uuid, text, text, integer) from public, anon;
revoke all on function public.set_member_points(uuid, uuid, numeric, bigint) from public, anon;
grant execute on function public.create_subdraft(uuid, text, text, integer) to authenticated;
grant execute on function public.set_member_points(uuid, uuid, numeric, bigint) to authenticated;

commit;
