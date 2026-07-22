import Link from "next/link";
import { ArrowRight, Users } from "lucide-react";
import type { Draft } from "@/lib/drafts/types";

const statusStyles = {
  setup: "bg-sky-400/10 text-sky-300 ring-sky-400/20",
  live: "bg-emerald-400/10 text-emerald-300 ring-emerald-400/20",
  paused: "bg-amber-400/10 text-amber-300 ring-amber-400/20",
  completed: "bg-violet-400/10 text-violet-300 ring-violet-400/20",
};

export function DraftCard({ draft }: { draft: Draft }) {
  const href =
    draft.status === "setup"
      ? `/drafts/${draft.slug}/setup`
      : draft.status === "completed"
        ? `/drafts/${draft.slug}/results`
        : `/drafts/${draft.slug}`;

  return (
    <Link
      href={href}
      className="group rounded-2xl border border-white/10 bg-white/[0.035] p-5 transition hover:-translate-y-0.5 hover:border-amber-300/30 hover:bg-white/[0.06]"
    >
      <div className="flex items-start justify-between gap-4">
        <div>
          <span
            className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold capitalize ring-1 ${statusStyles[draft.status]}`}
          >
            {draft.status}
          </span>
          <h3 className="mt-4 text-xl font-bold text-white">{draft.name}</h3>
          <p className="mt-1 text-sm text-slate-400">{draft.wom_group_name}</p>
        </div>
        <ArrowRight className="h-5 w-5 text-slate-500 transition group-hover:translate-x-1 group-hover:text-amber-300" />
      </div>
      <div className="mt-6 flex items-center gap-2 text-sm text-slate-300">
        <Users className="h-4 w-4 text-slate-500" />
        {draft.team_count} teams · {draft.roster_size} players each
      </div>
    </Link>
  );
}
