"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { draftErrorMessage } from "@/lib/drafts/errors";
import { createClient } from "@/lib/supabase/client";
import type { Database } from "@/lib/supabase/database.types";

type Functions = Database["public"]["Functions"];
type RpcName = keyof Functions;
type VersionedRpcName = {
  [Name in RpcName]: "p_expected_version" extends keyof Functions[Name]["Args"]
    ? Name
    : never;
}[RpcName];
type VersionedArgs<Name extends VersionedRpcName> = Omit<
  Functions[Name]["Args"],
  "p_expected_version"
>;

type MutationOptions = {
  timeoutMs?: number;
};

type CommandOptions = {
  refresh?: boolean;
};

function needsReconciliation(error: unknown) {
  const message =
    typeof error === "object" && error && "message" in error
      ? String(error.message)
      : "";
  return (
    message.includes("stale_state") ||
    message.includes("AbortError") ||
    message.includes("TimeoutError") ||
    message.toLowerCase().includes("signal timed out")
  );
}

export function useDraftMutation(
  stateVersion: number,
  { timeoutMs = 12_000 }: MutationOptions = {},
) {
  const router = useRouter();
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const versionRef = useRef(stateVersion);
  const activeRef = useRef(false);
  const mountedRef = useRef(true);

  useEffect(() => {
    versionRef.current = stateVersion;
  }, [stateVersion]);

  useEffect(() => {
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const command = useCallback(
    async <Name extends VersionedRpcName>(
      key: string,
      rpc: Name,
      args: VersionedArgs<Name>,
      { refresh = true }: CommandOptions = {},
    ) => {
      if (activeRef.current) return false;

      activeRef.current = true;
      setPending(key);
      setError(null);

      try {
        const rpcArgs = {
          ...args,
          p_expected_version: versionRef.current,
        } as Functions[Name]["Args"];
        const { data, error: commandError } = await createClient()
          .rpc(rpc, rpcArgs)
          .abortSignal(AbortSignal.timeout(timeoutMs));

        if (commandError) throw commandError;

        const snapshot = data as { state_version?: unknown } | null;
        if (typeof snapshot?.state_version === "number") {
          versionRef.current = snapshot.state_version;
        }

        if (refresh) router.refresh();
        return true;
      } catch (commandError) {
        if (mountedRef.current) setError(draftErrorMessage(commandError));
        if (needsReconciliation(commandError)) router.refresh();
        return false;
      } finally {
        activeRef.current = false;
        if (mountedRef.current) setPending(null);
      }
    },
    [router, timeoutMs],
  );

  return {
    command,
    pending,
    error,
    clearError: () => setError(null),
    reportError: (commandError: unknown) =>
      setError(draftErrorMessage(commandError)),
  };
}
