import { desc, eq, like, or } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { insertMediaRecord, listMediaRecords } from "@/db/queries/products";
import { media } from "@/db/schema";
import { apiError, requireAdminApi } from "@/lib/api-auth";
import { SITE_DEFAULTS } from "@/lib/constants";
import { deleteImageFromR2, uploadImageToR2, validateImageUpload } from "@/lib/r2";

/**
 * GET /api/admin/media[?q=term]
 * Without q: latest 120 items. With q: filename/altText match, latest 60
 * (used by the editor's media library picker). Same { media: [...] } shape.
 */
export async function GET(request: Request) {
  const auth = await requireAdminApi(request);
  if (!auth.ok) return auth.response;

  const rawQuery = new URL(request.url).searchParams.get("q")?.trim() ?? "";
  // Strip LIKE wildcards so user input matches literally.
  const query = rawQuery.replace(/[%_\\]/g, "").slice(0, 100);

  if (!query) {
    const items = await listMediaRecords(auth.db, 120);
    return NextResponse.json({ media: items });
  }

  const pattern = `%${query}%`;
  const items = await auth.db
    .select()
    .from(media)
    .where(or(like(media.filename, pattern), like(media.altText, pattern)))
    .orderBy(desc(media.createdAt))
    .limit(60);
  return NextResponse.json({ media: items });
}

export async function POST(request: Request) {
  const auth = await requireAdminApi(request);
  if (!auth.ok) return auth.response;

  if (!auth.env.MEDIA_BUCKET) {
    return apiError("INTERNAL", "R2 MEDIA_BUCKET binding is not available.", 500);
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return apiError("VALIDATION_ERROR", "Expected multipart/form-data.", 422);
  }

  const file = formData.get("file");
  if (!(file instanceof File)) {
    return apiError("VALIDATION_ERROR", "Missing image file.", 422);
  }

  const alt = typeof formData.get("alt") === "string" ? String(formData.get("alt")).trim() : null;
  const err = validateImageUpload(file.type, file.size);
  if (err) {
    return apiError("VALIDATION_ERROR", err.message, 422);
  }

  const bytes = await file.arrayBuffer();
  const uploaded = await uploadImageToR2(auth.env.MEDIA_BUCKET, {
    bytes,
    filename: file.name || "upload.webp",
    mimeType: file.type,
    mediaBaseUrl: auth.env.NEXT_PUBLIC_MEDIA_URL || SITE_DEFAULTS.defaultMediaUrl,
  });

  const saved = await insertMediaRecord(auth.db, {
    r2Key: uploaded.r2Key,
    url: uploaded.url,
    filename: file.name || "upload.webp",
    mimeType: file.type,
    sizeBytes: uploaded.sizeBytes,
    altText: alt,
  });

  return NextResponse.json({ media: saved }, { status: 201 });
}

const updateMediaSchema = z.object({
  id: z.number().int().positive(),
  altText: z
    .string()
    .trim()
    .max(250)
    .nullable()
    .transform((value) => (value === "" ? null : value)),
});

/** PATCH /api/admin/media — body { id, altText } (altText ≤250 chars, nullable). */
export async function PATCH(request: Request) {
  const auth = await requireAdminApi(request);
  if (!auth.ok) return auth.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return apiError("VALIDATION_ERROR", "Invalid JSON body.", 422);
  }

  const parsed = updateMediaSchema.safeParse(body);
  if (!parsed.success) {
    return apiError("VALIDATION_ERROR", "Invalid media input.", 422, parsed.error.flatten());
  }

  const updated = await auth.db
    .update(media)
    .set({ altText: parsed.data.altText })
    .where(eq(media.id, parsed.data.id))
    .returning()
    .get();

  if (!updated) {
    return apiError("NOT_FOUND", "Media item not found.", 404);
  }

  return NextResponse.json({ media: updated });
}

export async function DELETE(request: Request) {
  const auth = await requireAdminApi(request);
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(request.url);
  const id = Number(searchParams.get("id"));
  if (!Number.isInteger(id) || id <= 0) {
    return apiError("VALIDATION_ERROR", "Valid media id is required.", 422);
  }

  const row = await auth.db.select().from(media).where(eq(media.id, id)).get();
  if (!row) {
    return apiError("NOT_FOUND", "Media item not found.", 404);
  }

  if (auth.env.MEDIA_BUCKET) {
    await deleteImageFromR2(auth.env.MEDIA_BUCKET, row.r2Key);
  }
  await auth.db.delete(media).where(eq(media.id, id));
  return NextResponse.json({ ok: true });
}
