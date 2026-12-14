"use client";

import * as React from "react";
import { ImageIcon, Library, Trash2, Upload } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { prepareImageForUpload } from "@/lib/image-client";
import { ImageInsertDialog } from "./editor-dialogs";

/**
 * Per-product image picker: preview + upload to R2 (same pipeline as the
 * featured image) + media-library chooser + manual URL + alt text.
 * Alt falls back to the product name at render time when left blank.
 */
export function ProductImageField({
  imageUrl,
  imageAlt,
  altFallback,
  onChange,
}: {
  imageUrl: string | null | undefined;
  imageAlt: string | null | undefined;
  /** Product name — used as upload alt / placeholder when alt is blank. */
  altFallback: string;
  onChange: (patch: { imageUrl: string | null; imageAlt: string | null }) => void;
}) {
  const [uploading, setUploading] = React.useState(false);
  const [pickerOpen, setPickerOpen] = React.useState(false);
  const [brokenUrl, setBrokenUrl] = React.useState<string | null>(null);

  async function handleUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setUploading(true);
    try {
      const prepared = await prepareImageForUpload(file);
      const fd = new FormData();
      fd.append("file", prepared);
      fd.append("alt", imageAlt?.trim() || altFallback.trim() || file.name);
      const res = await fetch("/api/admin/media", { method: "POST", body: fd });
      const data = (await res.json()) as {
        media?: { url: string };
        error?: { message?: string };
      };
      if (!res.ok || !data.media) {
        toast.error(data.error?.message || "Image upload failed.");
      } else {
        onChange({ imageUrl: data.media.url, imageAlt: imageAlt?.trim() || null });
        toast.success("Product image uploaded to Cloudflare R2.");
      }
    } catch {
      toast.error("Error uploading image.");
    } finally {
      setUploading(false);
    }
  }

  const showPreview = Boolean(imageUrl) && brokenUrl !== imageUrl;

  return (
    <div className="flex flex-wrap gap-3">
      <div className="shrink-0">
        {showPreview ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={imageUrl as string}
            alt={imageAlt?.trim() || altFallback || "Product image preview"}
            onError={() => setBrokenUrl(imageUrl as string)}
            className="h-[72px] w-24 rounded-lg border border-border bg-secondary object-cover"
          />
        ) : (
          <div className="flex h-[72px] w-24 flex-col items-center justify-center gap-1 rounded-lg border border-dashed border-border bg-secondary/60 text-muted-foreground">
            <ImageIcon className="h-5 w-5" />
            <span className="text-[11px]">{imageUrl ? "Preview failed" : "No image"}</span>
          </div>
        )}
      </div>

      <div className="min-w-56 flex-1 space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-border bg-secondary px-2.5 py-1.5 text-xs font-medium text-secondary-foreground hover:opacity-90">
            <Upload className="h-3.5 w-3.5" />
            <span>{uploading ? "Uploading…" : "Upload image"}</span>
            <input
              type="file"
              accept="image/webp,image/jpeg,image/png,image/avif"
              onChange={handleUpload}
              disabled={uploading}
              className="hidden"
            />
          </label>
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="h-8 text-xs"
            onClick={() => setPickerOpen(true)}
          >
            <Library className="h-3.5 w-3.5" />
            <span>Choose from Library</span>
          </Button>
          {imageUrl && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-8 text-xs text-destructive hover:text-destructive"
              onClick={() => onChange({ imageUrl: null, imageAlt: imageAlt?.trim() || null })}
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Remove</span>
            </Button>
          )}
        </div>

        <div className="grid gap-2 sm:grid-cols-2">
          <div className="space-y-1">
            <Label className="text-xs">Product Image URL</Label>
            <Input
              value={imageUrl || ""}
              onChange={(e) =>
                onChange({
                  imageUrl: e.target.value.trim() ? e.target.value : null,
                  imageAlt: imageAlt?.trim() || null,
                })
              }
              placeholder="https://media.sweeppick.com/..."
              className="h-8 font-mono text-xs"
            />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Image Alt Text</Label>
            <Input
              value={imageAlt || ""}
              onChange={(e) =>
                onChange({
                  imageUrl: imageUrl || null,
                  imageAlt: e.target.value.trim() ? e.target.value : null,
                })
              }
              placeholder={altFallback ? `${altFallback} (illustrative image)` : "Blank = product name"}
              className="h-8 text-xs"
            />
          </div>
        </div>
      </div>

      {pickerOpen && (
        <ImageInsertDialog
          onClose={() => setPickerOpen(false)}
          onInsert={(src, alt) => {
            onChange({
              imageUrl: src,
              imageAlt: alt.trim() || imageAlt?.trim() || null,
            });
            setPickerOpen(false);
          }}
        />
      )}
    </div>
  );
}
