import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

function safeNext(value: string | null, origin: string) {
  if (!value || value.includes("\\")) return "/";
  const candidate = new URL(value, origin);
  if (candidate.origin !== origin) return "/";
  return `${candidate.pathname}${candidate.search}${candidate.hash}`;
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const next = safeNext(url.searchParams.get("next"), url.origin);

  if (!code) {
    return NextResponse.redirect(
      new URL("/login?error=missing_code", url.origin),
    );
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.exchangeCodeForSession(code);

  if (error) {
    return NextResponse.redirect(
      new URL("/login?error=oauth_callback", url.origin),
    );
  }

  const { error: profileError } = await supabase.rpc("sync_my_profile");
  if (profileError) {
    await supabase.auth.signOut();
    return NextResponse.redirect(
      new URL("/login?error=profile_sync", url.origin),
    );
  }

  return NextResponse.redirect(new URL(next, url.origin));
}
