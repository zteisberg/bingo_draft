import { notFound } from "next/navigation";
import { getIsAdmin } from "@/lib/auth/capabilities";
import type {
  Draft,
  DraftMember,
  DraftView,
  Pick,
  Profile,
  Team,
} from "@/lib/drafts/types";
import { createClient } from "@/lib/supabase/server";

export async function listDrafts() {
  const supabase = await createClient();
  const { data: authData } = await supabase.auth.getUser();
  const user = authData.user;
  const draftsResult = await supabase
    .from("drafts")
    .select("*")
    .order("created_at", { ascending: false });
  if (draftsResult.error) throw draftsResult.error;

  const isAdmin = user ? await getIsAdmin(supabase) : false;
  const profileResult = user
    ? await supabase
        .from("profiles")
        .select("*")
        .eq("user_id", user.id)
        .maybeSingle()
    : { data: null };

  return {
    drafts: (draftsResult.data || []) as Draft[],
    isAdmin,
    user,
    profile: profileResult.data as Profile | null,
  };
}

export async function getDraftView(slug: string): Promise<DraftView> {
  const supabase = await createClient();
  const { data: authData } = await supabase.auth.getUser();
  const user = authData.user;
  const { data: draftData, error: draftError } = await supabase
    .from("drafts")
    .select("*")
    .eq("slug", slug)
    .maybeSingle();

  if (draftError) throw draftError;
  if (!draftData) notFound();
  const draft = draftData as Draft;

  const rootDraftId = draft.parent_draft_id || draft.id;
  const [teamsResult, membersResult, picksResult, relatedDraftsResult, rootMembersResult] = await Promise.all([
    supabase.from("teams").select("*").eq("draft_id", draft.id).order("slot"),
    supabase
      .from("draft_members")
      .select("*")
      .eq("draft_id", draft.id)
      .order("display_name"),
    supabase
      .from("picks")
      .select("*")
      .eq("draft_id", draft.id)
      .is("voided_at", null)
      .order("pick_number"),
    supabase
      .from("drafts")
      .select("*")
      .or(`id.eq.${rootDraftId},parent_draft_id.eq.${rootDraftId}`)
      .order("created_at"),
    supabase
      .from("draft_members")
      .select("id,points")
      .eq("draft_id", rootDraftId),
  ]);

  for (const result of [teamsResult, membersResult, picksResult, relatedDraftsResult, rootMembersResult]) {
    if (result.error) throw result.error;
  }

  const profilesResult = user
    ? await supabase.from("profiles").select("*").order("discord_username")
    : { data: [], error: null };
  if (profilesResult.error) throw profilesResult.error;

  const rootPoints = new Map(
    (rootMembersResult.data || []).map((member) => [member.id, Number(member.points)]),
  );
  const members = ((membersResult.data || []) as DraftMember[]).map((member) => ({
    ...member,
    points: draft.parent_draft_id
      ? rootPoints.get(member.source_member_id || "") || 0
      : Number(member.points),
  }));
  const profiles = (profilesResult.data || []) as Profile[];
  const memberMap = new Map(members.map((member) => [member.id, member]));
  const profileMap = new Map(
    profiles.map((profile) => [profile.user_id, profile]),
  );
  const rawTeams = (teamsResult.data || []) as Team[];
  const teamMemberIds = new Map<string, string[]>();
  for (const team of rawTeams) {
    teamMemberIds.set(team.id, team.captain_member_id ? [team.captain_member_id] : []);
  }
  for (const pick of (picksResult.data || []) as Pick[]) {
    teamMemberIds.get(pick.team_id)?.push(pick.member_id);
  }
  const teams = rawTeams.map((team) => ({
    ...team,
    captain: team.captain_user_id ? profileMap.get(team.captain_user_id) || null : null,
    captainMember: team.captain_member_id ? memberMap.get(team.captain_member_id) || null : null,
    score: (teamMemberIds.get(team.id) || []).reduce(
      (total, memberId) => total + (memberMap.get(memberId)?.points || 0),
      0,
    ),
  }));
  const teamMap = new Map(teams.map((team) => [team.id, team]));
  const picks = ((picksResult.data || []) as Pick[]).map((pick) => ({
    ...pick,
    team: teamMap.get(pick.team_id),
    member: memberMap.get(pick.member_id),
  }));

  return {
    draft,
    teams,
    members,
    picks,
    profiles,
    relatedDrafts: (relatedDraftsResult.data || []) as Draft[],
    isAdmin: user ? await getIsAdmin(supabase) : false,
    currentUserId: user?.id || null,
  };
}
