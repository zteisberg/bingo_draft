import Link from "next/link";
import { BrandMark } from "@/components/brand-mark";
import { UserMenu } from "@/components/auth/user-menu";

export function AppHeader({ userName }: { userName?: string | null }) {
  return (
    <header className="sticky top-0 z-30 border-b border-amber-100/10 bg-[#090d12]/88 backdrop-blur-xl">
      <div className="mx-auto flex max-w-7xl items-center justify-between px-5 py-3.5">
        <Link href="/" aria-label="Clan of Dads Draft Room home">
          <BrandMark />
        </Link>
        {userName ? (
          <UserMenu name={userName} />
        ) : (
          <Link
            href="/login"
            className="inline-flex min-h-11 items-center rounded-lg border border-white/10 px-3 py-2 text-sm font-semibold text-slate-200 transition hover:border-amber-300/25 hover:bg-white/10"
          >
            Captain/admin sign in
          </Link>
        )}
      </div>
    </header>
  );
}
