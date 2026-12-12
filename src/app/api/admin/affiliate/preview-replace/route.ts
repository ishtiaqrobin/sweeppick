import { NextResponse } from "next/server";
import { apiError, requireAdminApi } from "@/lib/api-auth";
import { previewTagReplace } from "@/lib/bulk-tag-replace";
import { bulkTagReplaceInputSchema } from "@/lib/validators";

export async function POST(request: Request) {
  const auth = await requireAdminApi(request);
  if (!auth.ok) return auth.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return apiError("VALIDATION_ERROR", "Invalid JSON body.", 422);
  }

  const parsed = bulkTagReplaceInputSchema.safeParse(body);
  if (!parsed.success) {
    return apiError("VALIDATION_ERROR", "Invalid tag format.", 422, parsed.error.flatten());
  }

  const preview = await previewTagReplace(auth.db, parsed.data.oldTag);
  return NextResponse.json({
    postsAffected: preview.postsAffected,
    linksAffected: preview.linksAffected,
    sample: preview.sampleSlugs,
  });
}

