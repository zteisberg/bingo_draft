begin;

create or replace function public.delete_draft(
  p_draft_id uuid,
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
begin
  v_draft := private.lock_draft(p_draft_id, p_expected_version);

  set constraints public.drafts_active_team_same_draft_fkey deferred;
  set constraints public.teams_captain_member_same_draft_fkey deferred;
  delete from public.drafts where id = p_draft_id;

  return jsonb_build_object(
    'id',
    p_draft_id,
    'deleted',
    true,
    'deleted_by',
    v_actor
  );
end;
$$;

commit;
