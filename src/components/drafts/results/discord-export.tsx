"use client";

import { useState } from "react";
import { Check, Clipboard } from "lucide-react";

export function DiscordExport({ chunks }: { chunks: string[] }) {
  const [copied, setCopied] = useState<number | null>(null);

  return (
    <div className="space-y-3">
      {chunks.map((chunk, index) => (
        <div
          key={index}
          className="rounded-xl border border-white/10 bg-slate-950 p-4"
        >
          <div className="mb-3 flex items-center justify-between gap-3">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Discord message {index + 1} of {chunks.length}
            </span>
            <button
              type="button"
              onClick={async () => {
                await navigator.clipboard.writeText(chunk);
                setCopied(index);
                setTimeout(() => setCopied(null), 1500);
              }}
              className="inline-flex items-center gap-2 rounded-lg bg-[#5865F2] px-3 py-2 text-xs font-semibold text-white"
            >
              {copied === index ? (
                <Check className="h-4 w-4" />
              ) : (
                <Clipboard className="h-4 w-4" />
              )}
              {copied === index ? "Copied" : "Copy"}
            </button>
          </div>
          <pre className="whitespace-pre-wrap font-sans text-sm leading-6 text-slate-300">
            {chunk}
          </pre>
        </div>
      ))}
    </div>
  );
}
