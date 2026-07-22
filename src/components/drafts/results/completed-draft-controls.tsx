"use client";

import { useState } from "react";
import { Undo2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { draftErrorMessage } from "@/lib/drafts/errors";

export function CompletedDraftControls({
  draftId,
  slug,
  stateVersion,
}: {
  draftId: string;
  slug: string;
  stateVersion: number;
}) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function undoFinalPick() {
    if (
      !window.confirm("Undo the final pick and reopen this draft as paused?")
    ) {
      return;
    }
    setPending(true);
    setError(null);
    const { error: commandError } = await createClient().rpc("undo_last_pick", {
      p_draft_id: draftId,
      p_expected_version: stateVersion,
    });
    if (commandError) {
      setError(draftErrorMessage(commandError));
      setPending(false);
      return;
    }
    router.push(`/drafts/${slug}`);
    router.refresh();
  }

  return (
    <div className="mt-5 sm:mt-0">
      <button
        type="button"
        onClick={undoFinalPick}
        disabled={pending}
        className="inline-flex items-center justify-center gap-2 rounded-xl border border-amber-300/25 bg-amber-300/10 px-4 py-3 font-semibold text-amber-100 hover:bg-amber-300/15 disabled:opacity-50"
      >
        <Undo2 className="h-4 w-4" />
        {pending ? "Reopening…" : "Undo final pick"}
      </button>
      {error ? (
        <p className="mt-2 max-w-xs text-sm text-red-200">{error}</p>
      ) : null}
    </div>
  );
}
