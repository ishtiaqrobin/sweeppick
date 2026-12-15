import { eq, ne, and } from "drizzle-orm";
import { NextResponse } from "next/server";
import { adminUsers, sessions } from "@/db/schema";
import { apiError, requireAdminApi } from "@/lib/api-auth";
import { hashPassword, verifyPassword } from "@/lib/auth";
import {
  buildRateKey,
  checkRateLimit,
  getClientIp,
  resetRateLimit,
} from "@/lib/rate-limit";
import { changePasswordInputSchema } from "@/lib/validators";

export async function POST(request: Request) {
  const auth = await requireAdminApi(request);
  if (!auth.ok) return auth.response;
  const { db, user, sessionId } = auth;

  const nowSec = Math.floor(Date.now() / 1000);
  const rateKey = await buildRateKey("change-password", getClientIp(request));
  // Max 5 attempts per 15 min window, same as login.
  const rate = await checkRateLimit(db, rateKey, 5, 900, 900, nowSec);
  if (!rate.allowed) {
    return apiError(
      "RATE_LIMITED",
      `Too many attempts. Try again in ${Math.ceil(rate.retryAfterSec / 60)} minutes.`,
      429
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return apiError("VALIDATION_ERROR", "Invalid JSON body.", 422);
  }

  const parsed = changePasswordInputSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(
      "VALIDATION_ERROR",
      parsed.error.issues[0]?.message ?? "Invalid password input.",
      422
    );
  }

  const currentValid = await verifyPassword(
    parsed.data.currentPassword,
    user.passwordHash
  );
  if (!currentValid) {
    return apiError("UNAUTHORIZED", "Current password is incorrect.", 401);
  }
  if (parsed.data.newPassword === parsed.data.currentPassword) {
    return apiError(
      "VALIDATION_ERROR",
      "New password must be different from the current password.",
      422
    );
  }

  const passwordHash = await hashPassword(parsed.data.newPassword);
  await db
    .update(adminUsers)
    .set({ passwordHash })
    .where(eq(adminUsers.id, user.id));

  // Sign out every other session; keep the current one alive.
  await db
    .delete(sessions)
    .where(and(eq(sessions.userId, user.id), ne(sessions.id, sessionId)));

  await resetRateLimit(db, rateKey);
  return NextResponse.json({ ok: true });
}
