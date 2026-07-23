import { Coffee, Shield } from "lucide-react";

export function BrandMark({ compact = false }: { compact?: boolean }) {
  return (
    <span className="inline-flex items-center gap-3">
      <span className="relative flex h-10 w-10 items-center justify-center rounded-xl border border-amber-200/30 bg-amber-400 text-slate-950 shadow-[0_8px_24px_rgba(215,168,74,0.2)]">
        <Shield className="h-6 w-6" />
        <Coffee className="absolute h-3.5 w-3.5" strokeWidth={2.5} />
      </span>
      {!compact ? (
        <span className="leading-none">
          <span className="font-display block text-base font-black tracking-wide text-white">
            CLAN OF DADS
          </span>
          <span className="mt-1 block text-[0.62rem] font-bold uppercase tracking-[0.24em] text-amber-300">
            Draft Room
          </span>
        </span>
      ) : null}
    </span>
  );
}
