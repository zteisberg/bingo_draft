begin;

alter table public.drafts
  add column import_source text not null default 'wom'
  constraint drafts_import_source_valid check (import_source in ('wom', 'text'));

alter table public.draft_members
  add column group_color text
  constraint draft_members_group_color_format
  check (group_color is null or group_color ~ '^#[0-9A-Fa-f]{6}$');

create function public.create_text_draft(
  p_name text,
  p_slug text,
  p_team_count integer,
  p_members jsonb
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
  if p_team_count is null or p_team_count not between 2 and 16 then
    raise exception using errcode = '22023', message = 'invalid_team_count';
  end if;
  if p_members is null or jsonb_typeof(p_members) <> 'array' or jsonb_array_length(p_members) = 0 then
    raise exception using errcode = '22023', message = 'invalid_member_snapshot';
  end if;
  if exists (
    select 1
    from jsonb_to_recordset(p_members) as m(
      wom_player_id bigint,
      username text,
      display_name text,
      normalized_name text,
      clan_rank text,
      group_color text
    )
    where m.wom_player_id is null or m.wom_player_id <= 0
       or nullif(btrim(m.username), '') is null
       or nullif(btrim(m.display_name), '') is null
       or nullif(btrim(m.normalized_name), '') is null
       or nullif(btrim(m.clan_rank), '') is null
       or (m.group_color is not null and m.group_color !~ '^#[0-9A-Fa-f]{6}$')
  ) then
    raise exception using errcode = '22023', message = 'invalid_member_snapshot';
  end if;
  if (
    select count(*) <> count(distinct lower(btrim(m.normalized_name)))
    from jsonb_to_recordset(p_members) as m(normalized_name text)
  ) then
    raise exception using errcode = '22023', message = 'duplicate_player';
  end if;

  insert into public.drafts (
    slug,
    name,
    wom_group_id,
    wom_group_name,
    team_count,
    import_source,
    snapshot_refreshed_at,
    created_by
  )
  values (
    p_slug,
    btrim(p_name),
    1,
    'Text import',
    p_team_count,
    'text',
    now(),
    v_actor
  )
  returning id into v_draft_id;

  for v_slot in 1..p_team_count loop
    insert into public.teams (draft_id, slot, name)
    values (v_draft_id, v_slot, format('Team %s', v_slot));
  end loop;

  insert into public.draft_members (
    draft_id,
    wom_player_id,
    username,
    display_name,
    normalized_name,
    clan_rank,
    group_color,
    source_present,
    is_included
  )
  select
    v_draft_id,
    m.wom_player_id,
    btrim(m.username),
    btrim(m.display_name),
    btrim(m.normalized_name),
    btrim(m.clan_rank),
    upper(m.group_color),
    true,
    true
  from jsonb_to_recordset(p_members) as m(
    wom_player_id bigint,
    username text,
    display_name text,
    normalized_name text,
    clan_rank text,
    group_color text
  );

  perform private.append_event(
    v_draft_id,
    'draft_created',
    0,
    v_actor,
    jsonb_build_object(
      'slug', p_slug,
      'team_count', p_team_count,
      'import_source', 'text',
      'source_member_count', jsonb_array_length(p_members)
    )
  );

  return jsonb_build_object('id', v_draft_id, 'slug', p_slug, 'state_version', 0);
end;
$$;

revoke all on function public.create_text_draft(text, text, integer, jsonb)
  from public, anon;
grant execute on function public.create_text_draft(text, text, integer, jsonb)
  to authenticated;

commit;
