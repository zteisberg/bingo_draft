import { describe, expect, it } from "vitest";
import { buildDiscordDraft, escapeDiscord } from "@/lib/exports/discord";
import type { DraftView } from "@/lib/drafts/types";

const view = {
  draft: { name: "Draft" },
  teams: [
    {
      id: "team",
      name: "Team *One*",
      slot: 0,
      captainMember: { display_name: "Cap_Tain", clan_rank: "owner" },
    },
  ],
  picks: [
    {
      id: "pick",
      team_id: "team",
      pick_number: 1,
      member: { display_name: "Player.One", clan_rank: "star" },
    },
  ],
} as unknown as DraftView;

describe("Discord export", () => {
  it("escapes markdown characters", () => {
    expect(escapeDiscord("a*b_c")).toBe("a\\*b\\_c");
  });

  it("formats captain and drafted player", () => {
    const [message] = buildDiscordDraft(view);
    expect(message).toContain("**Team \\*One\\***");
    expect(message).toContain("Cap\\_Tain — Captain");
    expect(message).toContain("Player\\.One");
    expect(message).toContain("#1 overall");
  });

  it("hard-splits a single line that exceeds Discord's limit", () => {
    const longName = "x".repeat(2100);
    const longView = {
      ...view,
      teams: [
        {
          ...view.teams[0],
          captainMember: { display_name: longName, clan_rank: "owner" },
        },
      ],
    } as DraftView;

    const chunks = buildDiscordDraft(longView);

    expect(chunks.length).toBeGreaterThan(1);
    expect(chunks.every((chunk) => chunk.length <= 2000)).toBe(true);
    expect(chunks.some((chunk) => chunk.length === 2000)).toBe(true);
    expect(chunks.join("").match(/x/g)).toHaveLength(longName.length);
  });
});
