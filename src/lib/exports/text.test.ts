import { describe, expect, it } from "vitest";
import type { DraftView } from "@/lib/drafts/types";
import { buildDraftText } from "@/lib/exports/text";

describe("text export", () => {
  it("preserves member groups in the importable grouped format", () => {
    const view = {
      teams: [
        {
          id: "team-1",
          name: "Team One",
          color: "#123456",
          captainMember: {
            display_name: "Captain",
            clan_rank: "Sweaty",
            group_color: "#440000",
          },
        },
      ],
      picks: [
        {
          team_id: "team-1",
          member: {
            display_name: "First pick",
            clan_rank: "Chill",
            group_color: null,
          },
        },
      ],
    } as DraftView;

    expect(buildDraftText(view)).toBe(
      "# Sweaty #440000\nCaptain\n\n# Chill\nFirst pick\n",
    );
  });
});
