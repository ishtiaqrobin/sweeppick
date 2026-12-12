import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { sessions } from "@/db/schema";
import { requireAdminApi } from "@/lib/api-auth";
import { buildClearSessionCookieHeader } from "@/lib/auth";

export async function POST(request: Request) {
  const auth = await requireAdminApi(request);
  const isProd = new URL(request.url).protocol === "https:";

  if (auth.ok) {
    await auth.db.delete(sessions).where(eq(sessions.id, auth.sessionId));
  }

  const response = NextResponse.json({ ok: true });
  response.headers.set("Set-Cookie", buildClearSessionCookieHeader(isProd));
  return response;
}

