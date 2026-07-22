import { getDraftView } from "@/lib/drafts/queries";
import { buildDraftCsv } from "@/lib/exports/csv";

export async function GET(
  _request: Request,
  context: { params: Promise<{ slug: string }> },
) {
  const { slug } = await context.params;
  const view = await getDraftView(slug);
  return new Response(buildDraftCsv(view), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${view.draft.slug}-results.csv"`,
      "Cache-Control": "private, no-store",
    },
  });
}
