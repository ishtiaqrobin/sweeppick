import { NextResponse } from "next/server";
import { apiError, requireAdminApi } from "@/lib/api-auth";
import { signPreviewToken } from "@/lib/preview-token";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdminApi(request);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const postId = Number(id);
  if (!Number.isInteger(postId) || postId <= 0) {
    return apiError("VALIDATION_ERROR", "Invalid post ID.", 422);
  }
  if (!auth.env.SESSION_SECRET) {
    return apiError("INTERNAL", "SESSION_SECRET is not configured.", 500);
  }

  const token = await signPreviewToken(postId, auth.env.SESSION_SECRET);
  return NextResponse.json({
    url: `/preview/${postId}?token=${encodeURIComponent(token)}`,
    expiresInDays: 7,
  });
}
