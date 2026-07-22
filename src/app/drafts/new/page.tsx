import { redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { AppHeader } from "@/components/app-header";
import { CreateDraftForm } from "@/components/drafts/create-draft-form";
import { getIsAdmin } from "@/lib/auth/capabilities";
import { requireUser } from "@/lib/auth/require-user";

export default async function NewDraftPage() {
  const { supabase, user } = await requireUser();
  if (!(await getIsAdmin(supabase))) redirect("/");
  const { data: profile } = await supabase
    .from("profiles")
    .select("discord_global_name, discord_username")
    .eq("user_id", user.id)
    .maybeSingle();

  return (
    <div className="min-h-screen">
      <AppHeader
        userName={
          profile?.discord_global_name || profile?.discord_username || "Admin"
        }
      />
      <main className="mx-auto max-w-3xl px-5 py-10">
        <Link
          href="/"
          className="mb-7 inline-flex items-center gap-2 text-sm text-slate-400 hover:text-white"
        >
          <ArrowLeft className="h-4 w-4" /> Back to drafts
        </Link>
        <div className="mb-8">
          <p className="text-sm font-semibold uppercase tracking-[0.2em] text-amber-300">
            Commissioner setup
          </p>
          <h1 className="mt-2 text-4xl font-bold tracking-tight text-white">
            Create a new draft
          </h1>
          <p className="mt-3 text-slate-400">
            Choose the team format and import a snapshot of your Wise Old Man
            group. You can curate the pool before going live.
          </p>
        </div>
        <section className="rounded-3xl border border-white/10 bg-white/[0.035] p-6 sm:p-8">
          <CreateDraftForm />
        </section>
      </main>
    </div>
  );
}
