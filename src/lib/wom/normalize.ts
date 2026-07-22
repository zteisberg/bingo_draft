import type { WomGroupDetails } from "@/lib/wom/schemas";

export type DraftMemberImport = {
  wom_player_id: number;
  username: string;
  display_name: string;
  normalized_name: string;
  clan_rank: string;
};

export function normalizePlayerName(name: string) {
  return name
    .trim()
    .replace(/[ _-]+/g, " ")
    .toLowerCase();
}

export function normalizeGroupMembers(
  group: WomGroupDetails,
): DraftMemberImport[] {
  const members = group.memberships.map((membership) => ({
    wom_player_id: membership.player.id,
    username: membership.player.username,
    display_name:
      membership.player.displayName?.trim() || membership.player.username,
    normalized_name: normalizePlayerName(membership.player.username),
    clan_rank: membership.role,
  }));

  return Array.from(
    new Map(members.map((member) => [member.wom_player_id, member])).values(),
  ).sort((a, b) => a.display_name.localeCompare(b.display_name));
}
