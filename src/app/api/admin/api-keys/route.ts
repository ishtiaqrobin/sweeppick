import { desc, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { apiKeys } from "@/db/schema";
import { apiError, requireAdminApi } from "@/lib/api-auth";
import { generateRandomHex, hashApiKey } from "@/lib/auth";

export async function GET(request: Request) {
  const auth = await requireAdminApi(request);
  if (!auth.ok) return auth.response;

  const rows = await auth.db
    .select({
      id: apiKeys.id,
      name: apiKeys.name,
      createdAt: apiKeys.createdAt,
      lastUsedAt: apiKeys.lastUsedAt,
      revokedAt: apiKeys.revokedAt,
    })
    .from(apiKeys)
    .orderBy(desc(apiKeys.createdAt));

  return NextResponse.json({ apiKeys: rows });
}

export async function POST(request: Request) {
  const auth = await requireAdminApi(request);
  if (!auth.ok) return auth.response;

  if (!auth.env.API_KEY_SALT) {
    return apiError("INTERNAL", "API_KEY_SALT is not configured.", 500);
  }

  let body: { name?: string };
  try {
    body = await request.json();
  } catch {
    return apiError("VALIDATION_ERROR", "Invalid JSON body.", 422);
  }

  const name = body.name?.trim() || "sweeppick-writer";
  const rawKey = `bp_live_${generateRandomHex(24)}`;
  const keyHash = await hashApiKey(rawKey, auth.env.API_KEY_SALT);
  const nowSec = Math.floor(Date.now() / 1000);

  const created = await auth.db
    .insert(apiKeys)
    .values({
      name,
      keyHash,
      createdAt: nowSec,
    })
    .returning({
      id: apiKeys.id,
      name: apiKeys.name,
      createdAt: apiKeys.createdAt,
    })
    .get();

  // Plaintext token is returned ONLY once at creation time
  return NextResponse.json({ apiKey: created, rawKey }, { status: 201 });
}

export async function DELETE(request: Request) {
  const auth = await requireAdminApi(request);
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(request.url);
  const id = Number(searchParams.get("id"));
  if (!Number.isInteger(id) || id <= 0) {
    return apiError("VALIDATION_ERROR", "Valid API key id is required.", 422);
  }

  const nowSec = Math.floor(Date.now() / 1000);
  await auth.db
    .update(apiKeys)
    .set({ revokedAt: nowSec })
    .where(eq(apiKeys.id, id));

  return NextResponse.json({ ok: true });
}

