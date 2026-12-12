import {
  ALLOWED_IMAGE_MIMES,
  MAX_IMAGE_UPLOAD_BYTES,
  SITE_DEFAULTS,
} from "./constants";
import { generateRandomHex } from "./auth";
import { slugify } from "./slug";

export interface MediaValidationError {
  code: "INVALID_MIME" | "FILE_TOO_LARGE" | "EMPTY_FILE";
  message: string;
}

export function validateImageUpload(
  mimeType: string,
  sizeBytes: number
): MediaValidationError | null {
  if (sizeBytes <= 0) {
    return { code: "EMPTY_FILE", message: "Uploaded file is empty." };
  }
  if (sizeBytes > MAX_IMAGE_UPLOAD_BYTES) {
    return {
      code: "FILE_TOO_LARGE",
      message: `Image exceeds maximum size of ${MAX_IMAGE_UPLOAD_BYTES / (1024 * 1024)} MB.`,
    };
  }
  const normalizedMime = mimeType.trim().toLowerCase();
  if (!(ALLOWED_IMAGE_MIMES as readonly string[]).includes(normalizedMime)) {
    return {
      code: "INVALID_MIME",
      message: `Unsupported image type '${mimeType}'. Allowed: ${ALLOWED_IMAGE_MIMES.join(", ")}.`,
    };
  }
  return null;
}

function extensionForMime(mimeType: string): string {
  switch (mimeType.trim().toLowerCase()) {
    case "image/webp":
      return "webp";
    case "image/jpeg":
      return "jpg";
    case "image/png":
      return "png";
    case "image/avif":
      return "avif";
    default:
      return "webp";
  }
}

export function generateMediaKey(
  originalFilename: string,
  mimeType: string,
  now: Date = new Date()
): string {
  const year = now.getUTCFullYear();
  const month = String(now.getUTCMonth() + 1).padStart(2, "0");
  const baseName = originalFilename.replace(/\.[^.]+$/, "");
  const cleanSlug = slugify(baseName).slice(0, 48) || "image";
  const shortId = generateRandomHex(4);
  const ext = extensionForMime(mimeType);
  return `posts/${year}/${month}/${shortId}-${cleanSlug}.${ext}`;
}

export function buildMediaPublicUrl(
  r2Key: string,
  mediaBaseUrl: string = SITE_DEFAULTS.defaultMediaUrl
): string {
  const base = mediaBaseUrl.replace(/\/+$/, "");
  const cleanKey = r2Key.replace(/^\/+/, "");
  return `${base}/${cleanKey}`;
}

export async function uploadImageToR2(
  bucket: R2Bucket,
  params: {
    bytes: ArrayBuffer | Uint8Array;
    filename: string;
    mimeType: string;
    mediaBaseUrl?: string;
  }
): Promise<{ r2Key: string; url: string; sizeBytes: number }> {
  const byteLength = params.bytes.byteLength;
  const validationError = validateImageUpload(params.mimeType, byteLength);
  if (validationError) {
    throw new Error(validationError.message);
  }

  const r2Key = generateMediaKey(params.filename, params.mimeType);
  await bucket.put(r2Key, params.bytes, {
    httpMetadata: {
      contentType: params.mimeType,
      cacheControl: "public, max-age=31536000, immutable",
    },
  });

  return {
    r2Key,
    url: buildMediaPublicUrl(r2Key, params.mediaBaseUrl),
    sizeBytes: byteLength,
  };
}

export async function deleteImageFromR2(bucket: R2Bucket, r2Key: string): Promise<void> {
  if (!r2Key) return;
  await bucket.delete(r2Key);
}

