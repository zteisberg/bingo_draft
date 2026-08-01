"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Plus, Save, Sparkles } from "lucide-react";
import { useRouter } from "next/navigation";
import { useDraftMutation } from "@/hooks/use-draft-mutation";
import { draftErrorMessage } from "@/lib/drafts/errors";
import { createClient } from "@/lib/supabase/client";
import type { DraftView } from "@/lib/drafts/types";

export function FantasyDraftControls({ view }: { view: DraftView }) {
  const router = useRouter();
  const { command, pending, error } = useDraftMutation(view.draft.state_version);
  const [name, setName] = useState(`${view.draft.name} Fantasy Draft`);
  const [slug, setSlug] = useState(`${view.draft.slug}-fantasy`);
  const [teamCount, setTeamCount] = useState(view.draft.team_count);
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const draftedMembers = useMemo(() => {
    const ids = new Set([
      ...view.teams.map((team) => team.captain_member_id).filter(Boolean),
      ...view.picks.map((pick) => pick.member_id),
    ]);
    return view.members.filter((member) => ids.has(member.id));
  }, [view.members, view.picks, view.teams]);

  async function createSubdraft() {
    setCreating(true);
    setCreateError(null);
    try {
      const { data, error: rpcError } = await createClient().rpc("create_subdraft", {
        p_parent_draft_id: view.draft.id,
        p_name: name.trim(),
        p_slug: slug.trim(),
        p_team_count: teamCount,
      });
      if (rpcError) throw rpcError;
      const result = data as { slug?: string } | null;
      if (!result?.slug) throw new Error("Subdraft was created without a slug.");
      router.push(`/drafts/${result.slug}/setup`);
    } catch (caught) {
      setCreateError(draftErrorMessage(caught));
    } finally {
      setCreating(false);
    }
  }

  return (
    <div className="mt-10 space-y-8">
      <section className="rounded-2xl border border-violet-300/20 bg-violet-300/[0.05] p-6">
        <div className="flex items-center gap-3">
          <Sparkles className="h-6 w-6 text-violet-300" />
          <div>
            <h2 className="text-2xl font-bold text-white">Fantasy scoring</h2>
            <p className="text-sm text-slate-400">Points entered here automatically score every alternate draft. Values round to the nearest half-point.</p>
          </div>
        </div>
        <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {draftedMembers.map((member) => (
            <PointInput
              key={`${member.id}:${member.points}`}
              name={member.display_name}
              initialPoints={member.points}
              disabled={pending !== null}
              saving={pending === `points-${member.id}`}
              onSave={(points) => command(`points-${member.id}`, "set_member_points", {
                p_draft_id: view.draft.id,
                p_member_id: member.id,
                p_points: points,
              })}
            />
          ))}
        </div>
        {error ? <p className="mt-4 text-sm text-red-200">{error}</p> : null}
      </section>

      <section className="rounded-2xl border border-white/10 bg-white/[0.035] p-6">
        <h2 className="text-2xl font-bold text-white">Alternate drafts</h2>
        <p className="mt-1 text-sm text-slate-400">Reuse this exact player pool with a new set of captains.</p>
        {view.relatedDrafts.filter((draft) => draft.parent_draft_id).length ? (
          <div className="mt-4 flex flex-wrap gap-2">
            {view.relatedDrafts.filter((draft) => draft.parent_draft_id).map((draft) => (
              <Link key={draft.id} href={`/drafts/${draft.slug}/${draft.status === "setup" ? "setup" : draft.status === "completed" ? "results" : ""}`.replace(/\/$/, "")}
                className="rounded-lg border border-white/10 px-3 py-2 text-sm font-semibold text-slate-200 hover:bg-white/5">
                {draft.name} · {draft.status}
              </Link>
            ))}
          </div>
        ) : null}
        {view.isAdmin ? (
          <div className="mt-5 grid gap-3 md:grid-cols-[1fr_1fr_8rem_auto]">
            <input value={name} onChange={(event) => setName(event.target.value)} aria-label="Alternate draft name" className="rounded-lg border border-white/10 bg-slate-950 px-3 py-2 text-white" />
            <input value={slug} onChange={(event) => setSlug(event.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "-"))} aria-label="Alternate draft slug" className="rounded-lg border border-white/10 bg-slate-950 px-3 py-2 text-white" />
            <input type="number" min={2} max={16} value={teamCount} onChange={(event) => setTeamCount(Number(event.target.value))} aria-label="Alternate draft team count" className="rounded-lg border border-white/10 bg-slate-950 px-3 py-2 text-white" />
            <button type="button" disabled={creating || !name.trim() || !slug.trim()} onClick={createSubdraft} className="inline-flex items-center justify-center gap-2 rounded-lg bg-violet-400 px-4 py-2 font-bold text-slate-950 disabled:opacity-50">
              <Plus className="h-4 w-4" /> {creating ? "Creating…" : "Create"}
            </button>
          </div>
        ) : null}
        {createError ? <p className="mt-3 text-sm text-red-200">{createError}</p> : null}
      </section>
    </div>
  );
}

function PointInput({ name, initialPoints, disabled, saving, onSave }: { name: string; initialPoints: number; disabled: boolean; saving: boolean; onSave: (points: number) => Promise<boolean> }) {
  const [points, setPoints] = useState(String(initialPoints));
  const numericPoints = Number(points);
  const roundedPoints = Math.round(numericPoints * 2) / 2;
  return (
    <div className="flex items-center gap-3 rounded-xl bg-slate-950/60 p-3">
      <span className="min-w-0 flex-1 truncate font-semibold text-white">{name}</span>
      <input type="number" step="0.5" value={points} onChange={(event) => setPoints(event.target.value)} aria-label={`Points for ${name}`} className="w-24 rounded-lg border border-white/10 bg-slate-900 px-2 py-1.5 text-right text-white" />
      <button type="button" aria-label={`Save points for ${name}`} disabled={disabled || !Number.isFinite(numericPoints) || roundedPoints === initialPoints} onClick={() => { setPoints(String(roundedPoints)); void onSave(roundedPoints); }} className="rounded-lg p-2 text-violet-300 hover:bg-white/5 disabled:opacity-30">
        <Save className={`h-4 w-4 ${saving ? "animate-pulse" : ""}`} />
      </button>
    </div>
  );
}
