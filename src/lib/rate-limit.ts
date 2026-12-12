import { eq } from "drizzle-orm";
import type { AppDatabase } from "@/db";
import { authRateLimits } from "@/db/schema";
import { sha256Hex } from "./auth";

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSec: number;
}

export function getClientIp(request: Request): string {
  return (
    request.headers.get("cf-connecting-ip") ||
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    "127.0.0.1"
  );
}

export async function buildRateKey(prefix: string, rawIdentifier: string): Promise<string> {
  const hashed = await sha256Hex(rawIdentifier);
  return `${prefix}:${hashed.slice(0, 32)}`;
}

export async function checkRateLimit(
  db: AppDatabase,
  rateKey: string,
  maxAttempts: number,
  windowSec: number,
  lockoutSec: number = windowSec,
  nowSec: number = Math.floor(Date.now() / 1000)
): Promise<RateLimitResult> {
  const existing = await db
    .select()
    .from(authRateLimits)
    .where(eq(authRateLimits.rateKey, rateKey))
    .get();

  if (existing && existing.lockedUntil > nowSec) {
    return {
      allowed: false,
      remaining: 0,
      retryAfterSec: existing.lockedUntil - nowSec,
    };
  }

  if (!existing || nowSec - existing.windowStart >= windowSec) {
    await db
      .insert(authRateLimits)
      .values({
        rateKey,
        attempts: 1,
        windowStart: nowSec,
        lockedUntil: 0,
      })
      .onConflictDoUpdate({
        target: authRateLimits.rateKey,
        set: {
          attempts: 1,
          windowStart: nowSec,
          lockedUntil: 0,
        },
      });

    return {
      allowed: true,
      remaining: Math.max(0, maxAttempts - 1),
      retryAfterSec: 0,
    };
  }

  const nextAttempts = existing.attempts + 1;
  if (nextAttempts > maxAttempts) {
    const lockedUntil = nowSec + lockoutSec;
    await db
      .update(authRateLimits)
      .set({ attempts: nextAttempts, lockedUntil })
      .where(eq(authRateLimits.rateKey, rateKey));

    return {
      allowed: false,
      remaining: 0,
      retryAfterSec: lockoutSec,
    };
  }

  await db
    .update(authRateLimits)
    .set({ attempts: nextAttempts })
    .where(eq(authRateLimits.rateKey, rateKey));

  return {
    allowed: true,
    remaining: Math.max(0, maxAttempts - nextAttempts),
    retryAfterSec: 0,
  };
}

export async function resetRateLimit(db: AppDatabase, rateKey: string): Promise<void> {
  await db.delete(authRateLimits).where(eq(authRateLimits.rateKey, rateKey));
}

