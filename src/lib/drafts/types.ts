export type DraftStatus = "setup" | "live" | "paused" | "completed";

export type Profile = {
  user_id: string;
  discord_user_id: string;
  discord_username: string;
  discord_global_name: string | null;
  avatar_url: string | null;
};

export type Draft = {
  id: string;
  slug: string;
  name: string;
  wom_group_id: number;
  wom_group_name: string;
  import_source: "wom" | "text";
  parent_draft_id: string | null;
  team_count: number;
  status: DraftStatus;
  active_team_id: string | null;
  next_pick_number: number;
  state_version: number;
  snapshot_refreshed_at: string | null;
  started_at: string | null;
  completed_at: string | null;
  created_at: string;
};

export type DraftMember = {
  id: string;
  draft_id: string;
  wom_player_id: number;
  username: string;
  display_name: string;
  normalized_name: string;
  clan_rank: string;
  group_color: string | null;
  source_present: boolean;
  is_included: boolean;
  source_member_id: string | null;
  points: number;
};

export type Team = {
  id: string;
  draft_id: string;
  slot: number;
  name: string;
  color: string | null;
  captain_user_id: string | null;
  captain_member_id: string | null;
  captain?: Profile | null;
  captainMember?: DraftMember | null;
  score?: number;
};

export type Pick = {
  id: string;
  draft_id: string;
  pick_number: number;
  team_id: string;
  member_id: string;
  made_by: string;
  made_at: string;
  voided_at: string | null;
  team?: Team;
  member?: DraftMember;
};

export type DraftView = {
  draft: Draft;
  teams: Team[];
  members: DraftMember[];
  picks: Pick[];
  profiles: Profile[];
  relatedDrafts: Draft[];
  isAdmin: boolean;
  currentUserId: string | null;
};
