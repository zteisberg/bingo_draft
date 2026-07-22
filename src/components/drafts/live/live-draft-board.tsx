"use client";

import { useMemo, useState } from "react";
import {
  Crown,
  History,
  Pause,
  Play,
  RotateCcw,
  Search,
  ShieldAlert,
  SkipForward,
  Undo2,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { draftErrorMessage } from "@/lib/drafts/errors";
import type { DraftMember, DraftView } from "@/lib/drafts/types";
import type { Database } from "@/lib/supabase/database.types";

type RpcName = keyof Database["public"]["Functions"];
import { RealtimeDraftSync } from "@/components/drafts/live/realtime-draft-sync";

export function LiveDraftBoard({ view }: { view: DraftView }) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [overrideTeam, setOverrideTeam] = useState(
    view.draft.active_team_id || "",
  );
  const activeTeam = view.teams.find(
    (team) => team.id === view.draft.active_team_id,
  );
  const available = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const pickedIds = new Set(view.picks.map((pick) => pick.member_id));
    const captainIds = new Set(
      view.teams.map((team) => team.captain_member_id).filter(Boolean),
    );
    return view.members.filter(
      (member) =>
        member.source_present &&
        member.is_included &&
        !pickedIds.has(member.id) &&
        !captainIds.has(member.id) &&
        (!needle ||
          member.display_name.toLowerCase().includes(needle) ||
          member.clan_rank.toLowerCase().includes(needle)),
    );
  }, [query, view.members, view.picks, view.teams]);
  const canPick =
    view.draft.status === "live" &&
    !!activeTeam &&
    (view.isAdmin || activeTeam.captain_user_id === view.currentUserId);

  async function command<T extends RpcName>(
    key: string,
    rpc: T,
    args: Database["public"]["Functions"][T]["Args"],
  ) {
    setPending(key);
    setError(null);
    const { error: commandError } = await createClient().rpc(rpc, args);
    if (commandError) {
      setError(draftErrorMessage(commandError));
      setPending(null);
      router.refresh();
      return false;
    }
    router.refresh();
    setPending(null);
    return true;
  }

  async function pick(member: DraftMember) {
    if (!canPick || !activeTeam) return;
    if (
      !window.confirm(`Draft ${member.display_name} to ${activeTeam.name}?`)
    ) {
      return;
    }
    await command(`pick-${member.id}`, "make_pick", {
      p_draft_id: view.draft.id,
      p_member_id: member.id,
      p_expected_version: view.draft.state_version,
    });
  }

  return (
    <div className="space-y-6">
      <RealtimeDraftSync draftId={view.draft.id} />

      <section
        className={`sticky top-3 z-10 rounded-2xl border p-5 shadow-2xl backdrop-blur ${view.draft.status === "paused" ? "border-amber-300/30 bg-amber-950/90" : "border-emerald-300/25 bg-emerald-950/90"}`}
      >
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-300">
              {view.draft.status === "paused"
                ? "Draft paused"
                : `Pick ${view.draft.next_pick_number}`}
            </p>
            <h2 className="mt-1 flex items-center gap-3 text-2xl font-bold text-white">
              {activeTeam ? (
                <TeamColorSwatch
                  teamName={activeTeam.name}
                  color={activeTeam.color}
                />
              ) : null}
              {activeTeam?.name || "Waiting for commissioner"}
            </h2>
            {activeTeam?.captainMember ? (
              <p className="mt-1 text-sm text-slate-300">
                Captain: {activeTeam.captainMember.display_name}
              </p>
            ) : null}
          </div>
          <div className="rounded-xl bg-black/20 px-4 py-3 text-sm text-slate-200">
            {canPick
              ? "Your turn — select an available player."
              : view.draft.status === "paused"
                ? "Selections are locked while paused."
                : `Waiting for ${activeTeam?.name || "the next team"}.`}
          </div>
        </div>
      </section>

      {view.isAdmin ? (
        <section className="rounded-2xl border border-white/10 bg-white/[0.035] p-4">
          <div className="mb-4 flex items-center gap-2 font-bold text-white">
            <ShieldAlert className="h-5 w-5 text-amber-300" /> Commissioner
            controls
          </div>
          <div className="flex flex-wrap gap-2">
            {view.draft.status === "live" ? (
              <ControlButton
                icon={<Pause className="h-4 w-4" />}
                label="Pause"
                disabled={pending !== null}
                onClick={() =>
                  command("pause", "pause_draft", {
                    p_draft_id: view.draft.id,
                    p_expected_version: view.draft.state_version,
                  })
                }
              />
            ) : (
              <ControlButton
                icon={<Play className="h-4 w-4" />}
                label="Resume"
                disabled={pending !== null}
                onClick={() =>
                  command("resume", "resume_draft", {
                    p_draft_id: view.draft.id,
                    p_expected_version: view.draft.state_version,
                  })
                }
              />
            )}
            <ControlButton
              icon={<Undo2 className="h-4 w-4" />}
              label="Undo last pick"
              disabled={
                pending !== null ||
                view.draft.status === "live" ||
                !view.picks.length
              }
              onClick={() =>
                command("undo", "undo_last_pick", {
                  p_draft_id: view.draft.id,
                  p_expected_version: view.draft.state_version,
                })
              }
            />
            <ControlButton
              icon={<SkipForward className="h-4 w-4" />}
              label="Skip team"
              disabled={pending !== null || view.draft.status !== "paused"}
              onClick={() =>
                command("skip", "skip_active_team", {
                  p_draft_id: view.draft.id,
                  p_expected_version: view.draft.state_version,
                })
              }
            />
            <div className="flex min-w-[15rem] flex-1 gap-2">
              <select
                value={overrideTeam}
                onChange={(event) => setOverrideTeam(event.target.value)}
                disabled={view.draft.status !== "paused"}
                className="min-w-0 flex-1 rounded-lg border border-white/10 bg-slate-900 px-3 py-2 text-sm text-white disabled:opacity-40"
              >
                {view.teams.map((team) => (
                  <option key={team.id} value={team.id}>
                    {team.name}
                  </option>
                ))}
              </select>
              <button
                type="button"
                disabled={pending !== null || view.draft.status !== "paused"}
                onClick={() =>
                  command("override", "set_active_team", {
                    p_draft_id: view.draft.id,
                    p_team_id: overrideTeam,
                    p_expected_version: view.draft.state_version,
                  })
                }
                className="rounded-lg border border-white/10 px-3 py-2 text-sm font-semibold text-slate-200 disabled:opacity-40"
              >
                Set turn
              </button>
            </div>
            <ControlButton
              icon={<RotateCcw className="h-4 w-4" />}
              label="Reset draft"
              disabled={pending !== null || view.draft.status === "completed"}
              danger
              onClick={() => {
                if (window.confirm("Reset all picks and return to setup?")) {
                  void command("reset", "reset_draft", {
                    p_draft_id: view.draft.id,
                    p_expected_version: view.draft.state_version,
                  }).then((success) => {
                    if (success) {
                      router.push(`/drafts/${view.draft.slug}/setup`);
                    }
                  });
                }
              }}
            />
          </div>
        </section>
      ) : null}

      {error ? (
        <p className="rounded-xl border border-red-400/20 bg-red-400/10 p-4 text-sm text-red-200">
          {error}
        </p>
      ) : null}

      <div className="grid gap-6 xl:grid-cols-[minmax(20rem,0.75fr)_minmax(0,1.5fr)]">
        <section className="rounded-2xl border border-white/10 bg-white/[0.035]">
          <div className="border-b border-white/10 p-5">
            <div className="flex items-center justify-between gap-4">
              <h2 className="text-xl font-bold text-white">Available pool</h2>
              <span className="text-sm text-slate-500">{available.length}</span>
            </div>
            <label className="mt-4 flex items-center gap-3 rounded-xl border border-white/10 bg-slate-950 px-4 py-3">
              <Search className="h-4 w-4 text-slate-500" />
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search name or rank"
                className="min-w-0 flex-1 bg-transparent text-sm text-white placeholder:text-slate-600"
              />
            </label>
          </div>
          <div className="max-h-[40rem] divide-y divide-white/5 overflow-y-auto">
            {available.map((member) => (
              <button
                key={member.id}
                type="button"
                data-testid="available-player"
                disabled={!canPick || pending !== null}
                onClick={() => pick(member)}
                className="flex w-full items-center justify-between gap-4 px-5 py-3.5 text-left transition hover:bg-white/5 disabled:cursor-default"
              >
                <span className="min-w-0">
                  <span className="block truncate font-semibold text-white">
                    {member.display_name}
                  </span>
                  <span className="block truncate text-sm capitalize text-slate-500">
                    {member.clan_rank.replaceAll("_", " ")}
                  </span>
                </span>
                {canPick ? (
                  <span className="rounded-lg bg-emerald-400/10 px-2.5 py-1 text-xs font-semibold text-emerald-300">
                    Pick
                  </span>
                ) : null}
              </button>
            ))}
          </div>
        </section>

        <div className="space-y-6">
          <section>
            <h2 className="mb-4 text-xl font-bold text-white">Team rosters</h2>
            <div className="grid gap-4 md:grid-cols-2">
              {view.teams.map((team) => {
                const teamPicks = view.picks.filter(
                  (pick) => pick.team_id === team.id,
                );
                return (
                  <article
                    key={team.id}
                    data-testid="team-roster"
                    className={`rounded-2xl border bg-white/[0.035] p-5 ${team.id === view.draft.active_team_id ? "border-white/30" : "border-white/10"}`}
                    style={
                      team.id === view.draft.active_team_id
                        ? {
                            boxShadow: `inset 4px 0 0 ${normalizeTeamColor(team.color)}`,
                          }
                        : undefined
                    }
                  >
                    <div className="flex items-center justify-between gap-3">
                      <h3 className="flex min-w-0 items-center gap-2 text-lg font-bold text-white">
                        <TeamColorSwatch
                          teamName={team.name}
                          color={team.color}
                        />
                        <span className="truncate">{team.name}</span>
                      </h3>
                      <span className="text-xs text-slate-500">
                        {1 + teamPicks.length}/{view.draft.roster_size}
                      </span>
                    </div>
                    <div className="mt-4 space-y-2">
                      <RosterEntry
                        position={1}
                        name={
                          team.captainMember?.display_name ||
                          "Captain unassigned"
                        }
                        rank={team.captainMember?.clan_rank}
                        captain
                      />
                      {teamPicks.map((pick, index) => (
                        <RosterEntry
                          key={pick.id}
                          position={index + 2}
                          name={pick.member?.display_name || "Unknown player"}
                          rank={pick.member?.clan_rank}
                          pickNumber={pick.pick_number}
                        />
                      ))}
                    </div>
                  </article>
                );
              })}
            </div>
          </section>

          <section className="rounded-2xl border border-white/10 bg-white/[0.035] p-5">
            <div className="flex items-center gap-2">
              <History className="h-5 w-5 text-violet-300" />
              <h2 className="text-xl font-bold text-white">Pick history</h2>
            </div>
            <div className="mt-4 space-y-2">
              {[...view.picks].reverse().map((pick) => (
                <div
                  key={pick.id}
                  data-testid="pick-history-entry"
                  className="flex items-center gap-3 rounded-xl bg-slate-950/60 px-4 py-3 text-sm"
                >
                  <span className="w-8 font-mono text-slate-500">
                    #{pick.pick_number}
                  </span>
                  <span className="min-w-0 flex-1 truncate font-semibold text-white">
                    {pick.member?.display_name}
                  </span>
                  <span className="flex min-w-0 items-center gap-2 text-slate-400">
                    {pick.team ? (
                      <TeamColorSwatch
                        teamName={pick.team.name}
                        color={pick.team.color}
                        small
                      />
                    ) : null}
                    <span className="truncate">{pick.team?.name}</span>
                  </span>
                </div>
              ))}
              {!view.picks.length ? (
                <p className="py-5 text-center text-sm text-slate-500">
                  No picks yet.
                </p>
              ) : null}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}

function TeamColorSwatch({
  teamName,
  color,
  small = false,
}: {
  teamName: string;
  color: string | null;
  small?: boolean;
}) {
  const normalizedColor = normalizeTeamColor(color);
  return (
    <span
      role="img"
      aria-label={`${teamName} color ${normalizedColor}`}
      className={`${small ? "h-2.5 w-2.5" : "h-4 w-4"} shrink-0 rounded-full border border-white/20`}
      style={{ backgroundColor: normalizedColor }}
    />
  );
}

function normalizeTeamColor(color: string | null) {
  return color && /^#[0-9a-f]{6}$/i.test(color) ? color : "#334155";
}

function ControlButton({
  icon,
  label,
  disabled,
  danger = false,
  onClick,
}: {
  icon: React.ReactNode;
  label: string;
  disabled: boolean;
  danger?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className={`inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-35 ${danger ? "border-red-400/20 text-red-300 hover:bg-red-400/10" : "border-white/10 text-slate-200 hover:bg-white/5"}`}
    >
      {icon}
      {label}
    </button>
  );
}

function RosterEntry({
  position,
  name,
  rank,
  captain = false,
  pickNumber,
}: {
  position: number;
  name: string;
  rank?: string;
  captain?: boolean;
  pickNumber?: number;
}) {
  return (
    <div className="flex items-center gap-3 rounded-xl bg-slate-950/60 px-3 py-2.5">
      <span className="w-5 text-center text-xs text-slate-600">{position}</span>
      {captain ? <Crown className="h-4 w-4 text-amber-300" /> : null}
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-semibold text-white">
          {name}
        </span>
        {rank ? (
          <span className="block truncate text-xs capitalize text-slate-500">
            {rank.replaceAll("_", " ")}
          </span>
        ) : null}
      </span>
      {pickNumber ? (
        <span className="text-xs text-slate-600">#{pickNumber}</span>
      ) : null}
    </div>
  );
}
