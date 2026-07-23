"use client";

import { FormEvent, useState } from "react";
import { Search, Users } from "lucide-react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { draftErrorMessage } from "@/lib/drafts/errors";

type Group = { id: number; name: string };
type GroupDetails = {
  group: Group;
  members: Array<{
    wom_player_id: number;
    username: string;
    display_name: string;
    normalized_name: string;
    clan_rank: string;
  }>;
};

function toSlug(value: string) {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

export function CreateDraftForm() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [slugEdited, setSlugEdited] = useState(false);
  const [groupQuery, setGroupQuery] = useState("");
  const [groups, setGroups] = useState<Group[]>([]);
  const [selectedGroup, setSelectedGroup] = useState<Group | null>(null);
  const [searching, setSearching] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function searchGroups() {
    if (groupQuery.trim().length < 2) return;
    setSearching(true);
    setError(null);
    try {
      const response = await fetch(
        `/api/wom/groups?name=${encodeURIComponent(groupQuery.trim())}`,
        { signal: AbortSignal.timeout(10_000) },
      );
      const payload = await response.json();
      if (!response.ok) {
        throw new Error(payload.error || "Could not search Wise Old Man.");
      }
      setGroups(payload.groups);
    } catch (searchError) {
      setError(draftErrorMessage(searchError));
    } finally {
      setSearching(false);
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedGroup) {
      setError("Select a Wise Old Man group first.");
      return;
    }

    const teamCount = Number(
      new FormData(event.currentTarget).get("teamCount"),
    );
    let createdDraftId: string | null = null;
    setPending(true);
    setError(null);
    try {
      const groupResponse = await fetch(`/api/wom/groups/${selectedGroup.id}`, {
        signal: AbortSignal.timeout(10_000),
      });
      const groupPayload = (await groupResponse.json()) as GroupDetails & {
        error?: string;
      };
      if (!groupResponse.ok) {
        throw new Error(
          groupPayload.error || "Could not load the clan roster.",
        );
      }

      const supabase = createClient();
      const { data, error: createError } = await supabase
        .rpc("create_draft", {
          p_name: name.trim(),
          p_slug: slug,
          p_wom_group_id: selectedGroup.id,
          p_wom_group_name: selectedGroup.name,
          p_team_count: teamCount,
        })
        .abortSignal(AbortSignal.timeout(12_000));
      if (createError) throw createError;

      const result = data as
        | {
            id?: string;
            draft_id?: string;
            slug?: string;
            state_version?: number;
          }
        | string;
      const draftId =
        typeof result === "string" ? result : result.id || result.draft_id;
      if (!draftId) throw new Error("Draft was created without an ID.");
      createdDraftId = draftId;
      const stateVersion =
        typeof result === "string" ? 0 : (result.state_version ?? 0);

      const { error: refreshError } = await supabase
        .rpc("refresh_draft_roster", {
          p_draft_id: draftId,
          p_group_id: selectedGroup.id,
          p_group_name: selectedGroup.name,
          p_members: groupPayload.members,
          p_expected_version: stateVersion,
        })
        .abortSignal(AbortSignal.timeout(12_000));
      if (refreshError) throw refreshError;

      router.push(`/drafts/${slug}/setup`);
      router.refresh();
    } catch (submitError) {
      if (createdDraftId) {
        router.push(`/drafts/${slug}/setup?import=failed`);
        router.refresh();
        return;
      }
      setError(draftErrorMessage(submitError));
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-8">
      <div className="grid gap-5 sm:grid-cols-2">
        <label className="space-y-2 sm:col-span-2">
          <span className="text-sm font-semibold text-slate-200">
            Draft name
          </span>
          <input
            required
            value={name}
            onChange={(event) => {
              setName(event.target.value);
              if (!slugEdited) setSlug(toSlug(event.target.value));
            }}
            placeholder="Summer Bingo 2026"
            className="w-full rounded-xl border border-white/10 bg-slate-900 px-4 py-3 text-white placeholder:text-slate-600 focus:border-amber-300"
          />
        </label>
        <label className="space-y-2 sm:col-span-2">
          <span className="text-sm font-semibold text-slate-200">URL slug</span>
          <div className="flex rounded-xl border border-white/10 bg-slate-900 focus-within:border-amber-300">
            <span className="border-r border-white/10 px-4 py-3 text-slate-500">
              /drafts/
            </span>
            <input
              required
              pattern="[a-z0-9]+(?:-[a-z0-9]+)*"
              value={slug}
              onChange={(event) => {
                setSlugEdited(true);
                setSlug(toSlug(event.target.value));
              }}
              className="min-w-0 flex-1 bg-transparent px-4 py-3 text-white"
            />
          </div>
        </label>
        <label className="space-y-2 sm:col-span-2">
          <span className="text-sm font-semibold text-slate-200">Teams</span>
          <input
            name="teamCount"
            type="number"
            min={2}
            max={16}
            defaultValue={4}
            required
            className="w-full rounded-xl border border-white/10 bg-slate-900 px-4 py-3 text-white focus:border-amber-300"
          />
          <span className="block text-xs text-slate-500">
            Team sizes will be determined by however many players you include in
            the pool.
          </span>
        </label>
      </div>

      <div>
        <span className="text-sm font-semibold text-slate-200">
          Wise Old Man group
        </span>
        <div className="mt-2 flex gap-2">
          <input
            value={groupQuery}
            onChange={(event) => setGroupQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                void searchGroups();
              }
            }}
            placeholder="Search clan name"
            className="min-w-0 flex-1 rounded-xl border border-white/10 bg-slate-900 px-4 py-3 text-white placeholder:text-slate-600 focus:border-amber-300"
          />
          <button
            type="button"
            onClick={searchGroups}
            disabled={searching}
            className="rounded-xl border border-white/10 bg-white/5 px-4 text-slate-200 transition hover:bg-white/10"
          >
            <Search className="h-5 w-5" />
          </button>
        </div>
        {groups.length ? (
          <div className="mt-3 overflow-hidden rounded-xl border border-white/10">
            {groups.map((group) => (
              <button
                key={group.id}
                type="button"
                onClick={() => setSelectedGroup(group)}
                className={`flex w-full items-center justify-between border-b border-white/5 px-4 py-3 text-left last:border-0 ${selectedGroup?.id === group.id ? "bg-amber-400/10 text-amber-200" : "bg-slate-900 text-slate-300 hover:bg-white/5"}`}
              >
                <span>{group.name}</span>
                <span className="text-xs text-slate-500">#{group.id}</span>
              </button>
            ))}
          </div>
        ) : null}
        {selectedGroup ? (
          <p className="mt-3 flex items-center gap-2 text-sm text-emerald-300">
            <Users className="h-4 w-4" /> Selected {selectedGroup.name}
          </p>
        ) : null}
      </div>

      {error ? (
        <p className="rounded-xl border border-red-400/20 bg-red-400/10 p-3 text-sm text-red-200">
          {error}
        </p>
      ) : null}

      <button
        type="submit"
        disabled={pending || !selectedGroup}
        className="w-full rounded-xl bg-amber-400 px-5 py-3.5 font-bold text-slate-950 transition hover:bg-amber-300 disabled:cursor-not-allowed disabled:opacity-50"
      >
        {pending ? "Creating draft and importing clan…" : "Create draft"}
      </button>
    </form>
  );
}
