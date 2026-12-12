import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { apiError, requireAdminApi } from "@/lib/api-auth";
import { bulkReplaceTag } from "@/lib/bulk-tag-replace";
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
  if (!parsed.success || !parsed.data.confirm) {
    return apiError(
      "VALIDATION_ERROR",
      "Valid oldTag, newTag, and confirm=true are required.",
      422
    );
  }

  if (parsed.data.oldTag === parsed.data.newTag) {
    return apiError("VALIDATION_ERROR", "oldTag and newTag must be different.", 422);
  }

  const result = await bulkReplaceTag(
    auth.db,
    parsed.data.oldTag,
    parsed.data.newTag,
    auth.user.id
  );

  revalidatePath("/", "layout");
  return NextResponse.json({
    ok: true,
    affected: result.affectedPosts,
    logId: result.logId,
  });
}

