import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { apiError, requireAdminApi } from "@/lib/api-auth";
import { undoTagChange } from "@/lib/bulk-tag-replace";

export async function POST(request: Request) {
  const auth = await requireAdminApi(request);
  if (!auth.ok) return auth.response;

  let body: { logId?: number };
  try {
    body = await request.json();
  } catch {
    return apiError("VALIDATION_ERROR", "Invalid JSON body.", 422);
  }

  if (!body.logId || !Number.isInteger(body.logId)) {
    return apiError("VALIDATION_ERROR", "Valid logId is required.", 422);
  }

  const result = await undoTagChange(auth.db, body.logId, auth.user.id);
  if (!result.restored) {
    return apiError("NOT_FOUND", "Log entry not found or cannot be undone.", 404);
  }

  revalidatePath("/", "layout");
  return NextResponse.json({ ok: true, restored: true });
}

