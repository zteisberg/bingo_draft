import { NextResponse } from "next/server";
import { getApiAdmin } from "@/lib/auth/api-auth";
import { searchWomGroups, WomApiError } from "@/lib/wom/client";

export async function GET(request: Request) {
  const { user, isAdmin } = await getApiAdmin();
  if (!user)
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!isAdmin)
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const query = new URL(request.url).searchParams.get("name")?.trim() || "";
  if (query.length < 2) {
    return NextResponse.json(
      { error: "Enter at least two characters." },
      { status: 400 },
    );
  }

  try {
    return NextResponse.json({ groups: await searchWomGroups(query) });
  } catch (error) {
    if (error instanceof WomApiError) {
      return NextResponse.json(
        {
          error: error.message,
          code: error.code,
          retryAfter: error.retryAfter,
        },
        { status: error.code === "rate_limited" ? 429 : 502 },
      );
    }
    throw error;
  }
}
