import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { insertMediaRecord, listMediaRecords } from "@/db/queries/products";
import { media } from "@/db/schema";
import { apiError, requireAdminApi } from "@/lib/api-auth";
import { SITE_DEFAULTS } from "@/lib/constants";
import { deleteImageFromR2, uploadImageToR2, validateImageUpload } from "@/lib/r2";

export async function GET(request: Request) {
  const auth = await requireAdminApi(request);
  if (!auth.ok) return auth.response;

  const items = await listMediaRecords(auth.db, 120);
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

