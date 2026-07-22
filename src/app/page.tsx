import Link from "next/link";
import { Plus, Radio } from "lucide-react";
import { AppHeader } from "@/components/app-header";
import { DraftCard } from "@/components/drafts/draft-card";
import { listDrafts } from "@/lib/drafts/queries";

export default async function HomePage() {
  const { drafts, isAdmin, user, profile } = await listDrafts();
  const name =
    profile?.discord_global_name ||
    profile?.discord_username ||
    user?.email ||
    null;
  const active = drafts.filter((draft) => draft.status !== "completed");
  const completed = drafts.filter((draft) => draft.status === "completed");

  return (
    <div className="min-h-screen">
      <AppHeader userName={name} />
      <main className="mx-auto max-w-7xl px-5 py-10 sm:py-14">
        <div className="flex flex-col justify-between gap-6 sm:flex-row sm:items-end">
          <div>
            <div className="mb-3 flex items-center gap-2 text-sm font-semibold uppercase tracking-[0.2em] text-emerald-300">
              <Radio className="h-4 w-4" /> Live draft room
            </div>
            <h1 className="text-4xl font-bold tracking-tight text-white sm:text-5xl">
              Pick the squad. Win the board.
            </h1>
            <p className="mt-4 max-w-2xl text-lg leading-8 text-slate-400">
              Import the clan from Wise Old Man, assign captains, and run a
              synchronized snake draft from any device.
            </p>
          </div>
          {isAdmin ? (
            <Link
              href="/drafts/new"
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-amber-400 px-5 py-3 font-bold text-slate-950 transition hover:bg-amber-300"
            >
              <Plus className="h-5 w-5" /> New draft
            </Link>
          ) : null}
        </div>

        <section className="mt-12">
          <div className="mb-5 flex items-center justify-between">
            <h2 className="text-xl font-bold text-white">Active drafts</h2>
            <span className="text-sm text-slate-500">
              {active.length} total
            </span>
          </div>
          {active.length ? (
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {active.map((draft) => (
                <DraftCard key={draft.id} draft={draft} />
              ))}
            </div>
          ) : (
            <div className="rounded-2xl border border-dashed border-white/15 px-6 py-12 text-center text-slate-400">
              {isAdmin
                ? "Create a draft to start assembling the bingo teams."
                : "No draft is currently being prepared."}
            </div>
          )}
        </section>

        {completed.length ? (
          <section className="mt-12">
            <h2 className="mb-5 text-xl font-bold text-white">Completed</h2>
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {completed.map((draft) => (
                <DraftCard key={draft.id} draft={draft} />
              ))}
            </div>
          </section>
        ) : null}
      </main>
    </div>
  );
}
