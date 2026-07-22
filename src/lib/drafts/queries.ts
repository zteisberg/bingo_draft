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

  const [teamsResult, membersResult, picksResult] = await Promise.all([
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
  ]);

  for (const result of [teamsResult, membersResult, picksResult]) {
    if (result.error) throw result.error;
  }

  const profilesResult = user
    ? await supabase.from("profiles").select("*").order("discord_username")
    : { data: [], error: null };
  if (profilesResult.error) throw profilesResult.error;

  const members = (membersResult.data || []) as DraftMember[];
  const profiles = (profilesResult.data || []) as Profile[];
  const memberMap = new Map(members.map((member) => [member.id, member]));
  const profileMap = new Map(
    profiles.map((profile) => [profile.user_id, profile]),
  );
  const teams = ((teamsResult.data || []) as Team[]).map((team) => ({
    ...team,
    captain: team.captain_user_id
      ? profileMap.get(team.captain_user_id) || null
      : null,
    captainMember: team.captain_member_id
      ? memberMap.get(team.captain_member_id) || null
      : null,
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
    isAdmin: user ? await getIsAdmin(supabase) : false,
    currentUserId: user?.id || null,
  };
}
