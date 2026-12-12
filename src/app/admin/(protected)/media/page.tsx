"use client";

import * as React from "react";
import { Copy, Trash2, Upload } from "lucide-react";
import { toast } from "sonner";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";

interface MediaRow {
  id: number;
  url: string;
  filename: string;
  sizeBytes: number;
  altText: string | null;
}

export default function AdminMediaLibraryPage() {
  const [items, setItems] = React.useState<MediaRow[]>([]);
  const [altText, setAltText] = React.useState("");
  const [uploading, setUploading] = React.useState(false);

  const loadMedia = React.useCallback(async () => {
    const res = await fetch("/api/admin/media");
    if (res.ok) {
      const data = (await res.json()) as { media?: MediaRow[] };
      setItems(data.media || []);
    }
  }, []);

  React.useEffect(() => {
    const frame = requestAnimationFrame(() => {
      void loadMedia();
    });
    return () => cancelAnimationFrame(frame);
  }, [loadMedia]);

  async function handleUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      if (altText.trim()) fd.append("alt", altText.trim());

      const res = await fetch("/api/admin/media", { method: "POST", body: fd });
      const data = (await res.json()) as { error?: { message?: string } };
      if (!res.ok) {
        toast.error(data.error?.message || "Upload failed.");
      } else {
        toast.success("Image uploaded to Cloudflare R2.");
        setAltText("");
        await loadMedia();
      }
    } finally {
      setUploading(false);
    }
  }

  async function handleDelete(id: number) {
    await fetch(`/api/admin/media?id=${id}`, { method: "DELETE" });
    toast.success("Deleted from R2.");
    await loadMedia();
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-serif text-3xl font-bold">Cloudflare R2 Media Library</h1>
        <p className="text-sm text-muted-foreground">
          Zero-egress WebP & original review photography served via media.sweeppick.com.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="font-serif text-xl">Upload Original Photo / Screenshot</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-wrap items-center gap-3">
          <Input
            value={altText}
            onChange={(e) => setAltText(e.target.value)}
            placeholder="Descriptive alt text before uploading…"
            className="max-w-sm"
          />
          <label className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-md bg-primary px-4 text-sm font-semibold text-primary-foreground hover:bg-primary-hover">
            <Upload className="h-4 w-4" />
            <span>{uploading ? "Uploading…" : "Choose Image (max 5 MB)"}</span>
            <input
              type="file"
              accept="image/webp,image/jpeg,image/png,image/avif"
              onChange={handleUpload}
              className="hidden"
            />
          </label>
        </CardContent>
      </Card>

      <div className="grid gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
        {items.map((m) => (
          <Card key={m.id} className="overflow-hidden">
            <div className="aspect-video w-full bg-secondary">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={m.url} alt={m.altText || m.filename} className="h-full w-full object-cover" />
            </div>
            <CardContent className="space-y-2 p-3">
              <p className="truncate text-xs font-medium">{m.filename}</p>
              <div className="flex items-center justify-between text-xs">
                <button
                  type="button"
                  onClick={() => {
                    void navigator.clipboard.writeText(m.url);
                    toast.success("Copied URL.");
                  }}
                  className="inline-flex items-center gap-1 font-semibold text-primary hover:underline"
                >
                  <Copy className="h-3 w-3" />
                  <span>Copy URL</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleDelete(m.id)}
                  className="text-muted-foreground hover:text-destructive"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
