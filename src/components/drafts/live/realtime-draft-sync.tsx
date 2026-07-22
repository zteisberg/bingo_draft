"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

export function RealtimeDraftSync({ draftId }: { draftId: string }) {
  const router = useRouter();
  const [status, setStatus] = useState<"connecting" | "connected" | "offline">(
    "connecting",
  );
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const supabase = createClient();
    const refresh = () => {
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => router.refresh(), 150);
    };
    const channel = supabase
      .channel(`draft-${draftId}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "draft_events",
          filter: `draft_id=eq.${draftId}`,
        },
        refresh,
      )
      .subscribe((channelStatus) => {
        setStatus(
          channelStatus === "SUBSCRIBED"
            ? "connected"
            : channelStatus === "CHANNEL_ERROR" ||
                channelStatus === "TIMED_OUT" ||
                channelStatus === "CLOSED"
              ? "offline"
              : "connecting",
        );
        if (channelStatus === "SUBSCRIBED") refresh();
      });

    const onVisible = () => {
      if (document.visibilityState === "visible") refresh();
    };
    document.addEventListener("visibilitychange", onVisible);

    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      if (timer.current) clearTimeout(timer.current);
      void supabase.removeChannel(channel);
    };
  }, [draftId, router]);

  return (
    <button
      type="button"
      onClick={() => router.refresh()}
      className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 py-1.5 text-xs text-slate-300"
      title="Refresh board"
    >
      <span
        className={`h-2 w-2 rounded-full ${status === "connected" ? "bg-emerald-400" : status === "offline" ? "bg-red-400" : "animate-pulse bg-amber-300"}`}
      />
      {status === "connected"
        ? "Live"
        : status === "offline"
          ? "Refresh"
          : "Connecting"}
    </button>
  );
}
