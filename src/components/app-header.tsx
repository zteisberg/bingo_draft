import Link from "next/link";
import { DraftingCompass } from "lucide-react";
import { UserMenu } from "@/components/auth/user-menu";

export function AppHeader({ userName }: { userName?: string | null }) {
  return (
    <header className="border-b border-white/10 bg-slate-950/80 backdrop-blur">
      <div className="mx-auto flex max-w-7xl items-center justify-between px-5 py-4">
        <Link href="/" className="flex items-center gap-3 font-bold text-white">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-400 text-slate-950">
            <DraftingCompass className="h-5 w-5" />
          </span>
          Bingo Draft
        </Link>
        {userName ? (
          <UserMenu name={userName} />
        ) : (
          <Link
            href="/login"
            className="rounded-lg border border-white/10 px-3 py-2 text-sm font-semibold text-slate-200 transition hover:bg-white/10"
          >
            Captain/admin sign in
          </Link>
        )}
      </div>
    </header>
  );
}
