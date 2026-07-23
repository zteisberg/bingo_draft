import "server-only";

import {
  womGroupDetailsSchema,
  womGroupSearchSchema,
  type WomGroupDetails,
  type WomGroupSummary,
} from "@/lib/wom/schemas";

const WOM_BASE_URL = "https://api.wiseoldman.net/v2";

export class WomApiError extends Error {
  constructor(
    message: string,
    public readonly code:
      | "not_found"
      | "rate_limited"
      | "timeout"
      | "invalid_response"
      | "upstream_error",
    public readonly retryAfter?: string,
  ) {
    super(message);
    this.name = "WomApiError";
  }
}

async function womFetch(path: string): Promise<unknown> {
  const headers = new Headers({
    Accept: "application/json",
    "User-Agent":
      process.env.WOM_USER_AGENT || "osrs-bingo-draft/0.1 (unconfigured)",
  });

  if (process.env.WOM_API_KEY) {
    headers.set("x-api-key", process.env.WOM_API_KEY);
  }

  let response: Response;
  try {
    response = await fetch(`${WOM_BASE_URL}${path}`, {
      headers,
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });
  } catch (error) {
    if (error instanceof Error && error.name === "TimeoutError") {
      throw new WomApiError(
        "Wise Old Man took too long to respond.",
        "timeout",
      );
    }
    throw new WomApiError("Could not reach Wise Old Man.", "upstream_error");
  }

  if (response.status === 404) {
    throw new WomApiError("Wise Old Man group not found.", "not_found");
  }
  if (response.status === 429) {
    throw new WomApiError(
      "Wise Old Man rate limit reached.",
      "rate_limited",
      response.headers.get("Retry-After") || undefined,
    );
  }
  if (!response.ok) {
    throw new WomApiError(
      `Wise Old Man returned HTTP ${response.status}.`,
      "upstream_error",
    );
  }

  try {
    return await response.json();
  } catch {
    throw new WomApiError(
      "Wise Old Man returned invalid JSON.",
      "invalid_response",
    );
  }
}

export async function searchWomGroups(
  name: string,
): Promise<WomGroupSummary[]> {
  const payload = await womFetch(
    `/groups?name=${encodeURIComponent(name)}&limit=10`,
  );
  const result = womGroupSearchSchema.safeParse(payload);
  if (!result.success) {
    throw new WomApiError(
      "Wise Old Man group search response changed unexpectedly.",
      "invalid_response",
    );
  }
  return result.data;
}

export async function getWomGroup(id: number): Promise<WomGroupDetails> {
  const payload = await womFetch(`/groups/${id}`);
  const result = womGroupDetailsSchema.safeParse(payload);
  if (!result.success) {
    throw new WomApiError(
      "Wise Old Man group response changed unexpectedly.",
      "invalid_response",
    );
  }
  return result.data;
}
