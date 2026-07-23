import clsx from "clsx";
import type { DraftStatus } from "@/lib/drafts/types";

const styles: Record<DraftStatus, string> = {
  setup: "bg-sky-400/10 text-sky-300 ring-sky-400/20",
  live: "bg-emerald-400/10 text-emerald-300 ring-emerald-400/20",
  paused: "bg-amber-400/10 text-amber-300 ring-amber-400/20",
  completed: "bg-violet-400/10 text-violet-300 ring-violet-400/20",
};

export function StatusBadge({ status, className }: { status: DraftStatus; className?: string }) {
  return (
    <span
      className={clsx(
        "inline-flex rounded-full px-2.5 py-1 text-xs font-semibold capitalize ring-1",
        styles[status],
        className,
      )}
    >
      {status}
    </span>
  );
}
