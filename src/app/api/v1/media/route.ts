import { NextResponse } from "next/server";
import { apiError, requireV1BearerAuth } from "@/lib/api-auth";
import { insertMediaRecord } from "@/db/queries/products";
import { uploadImageToR2, validateImageUpload } from "@/lib/r2";
import { SITE_DEFAULTS } from "@/lib/constants";

export async function POST(request: Request) {
  const auth = await requireV1BearerAuth(request);
  if (!auth.ok) return auth.response;

  if (!auth.env.MEDIA_BUCKET) {
    return apiError("INTERNAL", "R2 MEDIA_BUCKET binding is not configured.", 500);
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return apiError("VALIDATION_ERROR", "Expected multipart/form-data payload.", 422);
  }

  const fileEntry = formData.get("file");
  if (!(fileEntry instanceof File)) {
    return apiError("VALIDATION_ERROR", "Missing 'file' field in form data.", 422);
  }

  const altRaw = formData.get("alt");
  const altText = typeof altRaw === "string" ? altRaw.trim().slice(0, 250) : null;

  const validationErr = validateImageUpload(fileEntry.type, fileEntry.size);
  if (validationErr) {
    return apiError("VALIDATION_ERROR", validationErr.message, 422, {
      reason: validationErr.code,
    });
  }

  const bytes = await fileEntry.arrayBuffer();
  const mediaBaseUrl = auth.env.NEXT_PUBLIC_MEDIA_URL || SITE_DEFAULTS.defaultMediaUrl;

  const uploaded = await uploadImageToR2(auth.env.MEDIA_BUCKET, {
    bytes,
    filename: fileEntry.name || "upload.webp",
    mimeType: fileEntry.type,
    mediaBaseUrl,
  });

  const mediaRow = await insertMediaRecord(auth.db, {
    r2Key: uploaded.r2Key,
    url: uploaded.url,
    filename: fileEntry.name || "upload.webp",
    mimeType: fileEntry.type,
    sizeBytes: uploaded.sizeBytes,
    altText,
  });

  return NextResponse.json(
    {
      id: mediaRow.id,
      key: mediaRow.r2Key,
      url: mediaRow.url,
    },
    { status: 201 }
  );
}

