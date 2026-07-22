import Link from "next/link";
import { DraftingCompass, Radio, ShieldCheck } from "lucide-react";
import { DiscordLoginButton } from "@/components/auth/discord-login-button";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const { error } = await searchParams;
  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden px-5 py-16">
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_left,rgba(217,164,65,0.18),transparent_34%),radial-gradient(circle_at_bottom_right,rgba(88,101,242,0.16),transparent_32%)]" />
      <section className="relative w-full max-w-md rounded-3xl border border-white/10 bg-slate-950/80 p-7 shadow-2xl shadow-black/40 backdrop-blur sm:p-9">
        <div className="mb-8 flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-400 text-slate-950 shadow-lg shadow-amber-400/20">
          <DraftingCompass className="h-7 w-7" aria-hidden="true" />
        </div>
        <p className="mb-2 text-sm font-semibold uppercase tracking-[0.24em] text-amber-300">
          OSRS Bingo
        </p>
        <h1 className="text-4xl font-bold tracking-tight text-white">
          Draft night, without the spreadsheet chaos.
        </h1>
        <p className="mt-4 leading-7 text-slate-300">
          Captains sign in to make picks, while commissioners keep the draft
          moving. Spectators can watch the board without an account.
        </p>

        <div className="my-8 grid grid-cols-2 gap-3 text-sm text-slate-300">
          <div className="rounded-xl border border-white/10 bg-white/5 p-3">
            <Radio
              className="mb-2 h-5 w-5 text-emerald-300"
              aria-hidden="true"
            />
            Live updates
          </div>
          <div className="rounded-xl border border-white/10 bg-white/5 p-3">
            <ShieldCheck
              className="mb-2 h-5 w-5 text-sky-300"
              aria-hidden="true"
            />
            Discord identity
          </div>
        </div>

        {error ? (
          <p className="mb-4 rounded-xl border border-red-400/20 bg-red-400/10 p-3 text-sm text-red-200">
            Discord sign-in could not be completed. Please try again.
          </p>
        ) : null}
        <DiscordLoginButton />
        <Link
          href="/"
          className="mt-4 block text-center text-sm font-semibold text-slate-400 hover:text-white"
        >
          Continue as a spectator
        </Link>
      </section>
    </main>
  );
}
