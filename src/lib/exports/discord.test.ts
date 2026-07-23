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
    {
      id: "pick-2",
      team_id: "team",
      pick_number: 4,
      member: { display_name: "Second", clan_rank: "member" },
    },
    {
      id: "pick-3",
      team_id: "team",
      pick_number: 5,
      member: { display_name: "Third", clan_rank: "member" },
    },
    {
      id: "pick-4",
      team_id: "team",
      pick_number: 8,
      member: { display_name: "Fourth", clan_rank: "member" },
    },
  ],
} as unknown as DraftView;

describe("Discord export", () => {
  it("escapes markdown characters", () => {
    expect(escapeDiscord("a*b_c")).toBe("a\\*b\\_c");
  });

  it("formats captain and drafted player", () => {
    const [message] = buildDiscordDraft(view);
    expect(message).toContain("## Team \\*One\\*");
    expect(message).toContain("👑 **Captain:** Cap\\_Tain");
    expect(message).toContain("🥇 **Player\\.One** — #1 overall");
    expect(message).toContain("🥈 **Second** — #4 overall");
    expect(message).toContain("🥉 **Third** — #5 overall");
    expect(message).toContain("4. **Fourth** — #8 overall");
    expect(message).not.toContain("star");
    expect(message).not.toContain("member");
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
