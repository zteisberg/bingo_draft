import { describe, expect, it } from "vitest";
import type { DraftView } from "@/lib/drafts/types";
import { buildDraftCsv } from "@/lib/exports/csv";

const view = {
  draft: { name: "Summer, Bingo" },
  teams: [
    {
      id: "team",
      slot: 0,
      name: "Team One",
      captain: { discord_username: "captain", discord_global_name: null },
      captainMember: { display_name: "Cap", clan_rank: "owner" },
    },
  ],
  picks: [],
} as unknown as DraftView;

describe("CSV export", () => {
  it("quotes comma-containing values and emits a BOM", () => {
    const csv = buildDraftCsv(view);
    expect(csv.startsWith("﻿draft_name")).toBe(true);
    expect(csv).toContain('"Summer, Bingo"');
    expect(csv).toContain("captain");
  });

  it("neutralizes spreadsheet formulas", () => {
    const unsafe = {
      ...view,
      teams: [{ ...view.teams[0], name: "=1+1" }],
    } as DraftView;
    expect(buildDraftCsv(unsafe)).toContain("'=1+1");
  });
});
