import { NextResponse } from "next/server";
import { z } from "zod";
import { deleteNotFoundEntry, getRecentNotFound } from "@/lib/admin-insights";
import { apiError, requireAdminApi } from "@/lib/api-auth";

// The not_found_log table is added by a separate migration; the helpers in
// admin-insights access it via raw SQL with try/catch, so this route stays
// safe to deploy before that migration runs.

const deleteSchema = z.object({
  path: z.string().trim().min(1).max(2048).startsWith("/"),
});

export async function GET(request: Request) {
  const auth = await requireAdminApi(request);
  if (!auth.ok) return auth.response;

  const report = await getRecentNotFound(auth.db);
  return NextResponse.json({ notFound: report.rows, unavailable: report.unavailable });
}

/**
 * Clears one 404 log entry — used both for dismissing a row and for cleaning
 * up after a redirect has been created from it. Accepts { path } JSON body
 * or a ?path= query parameter.
 */
export async function DELETE(request: Request) {
  const auth = await requireAdminApi(request);
  if (!auth.ok) return auth.response;

  let candidate: unknown = new URL(request.url).searchParams.get("path");
  if (!candidate) {
    try {
      candidate = ((await request.json()) as { path?: unknown })?.path;
    } catch {
      candidate = null;
    }
  }

  const parsed = deleteSchema.safeParse({ path: candidate });
  if (!parsed.success) {
    return apiError("VALIDATION_ERROR", "A valid internal path is required.", 422);
  }

  try {
    const result = await deleteNotFoundEntry(auth.db, parsed.data.path);
    return NextResponse.json({ ok: true, tableMissing: result === "missing-table" });
  } catch {
    return apiError("INTERNAL", "Could not clear the 404 log entry.", 500);
  }
}
