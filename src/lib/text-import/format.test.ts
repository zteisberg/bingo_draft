import { describe, expect, it } from "vitest";
import { parseTextDraft } from "@/lib/text-import/format";

describe("text draft format", () => {
  it("parses group labels, optional colors, and players", () => {
    expect(
      parseTextDraft("# Sweaty #440000\nButtnoise\nD3NN3Y\n# Chill\nCam31"),
    ).toEqual([
      {
        wom_player_id: 1,
        username: "Buttnoise",
        display_name: "Buttnoise",
        normalized_name: "buttnoise",
        clan_rank: "Sweaty",
        group_color: "#440000",
      },
      {
        wom_player_id: 2,
        username: "D3NN3Y",
        display_name: "D3NN3Y",
        normalized_name: "d3nn3y",
        clan_rank: "Sweaty",
        group_color: "#440000",
      },
      {
        wom_player_id: 3,
        username: "Cam31",
        display_name: "Cam31",
        normalized_name: "cam31",
        clan_rank: "Chill",
        group_color: null,
      },
    ]);
  });

  it("requires a header before names and rejects duplicate names", () => {
    expect(() => parseTextDraft("Player")).toThrow("group header");
    expect(() => parseTextDraft("# Group\nPlayer\nplayer")).toThrow(
      "appears more than once",
    );
  });

  it("rejects malformed colors", () => {
    expect(() => parseTextDraft("# Group #123\nPlayer")).toThrow(
      "optional six-digit hex color",
    );
  });
});
