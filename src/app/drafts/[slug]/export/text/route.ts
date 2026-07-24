import { buildDraftText } from "@/lib/exports/text";
import { getDraftView } from "@/lib/drafts/queries";

export async function GET(
  _request: Request,
  context: { params: Promise<{ slug: string }> },
) {
  const { slug } = await context.params;
  const view = await getDraftView(slug);

  return new Response(buildDraftText(view), {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Content-Disposition": `attachment; filename="${view.draft.slug}-draft.txt"`,
      "Cache-Control": "private, no-store",
    },
  });
}
