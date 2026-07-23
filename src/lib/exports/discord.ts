import type { DraftView } from "@/lib/drafts/types";

export function escapeDiscord(value: string) {
  return value.replace(/([\\`*_{}\[\]()#+\-.!|>~])/g, "\\$1");
}

function splitDiscord(text: string, limit = 2000) {
  const chunks: string[] = [];
  let remaining = text;

  while (remaining.length > limit) {
    const newline = remaining.lastIndexOf("\n", limit);
    const splitAt = newline > 0 ? newline : limit;
    chunks.push(remaining.slice(0, splitAt));
    remaining = remaining.slice(splitAt);
    if (remaining.startsWith("\n")) remaining = remaining.slice(1);
  }

  if (remaining) chunks.push(remaining);
  return chunks;
}

export function buildDiscordDraft(view: DraftView) {
  const text = view.teams
    .map((team) => {
      const lines = [
        `## ${escapeDiscord(team.name)}`,
        `👑 **Captain:** ${escapeDiscord(team.captainMember?.display_name || "Unassigned")}`,
      ];
      view.picks
        .filter((pick) => pick.team_id === team.id)
        .forEach((pick, index) => {
          const name = escapeDiscord(pick.member?.display_name || "Unknown");
          const medal = ["🥇", "🥈", "🥉"][index];
          lines.push(
            medal
              ? `${medal} **${name}** — #${pick.pick_number} overall`
              : `${index + 1}. **${name}** — #${pick.pick_number} overall`,
          );
        });
      return lines.join("\n");
    })
    .join("\n\n");

  return splitDiscord(text);
}
