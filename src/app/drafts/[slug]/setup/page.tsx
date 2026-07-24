import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft, Clock3 } from "lucide-react";
import { AppHeader } from "@/components/app-header";
import { RealtimeDraftSync } from "@/components/drafts/live/realtime-draft-sync";
import { DraftSetupWorkspace } from "@/components/drafts/setup/draft-setup-workspace";
import { getDraftView } from "@/lib/drafts/queries";

export default async function DraftSetupPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ import?: string }>;
}) {
  const { slug } = await params;
  const importFailed = (await searchParams).import === "failed";
  const view = await getDraftView(slug);
  if (view.draft.status === "live" || view.draft.status === "paused") {
    redirect(`/drafts/${slug}`);
  }
  if (view.draft.status === "completed") {
    redirect(`/drafts/${slug}/results`);
  }
  const currentProfile = view.profiles.find(
    (profile) => profile.user_id === view.currentUserId,
  );

  return (
    <div className="min-h-screen">
      <AppHeader
        userName={
          currentProfile?.discord_global_name ||
          currentProfile?.discord_username ||
          null
        }
      />
      <main className="mx-auto max-w-7xl px-5 py-8 sm:py-10">
        <Link
          href="/"
          className="mb-6 inline-flex items-center gap-2 text-sm text-slate-400 hover:text-white"
        >
          <ArrowLeft className="h-4 w-4" /> All drafts
        </Link>
        <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-sm font-semibold uppercase tracking-[0.2em] text-sky-300">
              Setup ·{" "}
              {view.draft.import_source === "text"
                ? "Text import"
                : view.draft.wom_group_name}
            </p>
            <h1 className="mt-2 text-4xl font-bold text-white">
              {view.draft.name}
            </h1>
            <p className="mt-2 text-slate-400">
              {view.draft.team_count} teams · draft until the curated pool is
              empty
            </p>
          </div>
          <div className="flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-4 py-2 text-sm text-slate-300">
            <Clock3 className="h-4 w-4 text-sky-300" /> Waiting to start
          </div>
        </div>

        {importFailed ? (
          <p className="mb-5 rounded-xl border border-amber-300/20 bg-amber-300/10 p-4 text-sm text-amber-100">
            The draft was created, but the initial clan import did not finish.
            Use Refresh WOM below to retry without creating another draft.
          </p>
        ) : null}
        <div className="mb-4">
          <RealtimeDraftSync draftId={view.draft.id} />
        </div>
        <DraftSetupWorkspace view={view} />
      </main>
    </div>
  );
}
