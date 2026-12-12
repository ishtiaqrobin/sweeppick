import { desc, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { redirects } from "@/db/schema";
import { apiError, requireAdminApi } from "@/lib/api-auth";
import { internalPathSchema } from "@/lib/validators";

const redirectSchema = z.object({
  fromPath: internalPathSchema,
  toPath: internalPathSchema,
  statusCode: z.union([z.literal(301), z.literal(302)]).default(301),
});

export async function GET(request: Request) {
  const auth = await requireAdminApi(request);
  if (!auth.ok) return auth.response;

  const rows = await auth.db.select().from(redirects).orderBy(desc(redirects.createdAt)).limit(200);
  return NextResponse.json({ redirects: rows });
}

export async function POST(request: Request) {
  const auth = await requireAdminApi(request);
  if (!auth.ok) return auth.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return apiError("VALIDATION_ERROR", "Invalid JSON body.", 422);
  }

  const parsed = redirectSchema.safeParse(body);
  if (!parsed.success) {
    return apiError("VALIDATION_ERROR", "Invalid redirect rule.", 422, parsed.error.flatten());
  }

  if (parsed.data.fromPath === parsed.data.toPath) {
    return apiError("VALIDATION_ERROR", "fromPath and toPath cannot be identical.", 422);
  }

  const nowSec = Math.floor(Date.now() / 1000);
  const created = await auth.db
    .insert(redirects)
    .values({
      fromPath: parsed.data.fromPath,
      toPath: parsed.data.toPath,
      statusCode: parsed.data.statusCode,
      createdAt: nowSec,
    })
    .onConflictDoUpdate({
      target: redirects.fromPath,
      set: {
        toPath: parsed.data.toPath,
        statusCode: parsed.data.statusCode,
      },
    })
    .returning()
    .get();

  return NextResponse.json({ redirect: created }, { status: 201 });
}

export async function DELETE(request: Request) {
  const auth = await requireAdminApi(request);
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(request.url);
  const id = Number(searchParams.get("id"));
  if (!Number.isInteger(id) || id <= 0) {
    return apiError("VALIDATION_ERROR", "Valid redirect id is required.", 422);
  }

  await auth.db.delete(redirects).where(eq(redirects.id, id));
  return NextResponse.json({ ok: true });
}
