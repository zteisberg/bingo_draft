"use client";

import { useMemo, useState } from "react";
import { Check, Eye, RefreshCw, Search, Shield, UserRound } from "lucide-react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { draftErrorMessage } from "@/lib/drafts/errors";
import type { DraftView, Team } from "@/lib/drafts/types";
import type { Database } from "@/lib/supabase/database.types";

const DEFAULT_TEAM_COLOR = "#334155";

type RpcName = keyof Database["public"]["Functions"];

export function DraftSetupWorkspace({ view }: { view: DraftView }) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const included = view.members.filter(
    (member) => member.is_included && member.source_present,
  );
  const visibleMembers = view.isAdmin ? view.members : included;
  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return visibleMembers;
    return visibleMembers.filter(
      (member) =>
        member.display_name.toLowerCase().includes(needle) ||
        member.clan_rank.toLowerCase().includes(needle),
    );
  }, [query, visibleMembers]);
  const assignedCaptainIds = new Set(
    view.teams.map((team) => team.captain_member_id).filter(Boolean),
  );
  const ready =
    view.teams.every(
      (team) => team.captain_user_id && team.captain_member_id,
    ) &&
    included.length - assignedCaptainIds.size >=
      view.draft.team_count * (view.draft.roster_size - 1);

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
      return false;
    }
    router.refresh();
    setPending(null);
    return true;
  }

  async function refreshRoster() {
    setPending("refresh");
    setError(null);
    try {
      const response = await fetch(
        `/api/wom/groups/${view.draft.wom_group_id}`,
      );
      const payload = await response.json();
      if (!response.ok)
        throw new Error(payload.error || "Roster refresh failed.");
      await command("refresh", "refresh_draft_roster", {
        p_draft_id: view.draft.id,
        p_group_id: payload.group.id,
        p_group_name: payload.group.name,
        p_members: payload.members,
        p_expected_version: view.draft.state_version,
      });
    } catch (refreshError) {
      setError(draftErrorMessage(refreshError));
      setPending(null);
    }
  }

  return (
    <div className="space-y-5">
      {!view.isAdmin ? (
        <div className="flex gap-3 rounded-2xl border border-sky-300/20 bg-sky-300/[0.06] p-4 text-sm text-slate-300">
          <Eye className="mt-0.5 h-5 w-5 shrink-0 text-sky-300" />
          <p>
            You are viewing the commissioner&apos;s current setup. Team order,
            captain assignments, colors, and the eligible pool update live.
          </p>
        </div>
      ) : null}

      <div className="grid gap-8 xl:grid-cols-[minmax(0,1.4fr)_minmax(22rem,0.8fr)]">
        <section className="rounded-2xl border border-white/10 bg-white/[0.035]">
          <div className="flex flex-col gap-4 border-b border-white/10 p-5 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-xl font-bold text-white">
                {view.isAdmin ? "Draft pool" : "Eligible draft pool"}
              </h2>
              <p className="mt-1 text-sm text-slate-400">
                {included.length} of {view.members.length} members included
              </p>
            </div>
            {view.isAdmin ? (
              <button
                type="button"
                onClick={refreshRoster}
                disabled={pending !== null}
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-white/10 px-4 py-2.5 text-sm font-semibold text-slate-200 hover:bg-white/5 disabled:opacity-50"
              >
                <RefreshCw
                  className={`h-4 w-4 ${pending === "refresh" ? "animate-spin" : ""}`}
                />
                Refresh WOM
              </button>
            ) : null}
          </div>
          <div className="border-b border-white/10 p-4">
            <label className="flex items-center gap-3 rounded-xl border border-white/10 bg-slate-950 px-4 py-3">
              <Search className="h-4 w-4 text-slate-500" />
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search players or clan ranks"
                className="min-w-0 flex-1 bg-transparent text-sm text-white placeholder:text-slate-600"
              />
            </label>
          </div>
          <div className="max-h-[42rem] divide-y divide-white/5 overflow-y-auto">
            {filtered.map((member) => {
              const captainTeam = view.teams.find(
                (team) => team.captain_member_id === member.id,
              );
              return (
                <div
                  key={member.id}
                  className="flex items-center gap-4 px-5 py-3.5"
                >
                  {view.isAdmin ? (
                    <button
                      type="button"
                      aria-label={`${member.is_included ? "Exclude" : "Include"} ${member.display_name}`}
                      disabled={
                        pending !== null ||
                        !!captainTeam ||
                        !member.source_present
                      }
                      onClick={() =>
                        command(`member-${member.id}`, "set_members_included", {
                          p_draft_id: view.draft.id,
                          p_member_ids: [member.id],
                          p_included: !member.is_included,
                          p_expected_version: view.draft.state_version,
                        })
                      }
                      className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md border ${member.is_included ? "border-emerald-400 bg-emerald-400 text-slate-950" : "border-slate-600 bg-transparent text-transparent"} disabled:cursor-not-allowed disabled:opacity-50`}
                    >
                      <Check className="h-4 w-4" />
                    </button>
                  ) : (
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-emerald-400/15 text-emerald-300">
                      <Check className="h-4 w-4" />
                    </span>
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold text-white">
                      {member.display_name}
                    </p>
                    <p className="truncate text-sm capitalize text-slate-500">
                      {member.clan_rank.replaceAll("_", " ")}
                    </p>
                  </div>
                  {captainTeam ? (
                    <span className="rounded-full bg-amber-400/10 px-2 py-1 text-xs text-amber-300">
                      Captain · {captainTeam.name}
                    </span>
                  ) : null}
                  {!member.source_present ? (
                    <span className="text-xs text-red-300">
                      No longer in group
                    </span>
                  ) : null}
                </div>
              );
            })}
            {!filtered.length ? (
              <p className="px-5 py-10 text-center text-sm text-slate-500">
                No players match this search.
              </p>
            ) : null}
          </div>
        </section>

        <div className="space-y-6">
          <section className="rounded-2xl border border-white/10 bg-white/[0.035] p-5">
            <h2 className="text-xl font-bold text-white">Teams & captains</h2>
            <p className="mt-1 text-sm text-slate-400">
              Draft order runs from team 1 downward before reversing each round.
            </p>
            <div className="mt-5 space-y-4">
              {view.teams.map((team) => (
                <TeamSetupCard
                  key={`${team.id}:${team.name}:${team.color}:${team.captain_user_id}:${team.captain_member_id}`}
                  team={team}
                  view={view}
                  pending={pending}
                  command={command}
                />
              ))}
            </div>
          </section>

          <section className="rounded-2xl border border-amber-300/20 bg-amber-300/[0.06] p-5">
            <div className="flex gap-3">
              <Shield className="mt-0.5 h-5 w-5 shrink-0 text-amber-300" />
              <div>
                <h2 className="font-bold text-white">Start checks</h2>
                <ul className="mt-3 space-y-2 text-sm text-slate-300">
                  <li>
                    {view.teams.every((team) => team.captain_user_id)
                      ? "✓"
                      : "○"}{" "}
                    Discord captain on every team
                  </li>
                  <li>
                    {view.teams.every((team) => team.captain_member_id)
                      ? "✓"
                      : "○"}{" "}
                    RuneScape captain on every team
                  </li>
                  <li>
                    {included.length - assignedCaptainIds.size >=
                    view.draft.team_count * (view.draft.roster_size - 1)
                      ? "✓"
                      : "○"}{" "}
                    Enough eligible players to fill every roster
                  </li>
                </ul>
              </div>
            </div>
            {view.isAdmin ? (
              <button
                type="button"
                disabled={!ready || pending !== null}
                onClick={async () => {
                  const success = await command("start", "start_draft", {
                    p_draft_id: view.draft.id,
                    p_expected_version: view.draft.state_version,
                  });
                  if (success) router.push(`/drafts/${view.draft.slug}`);
                }}
                className="mt-5 w-full rounded-xl bg-amber-400 px-4 py-3 font-bold text-slate-950 hover:bg-amber-300 disabled:cursor-not-allowed disabled:opacity-40"
              >
                {pending === "start" ? "Starting…" : "Start snake draft"}
              </button>
            ) : (
              <p className="mt-5 rounded-xl bg-black/15 px-4 py-3 text-sm text-slate-300">
                {ready
                  ? "Setup is ready. Waiting for the commissioner to start."
                  : "Setup is still in progress."}
              </p>
            )}
          </section>
          {error ? (
            <p className="rounded-xl border border-red-400/20 bg-red-400/10 p-4 text-sm text-red-200">
              {error}
            </p>
          ) : null}
        </div>
      </div>
    </div>
  );
}

type TeamSetupCardProps = {
  team: Team;
  view: DraftView;
  pending: string | null;
  command: <T extends RpcName>(
    key: string,
    rpc: T,
    args: Database["public"]["Functions"][T]["Args"],
  ) => Promise<boolean>;
};

function TeamSetupCard({ team, view, pending, command }: TeamSetupCardProps) {
  const initialColor = normalizeTeamColor(team.color);
  const [name, setName] = useState(team.name);
  const [color, setColor] = useState(initialColor);
  const [userId, setUserId] = useState(team.captain_user_id || "");
  const [memberId, setMemberId] = useState(team.captain_member_id || "");

  const teamChanged =
    name.trim() !== team.name || color !== normalizeTeamColor(team.color);
  const discordCaptain = team.captain
    ? team.captain.discord_global_name || team.captain.discord_username
    : team.captain_user_id
      ? "Assigned account"
      : "Unassigned";

  return (
    <article
      data-testid="team-setup-card"
      className="rounded-xl border border-white/10 bg-slate-950/60 p-4"
    >
      <div className="mb-3 flex items-center gap-3">
        <span
          aria-label={`Team color for ${team.name}: ${normalizeTeamColor(team.color)}`}
          className="h-4 w-4 shrink-0 rounded-full border border-white/20"
          style={{ backgroundColor: normalizeTeamColor(team.color) }}
        />
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-500">
            Team {team.slot} · Draft order {team.slot}
          </p>
          {!view.isAdmin ? (
            <h3 className="truncate font-bold text-white">{team.name}</h3>
          ) : null}
        </div>
        {!view.isAdmin ? (
          <code className="text-xs text-slate-500">
            {normalizeTeamColor(team.color).toUpperCase()}
          </code>
        ) : null}
      </div>

      {view.isAdmin ? (
        <>
          <div className="flex flex-col gap-2 sm:flex-row">
            <label className="min-w-0 flex-1">
              <span className="sr-only">Team {team.slot} name</span>
              <input
                value={name}
                onChange={(event) => setName(event.target.value)}
                aria-label={`Team ${team.slot} name`}
                className="w-full rounded-lg border border-white/10 bg-slate-900 px-3 py-2 font-semibold text-white"
              />
            </label>
            <label className="flex items-center gap-2 rounded-lg border border-white/10 bg-slate-900 px-2 py-1.5">
              <span className="text-xs font-semibold text-slate-400">
                Color
              </span>
              <input
                type="color"
                value={color}
                onChange={(event) => setColor(event.target.value)}
                aria-label={`Team ${team.slot} color`}
                className="h-7 w-9 cursor-pointer rounded border-0 bg-transparent p-0"
              />
              <code className="hidden text-xs text-slate-500 sm:block">
                {color.toUpperCase()}
              </code>
            </label>
            <button
              type="button"
              disabled={pending !== null || !name.trim() || !teamChanged}
              onClick={() =>
                command(`team-${team.id}`, "update_team", {
                  p_team_id: team.id,
                  p_name: name.trim(),
                  p_color: color,
                  p_expected_version: view.draft.state_version,
                })
              }
              className="rounded-lg border border-white/10 px-3 py-2 text-xs font-semibold text-slate-300 disabled:opacity-30"
            >
              {pending === `team-${team.id}` ? "Saving…" : "Save team"}
            </button>
          </div>
          <label className="mt-3 block space-y-1.5">
            <span className="flex items-center gap-1.5 text-xs font-semibold text-slate-400">
              <UserRound className="h-3.5 w-3.5" /> Discord account
            </span>
            <select
              value={userId}
              onChange={(event) => setUserId(event.target.value)}
              aria-label={`Team ${team.slot} Discord captain`}
              className="w-full rounded-lg border border-white/10 bg-slate-900 px-3 py-2 text-sm text-white"
            >
              <option value="">Select signed-in user</option>
              {view.profiles.map((profile) => (
                <option key={profile.user_id} value={profile.user_id}>
                  {profile.discord_global_name || profile.discord_username}
                </option>
              ))}
            </select>
          </label>
          <label className="mt-3 block space-y-1.5">
            <span className="text-xs font-semibold text-slate-400">
              RuneScape account
            </span>
            <select
              value={memberId}
              onChange={(event) => setMemberId(event.target.value)}
              aria-label={`Team ${team.slot} RuneScape captain`}
              className="w-full rounded-lg border border-white/10 bg-slate-900 px-3 py-2 text-sm text-white"
            >
              <option value="">Select WOM member</option>
              {view.members
                .filter((member) => member.is_included && member.source_present)
                .map((member) => (
                  <option key={member.id} value={member.id}>
                    {member.display_name} · {member.clan_rank}
                  </option>
                ))}
            </select>
          </label>
          <button
            type="button"
            disabled={
              !userId ||
              !memberId ||
              pending !== null ||
              (userId === (team.captain_user_id || "") &&
                memberId === (team.captain_member_id || ""))
            }
            onClick={() =>
              command(`captain-${team.id}`, "assign_captain", {
                p_team_id: team.id,
                p_user_id: userId,
                p_member_id: memberId,
                p_expected_version: view.draft.state_version,
              })
            }
            className="mt-3 w-full rounded-lg bg-white/10 px-3 py-2 text-sm font-semibold text-white hover:bg-white/15 disabled:opacity-30"
          >
            {pending === `captain-${team.id}` ? "Assigning…" : "Assign captain"}
          </button>
        </>
      ) : (
        <dl className="grid gap-3 text-sm sm:grid-cols-2 xl:grid-cols-1 2xl:grid-cols-2">
          <div className="rounded-lg bg-white/[0.035] p-3">
            <dt className="text-xs font-semibold text-slate-500">
              Discord captain
            </dt>
            <dd className="mt-1 truncate text-slate-200">{discordCaptain}</dd>
          </div>
          <div className="rounded-lg bg-white/[0.035] p-3">
            <dt className="text-xs font-semibold text-slate-500">
              RuneScape captain
            </dt>
            <dd className="mt-1 truncate text-slate-200">
              {team.captainMember?.display_name || "Unassigned"}
            </dd>
          </div>
        </dl>
      )}
    </article>
  );
}

function normalizeTeamColor(color: string | null) {
  return color && /^#[0-9a-f]{6}$/i.test(color)
    ? color.toLowerCase()
    : DEFAULT_TEAM_COLOR;
}
