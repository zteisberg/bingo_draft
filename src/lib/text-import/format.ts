import { normalizePlayerName } from "@/lib/wom/normalize";

export type TextDraftMember = {
  wom_player_id: number;
  username: string;
  display_name: string;
  normalized_name: string;
  clan_rank: string;
  group_color: string | null;
};

const HEADER_PATTERN = /^#\s+(.+?)(?:\s+(#[^\s]+))?\s*$/;
const COLOR_PATTERN = /^#[0-9a-fA-F]{6}$/;

export function parseTextDraft(input: string): TextDraftMember[] {
  const members: TextDraftMember[] = [];
  const names = new Set<string>();
  let group: { name: string; color: string | null } | null = null;

  for (const [index, rawLine] of input
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .entries()) {
    const line = rawLine.trim();
    if (!line) continue;

    if (line.startsWith("#")) {
      const match = line.match(HEADER_PATTERN);
      if (!match || (match[2] && !COLOR_PATTERN.test(match[2]))) {
        throw new Error(
          `Line ${index + 1}: use "# Group name" with an optional six-digit hex color.`,
        );
      }
      group = {
        name: match[1].trim(),
        color: match[2]?.toUpperCase() || null,
      };
      continue;
    }

    if (!group) {
      throw new Error(
        `Line ${index + 1}: add a group header before player names.`,
      );
    }

    const normalizedName = normalizePlayerName(line);
    if (names.has(normalizedName)) {
      throw new Error(`Line ${index + 1}: "${line}" appears more than once.`);
    }
    names.add(normalizedName);
    members.push({
      wom_player_id: members.length + 1,
      username: line,
      display_name: line,
      normalized_name: normalizedName,
      clan_rank: group.name,
      group_color: group.color,
    });
  }

  if (!members.length) {
    throw new Error("Add at least one group with at least one player.");
  }

  return members;
}
