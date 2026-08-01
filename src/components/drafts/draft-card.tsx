import Link from "next/link";
import { ArrowRight, Users } from "lucide-react";
import { DeleteDraftButton } from "@/components/drafts/delete-draft-button";
import { StatusBadge } from "@/components/ui/status-badge";
import type { Draft } from "@/lib/drafts/types";

export function DraftCard({
  draft,
  isAdmin,
}: {
  draft: Draft;
  isAdmin: boolean;
}) {
  const href =
    draft.status === "setup"
      ? `/drafts/${draft.slug}/setup`
      : draft.status === "completed"
        ? `/drafts/${draft.slug}/results`
        : `/drafts/${draft.slug}`;

  return (
    <article className="overflow-hidden rounded-2xl border border-white/10 bg-white/[0.035] transition hover:-translate-y-0.5 hover:border-amber-300/30 hover:bg-white/[0.06]">
      <Link href={href} className="group block p-5">
        <div className="flex items-start justify-between gap-4">
          <div>
            <StatusBadge status={draft.status} />
            <h3 className="mt-4 text-xl font-bold text-white">{draft.name}</h3>
            <p className="mt-1 text-sm text-slate-400">
              {draft.wom_group_name}
            </p>
          </div>
          <ArrowRight className="h-5 w-5 text-slate-500 transition group-hover:translate-x-1 group-hover:text-amber-300" />
        </div>
        <div className="mt-6 flex items-center gap-2 text-sm text-slate-300">
          <Users className="h-4 w-4 text-slate-500" />
          {draft.team_count} teams · {draft.parent_draft_id ? "fantasy draft" : "main draft"}
        </div>
      </Link>
      {isAdmin ? (
        <DeleteDraftButton
          draftId={draft.id}
          draftName={draft.name}
          stateVersion={draft.state_version}
        />
      ) : null}
    </article>
  );
}
