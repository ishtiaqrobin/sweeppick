/**
 * Client-side image preparation before upload.
 *
 * Large originals (phone photos, screenshots) are downscaled to at most
 * {@link MAX_IMAGE_DIMENSION}px on the long side and re-encoded as WebP so
 * R2 storage and page weight stay small. Anything we cannot decode or
 * encode (e.g. AVIF in a browser without AVIF decode, animated GIF, SVG)
 * is returned untouched — the server still validates type and size.
 */

export const MAX_IMAGE_DIMENSION = 1600;

const WEBP_QUALITY = 0.82;

/** Types we never re-encode: animation (gif) or vector (svg) would be lost. */
const PASSTHROUGH_TYPES = new Set(["image/gif", "image/svg+xml"]);

interface DecodedImage {
  source: CanvasImageSource;
  width: number;
  height: number;
  cleanup: () => void;
}

async function decodeImage(file: File): Promise<DecodedImage> {
  // Preferred path: createImageBitmap (fast, off-main-thread decode).
  if (typeof createImageBitmap === "function") {
    try {
      const bitmap = await createImageBitmap(file);
      return {
        source: bitmap,
        width: bitmap.width,
        height: bitmap.height,
        cleanup: () => bitmap.close(),
      };
    } catch {
      // Fall through to the <img> path — some formats (AVIF) decode in
      // one path but not the other depending on the browser.
    }
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = objectUrl;
    await img.decode();
    if (!img.naturalWidth || !img.naturalHeight) {
      throw new Error("Image has no intrinsic size.");
    }
    return {
      source: img,
      width: img.naturalWidth,
      height: img.naturalHeight,
      cleanup: () => URL.revokeObjectURL(objectUrl),
    };
  } catch (error) {
    URL.revokeObjectURL(objectUrl);
    throw error;
  }
}

function canvasToBlob(canvas: HTMLCanvasElement): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), "image/webp", WEBP_QUALITY);
  });
}

function webpFilename(originalName: string): string {
  const base = originalName.replace(/\.[^.]+$/, "").trim();
  return `${base || "image"}.webp`;
}

/**
 * Returns a WebP copy of `file` scaled to fit {@link MAX_IMAGE_DIMENSION},
 * or the original file when it is already a small-enough WebP or when
 * decoding/encoding fails for any reason. Never throws.
 */
export async function prepareImageForUpload(file: File): Promise<File> {
  try {
    if (!file.type.startsWith("image/") || PASSTHROUGH_TYPES.has(file.type)) {
      return file;
    }
    if (typeof document === "undefined") {
      return file;
    }

    const decoded = await decodeImage(file);
    try {
      const { width, height } = decoded;
      const longest = Math.max(width, height);

      if (longest <= MAX_IMAGE_DIMENSION && file.type === "image/webp") {
        return file;
      }

      const scale = longest > MAX_IMAGE_DIMENSION ? MAX_IMAGE_DIMENSION / longest : 1;
      const targetWidth = Math.max(1, Math.round(width * scale));
      const targetHeight = Math.max(1, Math.round(height * scale));

      const canvas = document.createElement("canvas");
      canvas.width = targetWidth;
      canvas.height = targetHeight;
      const ctx = canvas.getContext("2d");
      if (!ctx) return file;
      ctx.drawImage(decoded.source, 0, 0, targetWidth, targetHeight);

      const blob = await canvasToBlob(canvas);
      // Some browsers silently fall back to PNG when WebP encoding is
      // unsupported; that would bloat the upload, so keep the original.
      if (!blob || blob.type !== "image/webp") {
        return file;
      }

      return new File([blob], webpFilename(file.name), {
        type: "image/webp",
        lastModified: Date.now(),
      });
    } finally {
      decoded.cleanup();
    }
  } catch {
    return file;
  }
}
