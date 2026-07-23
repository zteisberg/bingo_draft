"use client";

import { Trash2 } from "lucide-react";
import { useDraftMutation } from "@/hooks/use-draft-mutation";

export function DeleteDraftButton({
  draftId,
  draftName,
  stateVersion,
}: {
  draftId: string;
  draftName: string;
  stateVersion: number;
}) {
  const { command, pending, error } = useDraftMutation(stateVersion);

  async function deleteDraft() {
    if (
      !window.confirm(
        `Permanently delete “${draftName}”? This removes its teams, picks, and history and cannot be undone.`,
      )
    ) {
      return;
    }

    await command("delete", "delete_draft", { p_draft_id: draftId });
  }

  return (
    <div className="border-t border-white/10 px-5 py-3">
      <button
        type="button"
        aria-label={`Delete ${draftName}`}
        onClick={deleteDraft}
        disabled={pending !== null}
        className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg border border-red-400/20 px-3 py-2 text-sm font-semibold text-red-300 transition hover:bg-red-400/10 disabled:cursor-not-allowed disabled:opacity-50"
      >
        <Trash2 className="h-4 w-4" />
        {pending === "delete" ? "Deleting…" : "Delete draft"}
      </button>
      {error ? <p className="mt-2 text-xs text-red-200">{error}</p> : null}
    </div>
  );
}
