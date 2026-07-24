"use client";

import { FormEvent, useState } from "react";
import { FileText, Search, Users } from "lucide-react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { draftErrorMessage } from "@/lib/drafts/errors";
import { parseTextDraft } from "@/lib/text-import/format";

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
  const [importSource, setImportSource] = useState<"wom" | "text">("wom");
  const [textRoster, setTextRoster] = useState("");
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
    if (importSource === "wom" && !selectedGroup) {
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
      const supabase = createClient();
      if (importSource === "text") {
        const members = parseTextDraft(textRoster);
        const { data, error: createError } = await supabase
          .rpc("create_text_draft", {
            p_name: name.trim(),
            p_slug: slug,
            p_team_count: teamCount,
            p_members: members,
          })
          .abortSignal(AbortSignal.timeout(12_000));
        if (createError) throw createError;

        const result = data as
          { id?: string; draft_id?: string; slug?: string } | string;
        const draftId =
          typeof result === "string" ? result : result.id || result.draft_id;
        if (!draftId) throw new Error("Draft was created without an ID.");
        createdDraftId = draftId;
      } else {
        if (!selectedGroup)
          throw new Error("Select a Wise Old Man group first.");
        const groupResponse = await fetch(
          `/api/wom/groups/${selectedGroup.id}`,
          { signal: AbortSignal.timeout(10_000) },
        );
        const groupPayload = (await groupResponse.json()) as GroupDetails & {
          error?: string;
        };
        if (!groupResponse.ok) {
          throw new Error(
            groupPayload.error || "Could not load the clan roster.",
          );
        }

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
      }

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

      <div className="space-y-4">
        <div>
          <span className="text-sm font-semibold text-slate-200">
            Player import
          </span>
          <div className="mt-2 grid grid-cols-2 rounded-xl border border-white/10 bg-slate-950 p-1">
            <button
              type="button"
              onClick={() => setImportSource("wom")}
              className={`rounded-lg px-3 py-2.5 text-sm font-semibold ${importSource === "wom" ? "bg-white/10 text-white" : "text-slate-400"}`}
            >
              Wise Old Man
            </button>
            <button
              type="button"
              onClick={() => setImportSource("text")}
              className={`rounded-lg px-3 py-2.5 text-sm font-semibold ${importSource === "text" ? "bg-white/10 text-white" : "text-slate-400"}`}
            >
              Text list
            </button>
          </div>
        </div>
        {importSource === "wom" ? (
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
        ) : (
          <label className="block space-y-2">
            <span className="text-sm font-semibold text-slate-200">
              Grouped player list
            </span>
            <textarea
              required
              rows={14}
              value={textRoster}
              onChange={(event) => setTextRoster(event.target.value)}
              placeholder={
                "# Sweaty #440000\nPlayer One\nPlayer Two\n# Chill #004400\nPlayer Three"
              }
              className="w-full resize-y rounded-xl border border-white/10 bg-slate-900 px-4 py-3 font-mono text-sm text-white placeholder:text-slate-600 focus:border-amber-300"
            />
            <span className="flex gap-2 text-xs leading-5 text-slate-500">
              <FileText className="mt-0.5 h-4 w-4 shrink-0" />
              Start each group with # Group name and optionally #RRGGBB. Add one
              player per line. Every imported player starts checked.
            </span>
          </label>
        )}
      </div>

      {error ? (
        <p className="rounded-xl border border-red-400/20 bg-red-400/10 p-3 text-sm text-red-200">
          {error}
        </p>
      ) : null}

      <button
        type="submit"
        disabled={
          pending ||
          (importSource === "wom" ? !selectedGroup : !textRoster.trim())
        }
        className="w-full rounded-xl bg-amber-400 px-5 py-3.5 font-bold text-slate-950 transition hover:bg-amber-300 disabled:cursor-not-allowed disabled:opacity-50"
      >
        {pending ? "Creating draft and importing players…" : "Create draft"}
      </button>
    </form>
  );
}
