import { NextResponse } from "next/server";
import { getDraftView } from "@/lib/drafts/queries";
import { buildDiscordDraft } from "@/lib/exports/discord";

export async function GET(
  _request: Request,
  context: { params: Promise<{ slug: string }> },
) {
  const { slug } = await context.params;
  const view = await getDraftView(slug);
  return NextResponse.json({ messages: buildDiscordDraft(view) });
}
