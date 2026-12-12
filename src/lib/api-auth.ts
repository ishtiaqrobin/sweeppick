import { and, eq, gt, isNull } from "drizzle-orm";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import {
  createDb,
  getCloudflareEnv,
  type AppCloudflareBindings,
  type AppDatabase,
} from "@/db";
import {
  adminUsers,
  apiKeys,
  sessions,
  type AdminUserRecord,
  type ApiKeyRecord,
} from "@/db/schema";
import {
  hashApiKey,
  timingSafeEqualHex,
  verifySessionToken,
} from "./auth";
import { SESSION_COOKIE_NAME } from "./constants";
import { verifyCsrfOrigin } from "./csrf";
import { buildRateKey, checkRateLimit } from "./rate-limit";

export type ApiErrorCode =
  | "UNAUTHORIZED"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "VALIDATION_ERROR"
  | "RATE_LIMITED"
  | "INTERNAL";

export function apiError(
  code: ApiErrorCode,
  message: string,
  status: number,
  details?: unknown
): NextResponse {
  return NextResponse.json(
    {
      error: {
        code,
        message,
        ...(details !== undefined ? { details } : {}),
      },
    },
    { status }
  );
}

function parseCookieValue(cookieHeader: string | null, name: string): string | null {
  if (!cookieHeader) return null;
  for (const part of cookieHeader.split(";")) {
    const [k, ...rest] = part.trim().split("=");
    if (k === name) {
      return rest.join("=");
    }
  }
  return null;
}

export async function requireAdminApi(
  request: Request
): Promise<
  | {
      ok: true;
      db: AppDatabase;
      env: AppCloudflareBindings;
      user: AdminUserRecord;
      sessionId: string;
    }
  | { ok: false; response: NextResponse }
> {
  if (!verifyCsrfOrigin(request)) {
    return {
      ok: false,
      response: apiError("FORBIDDEN", "Cross-origin request blocked by CSRF policy.", 403),
    };
  }

  const env = await getCloudflareEnv();
  const db = createDb(env.DB);
  const rawToken = parseCookieValue(request.headers.get("cookie"), SESSION_COOKIE_NAME);
  if (!rawToken || !env.SESSION_SECRET) {
    return {
      ok: false,
      response: apiError("UNAUTHORIZED", "Authentication required.", 401),
    };
  }

  const nowSec = Math.floor(Date.now() / 1000);
  const verified = await verifySessionToken(rawToken, env.SESSION_SECRET, nowSec);
  if (!verified) {
    return {
      ok: false,
      response: apiError("UNAUTHORIZED", "Invalid or expired session.", 401),
    };
  }

  const row = await db
    .select({
      session: sessions,
      user: adminUsers,
    })
    .from(sessions)
    .innerJoin(adminUsers, eq(adminUsers.id, sessions.userId))
    .where(and(eq(sessions.id, verified.sessionId), gt(sessions.expiresAt, nowSec)))
    .get();

  if (!row) {
    return {
      ok: false,
      response: apiError("UNAUTHORIZED", "Session is no longer active.", 401),
    };
  }

  return {
    ok: true,
    db,
    env,
    user: row.user,
    sessionId: row.session.id,
  };
}

export async function getServerAdminUser(): Promise<AdminUserRecord | null> {
  try {
    const cookieStore = await cookies();
    const rawToken = cookieStore.get(SESSION_COOKIE_NAME)?.value;
    if (!rawToken) return null;

    const env = await getCloudflareEnv();
    if (!env.DB || !env.SESSION_SECRET) return null;

    const nowSec = Math.floor(Date.now() / 1000);
    const verified = await verifySessionToken(rawToken, env.SESSION_SECRET, nowSec);
    if (!verified) return null;

    const db = createDb(env.DB);
    const row = await db
      .select({ user: adminUsers })
      .from(sessions)
      .innerJoin(adminUsers, eq(adminUsers.id, sessions.userId))
      .where(and(eq(sessions.id, verified.sessionId), gt(sessions.expiresAt, nowSec)))
      .get();

    return row?.user ?? null;
  } catch {
    return null;
  }
}

export async function requireV1BearerAuth(
  request: Request
): Promise<
  | {
      ok: true;
      db: AppDatabase;
      env: AppCloudflareBindings;
      apiKey: ApiKeyRecord;
    }
  | { ok: false; response: NextResponse }
> {
  const authHeader = request.headers.get("authorization") || "";
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  const rawKey = match?.[1]?.trim();

  if (!rawKey) {
    return {
      ok: false,
      response: apiError("UNAUTHORIZED", "Missing Bearer API key.", 401),
    };
  }

  const env = await getCloudflareEnv();
  if (!env.DB || !env.API_KEY_SALT) {
    return {
      ok: false,
      response: apiError("INTERNAL", "Server API key configuration missing.", 500),
    };
  }

  const db = createDb(env.DB);
  const candidateHash = await hashApiKey(rawKey, env.API_KEY_SALT);

  const keyRow = await db
    .select()
    .from(apiKeys)
    .where(and(eq(apiKeys.keyHash, candidateHash), isNull(apiKeys.revokedAt)))
    .get();

  if (!keyRow || !timingSafeEqualHex(keyRow.keyHash, candidateHash)) {
    return {
      ok: false,
      response: apiError("UNAUTHORIZED", "Invalid or revoked API key.", 401),
    };
  }

  const nowSec = Math.floor(Date.now() / 1000);
  const rateKey = await buildRateKey("v1key", candidateHash);
  const rate = await checkRateLimit(db, rateKey, 100, 60, 60, nowSec);
  if (!rate.allowed) {
    return {
      ok: false,
      response: apiError("RATE_LIMITED", "API rate limit exceeded (100 req/min).", 429),
    };
  }

  await db
    .update(apiKeys)
    .set({ lastUsedAt: nowSec })
    .where(eq(apiKeys.id, keyRow.id));

  return { ok: true, db, env, apiKey: keyRow };
}

