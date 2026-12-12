import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { createDb, getCloudflareEnv } from "@/db";
import { adminUsers, sessions } from "@/db/schema";
import { apiError } from "@/lib/api-auth";
import {
  buildSessionCookieHeader,
  generateRandomHex,
  sha256Hex,
  signSessionToken,
  verifyPassword,
} from "@/lib/auth";
import { SESSION_TTL_SECONDS } from "@/lib/constants";
import { verifyCsrfOrigin } from "@/lib/csrf";
import {
  buildRateKey,
  checkRateLimit,
  getClientIp,
  resetRateLimit,
} from "@/lib/rate-limit";
import { adminLoginInputSchema } from "@/lib/validators";

export async function POST(request: Request) {
  if (!verifyCsrfOrigin(request)) {
    return apiError("FORBIDDEN", "Cross-origin login blocked.", 403);
  }

  const env = await getCloudflareEnv();
  if (!env.DB || !env.SESSION_SECRET) {
    return apiError("INTERNAL", "Server auth secrets are not configured.", 500);
  }

  const db = createDb(env.DB);
  const ip = getClientIp(request);
  const nowSec = Math.floor(Date.now() / 1000);
  const rateKey = await buildRateKey("login", ip);

  // Max 5 failed attempts per 15 min window
  const rate = await checkRateLimit(db, rateKey, 5, 900, 900, nowSec);
  if (!rate.allowed) {
    return apiError(
      "RATE_LIMITED",
      `Too many login attempts. Try again in ${Math.ceil(rate.retryAfterSec / 60)} minutes.`,
      429
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return apiError("VALIDATION_ERROR", "Invalid JSON body.", 422);
  }

  const parsed = adminLoginInputSchema.safeParse(body);
  if (!parsed.success) {
    return apiError("VALIDATION_ERROR", "Invalid email or password format.", 422);
  }

  const emailLower = parsed.data.email.trim().toLowerCase();
  const user = await db
    .select()
    .from(adminUsers)
    .where(eq(adminUsers.email, emailLower))
    .get();

  const passwordValid = user
    ? await verifyPassword(parsed.data.password, user.passwordHash)
    : false;

  if (!user || !passwordValid) {
    return apiError("UNAUTHORIZED", "Invalid email or password.", 401);
  }

  await resetRateLimit(db, rateKey);

  // Rotate existing sessions for this user and issue fresh session
  await db.delete(sessions).where(eq(sessions.userId, user.id));

  const sessionId = generateRandomHex(32);
  const expiresAt = nowSec + SESSION_TTL_SECONDS;
  const ipHash = (await sha256Hex(ip)).slice(0, 32);

  await db.insert(sessions).values({
    id: sessionId,
    userId: user.id,
    expiresAt,
    createdAt: nowSec,
    userAgent: request.headers.get("user-agent")?.slice(0, 200) ?? null,
    ipHash,
  });

  await db
    .update(adminUsers)
    .set({ lastLoginAt: nowSec })
    .where(eq(adminUsers.id, user.id));

  const signedToken = await signSessionToken(sessionId, expiresAt, env.SESSION_SECRET);
  const isProd = new URL(request.url).protocol === "https:";

  const response = NextResponse.json({
    ok: true,
    user: { id: user.id, email: user.email },
  });
  response.headers.set("Set-Cookie", buildSessionCookieHeader(signedToken, isProd));
  return response;
}

