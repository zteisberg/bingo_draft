import Link from "next/link";
import { ArrowLeft, Crown, Download, Trophy } from "lucide-react";
import { AppHeader } from "@/components/app-header";
import { CompletedDraftControls } from "@/components/drafts/results/completed-draft-controls";
import { DiscordExport } from "@/components/drafts/results/discord-export";
import { FantasyDraftControls } from "@/components/drafts/results/fantasy-draft-controls";
import { getDraftView } from "@/lib/drafts/queries";
import { buildDiscordDraft } from "@/lib/exports/discord";

export default async function ResultsPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const view = await getDraftView(slug);
  const currentProfile = view.profiles.find(
    (profile) => profile.user_id === view.currentUserId,
  );
  const mainDraft = view.relatedDrafts.find(
    (draft) => draft.id === (view.draft.parent_draft_id || view.draft.id),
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
      <main className="mx-auto max-w-6xl px-5 py-9">
        <Link
          href="/"
          className="inline-flex items-center gap-2 text-sm text-slate-400 hover:text-white"
        >
          <ArrowLeft className="h-4 w-4" /> All drafts
        </Link>
        <div className="mt-7 rounded-3xl border border-amber-300/20 bg-gradient-to-br from-amber-300/10 to-violet-400/5 p-7 sm:p-10">
          <Trophy className="h-9 w-9 text-amber-300" />
          <p className="mt-5 text-sm font-semibold uppercase tracking-[0.2em] text-amber-300">
            {view.draft.status === "completed"
              ? "Final results"
              : "Current rosters"}
          </p>
          <div className="mt-2 flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
            <div>
              <h1 className="text-4xl font-bold text-white sm:text-5xl">
                {view.draft.name}
              </h1>
              <p className="mt-3 text-slate-300">
                {view.draft.wom_group_name} · {view.picks.length} drafted
                players
              </p>
              {view.draft.parent_draft_id && mainDraft ? (
                <Link href={`/drafts/${mainDraft.slug}/results`} className="mt-2 inline-block text-sm font-semibold text-violet-300 hover:text-violet-200">
                  Fantasy draft of {mainDraft.name}
                </Link>
              ) : null}
            </div>
            <div className="flex flex-col gap-3">
              <a
                href={`/drafts/${slug}/export/text`}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-amber-400 px-4 py-3 font-bold text-slate-950 hover:bg-amber-300"
              >
                <Download className="h-5 w-5" /> Export draft list
              </a>
              <a
                href={`/drafts/${slug}/export/csv`}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-white px-4 py-3 font-bold text-slate-950 hover:bg-slate-100"
              >
                <Download className="h-5 w-5" /> Download CSV
              </a>
              {view.isAdmin &&
              view.draft.status === "completed" &&
              view.picks.length ? (
                <CompletedDraftControls
                  draftId={view.draft.id}
                  slug={view.draft.slug}
                  stateVersion={view.draft.state_version}
                />
              ) : null}
            </div>
          </div>
        </div>

        <section className="mt-8 grid gap-5 md:grid-cols-2">
          {view.teams.map((team) => {
            const picks = view.picks.filter((pick) => pick.team_id === team.id);
            return (
              <article
                key={team.id}
                className="rounded-2xl border border-white/10 bg-white/[0.035] p-6"
              >
                <div className="flex items-start justify-between gap-3">
                  <h2 className="text-2xl font-bold text-white">{team.name}</h2>
                  {view.draft.parent_draft_id ? (
                    <span className="rounded-full bg-violet-400/10 px-3 py-1 text-lg font-black text-violet-200">{team.score ?? 0} pts</span>
                  ) : null}
                </div>
                <p className="mt-1 text-sm text-slate-500">
                  Captain:{" "}
                  {team.captain?.discord_global_name ||
                    team.captain?.discord_username ||
                    team.captainMember?.display_name ||
                    "Unassigned"}
                </p>
                <ol className="mt-5 space-y-2">
                  <ResultPlayer
                    name={team.captainMember?.display_name || "Unassigned"}
                    rank={team.captainMember?.clan_rank}
                    note="Captain"
                    captain
                    points={view.draft.parent_draft_id ? team.captainMember?.points : undefined}
                  />
                  {picks.map((pick, index) => (
                    <ResultPlayer
                      key={pick.id}
                      position={index + 1}
                      name={pick.member?.display_name || "Unknown"}
                      rank={pick.member?.clan_rank}
                      note={`#${pick.pick_number} overall`}
                      points={view.draft.parent_draft_id ? pick.member?.points : undefined}
                    />
                  ))}
                </ol>
              </article>
            );
          })}
        </section>

        {!view.draft.parent_draft_id ? <FantasyDraftControls view={view} /> : null}

        <section className="mt-10">
          <h2 className="text-2xl font-bold text-white">Share in Discord</h2>
          <p className="mt-2 mb-5 text-slate-400">
            Copy the formatted roster messages directly into your event channel.
          </p>
          <DiscordExport chunks={buildDiscordDraft(view)} />
        </section>
      </main>
    </div>
  );
}

function ResultPlayer({
  position,
  name,
  rank,
  note,
  captain = false,
  points,
}: {
  position?: number;
  name: string;
  rank?: string;
  note: string;
  captain?: boolean;
  points?: number;
}) {
  return (
    <li className="flex items-center gap-3 rounded-xl bg-slate-950/60 px-4 py-3">
      {captain ? (
        <Crown className="h-4 w-6 text-amber-300" />
      ) : (
        <span className="w-6 text-center font-mono text-sm text-slate-600">
          {position}
        </span>
      )}
      <span className="min-w-0 flex-1">
        <span className="block truncate font-semibold text-white">{name}</span>
        {rank ? (
          <span className="block truncate text-xs capitalize text-slate-500">
            {rank.replaceAll("_", " ")}
          </span>
        ) : null}
      </span>
      <span className="text-right text-xs text-slate-500">
        {points !== undefined ? <strong className="block text-sm text-violet-200">{points} pts</strong> : null}
        {note}
      </span>
    </li>
  );
}
