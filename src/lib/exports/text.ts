import type { DraftView } from "@/lib/drafts/types";

function header(name: string, color: string | null) {
  return `# ${name}${color ? ` ${color.toUpperCase()}` : ""}`;
}

export function buildDraftText(view: DraftView) {
  const roster = [
    ...view.teams.map((team) => team.captainMember),
    ...view.picks.map((pick) => pick.member),
  ].filter((member) => member !== null && member !== undefined);
  const grouped = new Map<
    string,
    { name: string; color: string | null; players: string[] }
  >();

  for (const member of roster) {
    const key = `${member.clan_rank}\u0000${member.group_color || ""}`;
    const group = grouped.get(key) || {
      name: member.clan_rank,
      color: member.group_color,
      players: [],
    };
    group.players.push(member.display_name);
    grouped.set(key, group);
  }

  return `${Array.from(grouped.values())
    .map((group) =>
      [header(group.name, group.color), ...group.players].join("\n"),
    )
    .join("\n\n")}\n`;
}
