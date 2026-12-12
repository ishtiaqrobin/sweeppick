import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { apiError, requireAdminApi } from "@/lib/api-auth";
import { toggleAffiliateMode } from "@/lib/bulk-tag-replace";
import { affiliateToggleInputSchema } from "@/lib/validators";

export async function POST(request: Request) {
  const auth = await requireAdminApi(request);
  if (!auth.ok) return auth.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return apiError("VALIDATION_ERROR", "Invalid JSON body.", 422);
  }

  const parsed = affiliateToggleInputSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(
      "VALIDATION_ERROR",
      "Confirmation keyword is required (DISABLE or ENABLE).",
      422,
      parsed.error.flatten()
    );
  }

  if (parsed.data.mode === "disabled" && parsed.data.confirm !== "DISABLE") {
    return apiError("VALIDATION_ERROR", "Type DISABLE to confirm emergency disable.", 422);
  }
  if (parsed.data.mode === "active" && parsed.data.confirm !== "ENABLE") {
    return apiError("VALIDATION_ERROR", "Type ENABLE to re-enable affiliate tags.", 422);
  }

  const result = await toggleAffiliateMode(auth.db, parsed.data.mode, auth.user.id);
  revalidatePath("/", "layout");

  return NextResponse.json({ ok: true, mode: result.mode, logId: result.logId });
}

