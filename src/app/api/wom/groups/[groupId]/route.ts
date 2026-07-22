import { NextResponse } from "next/server";
import { getApiAdmin } from "@/lib/auth/api-auth";
import { getWomGroup, WomApiError } from "@/lib/wom/client";
import { normalizeGroupMembers } from "@/lib/wom/normalize";

export async function GET(
  _request: Request,
  context: { params: Promise<{ groupId: string }> },
) {
  const { user, isAdmin } = await getApiAdmin();
  if (!user)
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!isAdmin)
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const { groupId } = await context.params;
  const id = Number(groupId);
  if (!Number.isSafeInteger(id) || id <= 0) {
    return NextResponse.json({ error: "Invalid group ID." }, { status: 400 });
  }

  try {
    const group = await getWomGroup(id);
    return NextResponse.json({
      group: { id: group.id, name: group.name },
      members: normalizeGroupMembers(group),
    });
  } catch (error) {
    if (error instanceof WomApiError) {
      const status =
        error.code === "not_found"
          ? 404
          : error.code === "rate_limited"
            ? 429
            : 502;
      return NextResponse.json(
        {
          error: error.message,
          code: error.code,
          retryAfter: error.retryAfter,
        },
        { status },
      );
    }
    throw error;
  }
}
