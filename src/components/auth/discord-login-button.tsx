"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";

export function DiscordLoginButton() {
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function signIn() {
    setPending(true);
    setError(null);

    const supabase = createClient();
    const redirectTo = `${window.location.origin}/auth/callback`;
    const { error: signInError } = await supabase.auth.signInWithOAuth({
      provider: "discord",
      options: { redirectTo },
    });

    if (signInError) {
      setError(signInError.message);
      setPending(false);
    }
  }

  return (
    <div className="space-y-3">
      <button
        type="button"
        onClick={signIn}
        disabled={pending}
        className="w-full rounded-xl bg-[#5865F2] px-5 py-3 font-semibold text-white shadow-lg shadow-indigo-950/20 transition hover:bg-[#4752c4] disabled:cursor-wait disabled:opacity-70"
      >
        {pending ? "Opening Discord…" : "Continue with Discord"}
      </button>
      {error ? <p className="text-sm text-red-300">{error}</p> : null}
    </div>
  );
}
