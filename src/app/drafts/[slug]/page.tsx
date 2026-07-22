import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { AppHeader } from "@/components/app-header";
import { LiveDraftBoard } from "@/components/drafts/live/live-draft-board";
import { getDraftView } from "@/lib/drafts/queries";

export default async function LiveDraftPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const view = await getDraftView(slug);
  if (view.draft.status === "setup") redirect(`/drafts/${slug}/setup`);
  if (view.draft.status === "completed") redirect(`/drafts/${slug}/results`);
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
      <main className="mx-auto max-w-7xl px-5 py-8">
        <div className="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <Link
              href="/"
              className="mb-3 inline-flex items-center gap-2 text-sm text-slate-400 hover:text-white"
            >
              <ArrowLeft className="h-4 w-4" /> All drafts
            </Link>
            <h1 className="text-3xl font-bold text-white sm:text-4xl">
              {view.draft.name}
            </h1>
            <p className="mt-2 text-slate-400">
              {view.draft.wom_group_name} · Snake draft
            </p>
          </div>
        </div>
        <LiveDraftBoard view={view} />
      </main>
    </div>
  );
}
