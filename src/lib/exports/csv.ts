import type { DraftView } from "@/lib/drafts/types";

function csvCell(value: string | number | null | undefined) {
  const raw = value == null ? "" : String(value);
  const text = /^[=+\-@]/.test(raw) ? `'${raw}` : raw;
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

export function buildDraftCsv(view: DraftView) {
  const rows: Array<Array<string | number | null | undefined>> = [
    [
      "draft_name",
      "team_slot",
      "team_name",
      "roster_position",
      "roster_entry_type",
      "runescape_name",
      "clan_rank",
      "pick_number",
      "discord_captain_name",
      "picked_at",
    ],
  ];

  for (const team of view.teams) {
    const captainName =
      team.captain?.discord_global_name || team.captain?.discord_username || "";
    rows.push([
      view.draft.name,
      team.slot,
      team.name,
      1,
      "captain",
      team.captainMember?.display_name,
      team.captainMember?.clan_rank,
      null,
      captainName,
      null,
    ]);

    view.picks
      .filter((pick) => pick.team_id === team.id)
      .forEach((pick, index) => {
        rows.push([
          view.draft.name,
          team.slot,
          team.name,
          index + 2,
          "drafted",
          pick.member?.display_name,
          pick.member?.clan_rank,
          pick.pick_number,
          captainName,
          pick.made_at,
        ]);
      });
  }

  return `﻿${rows.map((row) => row.map(csvCell).join(",")).join("\r\n")}\r\n`;
}
