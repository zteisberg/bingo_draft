import { describe, expect, it } from "vitest";
import {
  normalizeGroupMembers,
  normalizePlayerName,
} from "@/lib/wom/normalize";

const group = {
  id: 12,
  name: "Bingo Clan",
  memberships: [
    {
      playerId: 4,
      role: "sapphire",
      player: { id: 4, username: "Wise Old_Man", displayName: "Wise Old Man" },
    },
    {
      playerId: 4,
      role: "sapphire",
      player: { id: 4, username: "Wise Old_Man", displayName: "Wise Old Man" },
    },
  ],
};

describe("Wise Old Man normalization", () => {
  it("normalizes RuneScape separators for searching", () => {
    expect(normalizePlayerName(" Wise__Old-Man ")).toBe("wise old man");
  });

  it("deduplicates members by WOM player id", () => {
    expect(normalizeGroupMembers(group)).toEqual([
      {
        wom_player_id: 4,
        username: "Wise Old_Man",
        display_name: "Wise Old Man",
        normalized_name: "wise old man",
        clan_rank: "sapphire",
      },
    ]);
  });
});
