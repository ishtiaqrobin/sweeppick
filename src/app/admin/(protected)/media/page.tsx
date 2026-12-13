"use client";

import * as React from "react";
import { Copy, Search, Trash2, Upload } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Pagination } from "@/components/ui/pagination";
import { Skeleton } from "@/components/ui/skeleton";
import { useConfirmDialog } from "@/components/admin/confirm-dialog";
import { prepareImageForUpload } from "@/lib/image-client";

interface MediaRow {
  id: number;
  url: string;
  filename: string;
  sizeBytes: number;
  altText: string | null;
}

function formatSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

async function readError(res: Response, fallback: string): Promise<string> {
  try {
    const data = (await res.json()) as { error?: { message?: string } };
    return data.error?.message || fallback;
  } catch {
    return fallback;
  }
}

export default function AdminMediaLibraryPage() {
  const [items, setItems] = React.useState<MediaRow[]>([]);
  const [altText, setAltText] = React.useState("");
  const [uploading, setUploading] = React.useState(false);
  const [search, setSearch] = React.useState("");
  const [altDrafts, setAltDrafts] = React.useState<Record<number, string>>({});
  const [savingAltId, setSavingAltId] = React.useState<number | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [page, setPage] = React.useState(1);
  const [confirm, confirmDialog] = useConfirmDialog();

  const loadMedia = React.useCallback(async () => {
    try {
      const res = await fetch("/api/admin/media");
      if (res.ok) {
        const data = (await res.json()) as { media?: MediaRow[] };
        setItems(data.media || []);
        setAltDrafts({});
      }
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    const frame = requestAnimationFrame(() => {
      void loadMedia();
    });
    return () => cancelAnimationFrame(frame);
  }, [loadMedia]);

  const filtered = React.useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return items;
    return items.filter(
      (item) =>
        item.filename.toLowerCase().includes(term) ||
        (item.altText || "").toLowerCase().includes(term)
    );
  }, [items, search]);

  const [prevSearch, setPrevSearch] = React.useState(search);
  if (search !== prevSearch) {
    setPrevSearch(search);
    setPage(1);
  }

  const PAGE_SIZE = 24;
  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount);
  const paged = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  async function handleUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    // Reset so choosing the same file again still triggers onChange.
    e.target.value = "";
    if (!file) return;
    setUploading(true);
    try {
      // Downscale to ≤1600px and convert to WebP in the browser first;
      // falls back to the original file when that is not possible.
      const prepared = await prepareImageForUpload(file);
      const fd = new FormData();
      fd.append("file", prepared);
      if (altText.trim()) fd.append("alt", altText.trim());

      const res = await fetch("/api/admin/media", { method: "POST", body: fd });
      if (!res.ok) {
        toast.error(await readError(res, "Upload failed."));
      } else {
        toast.success(
          prepared !== file
            ? "Image converted to WebP and uploaded to Cloudflare R2."
            : "Image uploaded to Cloudflare R2."
        );
        setAltText("");
        await loadMedia();
      }
    } catch {
      toast.error("Upload failed.");
    } finally {
      setUploading(false);
    }
  }

  async function handleSaveAlt(item: MediaRow) {
    const draft = (altDrafts[item.id] ?? item.altText ?? "").trim();
    setSavingAltId(item.id);
    try {
      const res = await fetch("/api/admin/media", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: item.id, altText: draft || null }),
      });
      if (!res.ok) {
        toast.error(await readError(res, "Failed to save alt text."));
        return;
      }
      const data = (await res.json()) as { media?: MediaRow };
      const updatedAlt = data.media?.altText ?? (draft || null);
      setItems((prev) =>
        prev.map((row) => (row.id === item.id ? { ...row, altText: updatedAlt } : row))
      );
      setAltDrafts((prev) => {
        const next = { ...prev };
        delete next[item.id];
        return next;
      });
      toast.success("Alt text saved.");
    } catch {
      toast.error("Failed to save alt text.");
    } finally {
      setSavingAltId(null);
    }
  }

  function handleDelete(item: MediaRow) {
    void confirm({
      title: "Delete this image?",
      description: `"${item.filename}" will be deleted from R2 permanently. Posts using this image will show a broken image.`,
      confirmLabel: "Delete",
      onConfirm: async () => {
        const res = await fetch(`/api/admin/media?id=${item.id}`, { method: "DELETE" });
        if (!res.ok) {
          toast.error(await readError(res, "Failed to delete media item."));
          return;
        }
        toast.success("Deleted from R2.");
        await loadMedia();
      },
    });
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-serif text-3xl font-bold">Cloudflare R2 Media Library</h1>
        <p className="text-sm text-muted-foreground">
          Zero-egress WebP & original review photography served via media.sweeppick.com.
          Uploads are resized to at most 1600px and converted to WebP in your browser.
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
            maxLength={250}
            className="max-w-sm"
          />
          <label className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-md bg-primary px-4 text-sm font-semibold text-primary-foreground hover:bg-primary-hover">
            <Upload className="h-4 w-4" />
            <span>{uploading ? "Uploading…" : "Choose Image (max 5 MB)"}</span>
            <input
              type="file"
              accept="image/webp,image/jpeg,image/png,image/avif"
              onChange={handleUpload}
              disabled={uploading}
              className="hidden"
            />
          </label>
        </CardContent>
      </Card>

      <div className="flex flex-wrap items-center gap-3">
        <div className="relative min-w-56 flex-1 sm:max-w-xs">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search filename or alt text…"
            className="pl-9"
            aria-label="Search media by filename or alt text"
          />
        </div>
        <p className="text-xs text-muted-foreground">
          Showing {filtered.length} of {items.length}
        </p>
      </div>

      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4" aria-label="Loading media">
          {Array.from({ length: 8 }).map((_, i) => (
            <Card key={i} className="overflow-hidden" aria-hidden="true">
              <Skeleton className="aspect-video w-full rounded-none" />
              <CardContent className="space-y-2 p-3">
                <Skeleton className="h-4 w-3/4" />
                <Skeleton className="h-4 w-12" />
                <Skeleton className="h-8 w-full" />
                <div className="flex items-center justify-between">
                  <Skeleton className="h-4 w-16" />
                  <Skeleton className="h-4 w-4" />
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <p className="py-8 text-center text-sm text-muted-foreground">
          {items.length === 0
            ? "No media uploaded yet."
            : "No media matches your search."}
        </p>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
          {paged.map((m) => {
            const draft = altDrafts[m.id] ?? m.altText ?? "";
            const altChanged = draft.trim() !== (m.altText ?? "");
            return (
              <Card key={m.id} className="overflow-hidden">
                <div className="aspect-video w-full bg-secondary">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={m.url} alt={m.altText || m.filename} className="h-full w-full object-cover" />
                </div>
                <CardContent className="space-y-2 p-3">
                  <p className="truncate text-xs font-medium" title={m.filename}>
                    {m.filename}
                  </p>
                  {formatSize(m.sizeBytes) && (
                    <p className="text-xs text-muted-foreground">{formatSize(m.sizeBytes)}</p>
                  )}
                  <div className="space-y-1.5">
                    <Input
                      value={draft}
                      maxLength={250}
                      onChange={(e) =>
                        setAltDrafts((prev) => ({ ...prev, [m.id]: e.target.value }))
                      }
                      placeholder="Alt text…"
                      aria-label={`Alt text for ${m.filename}`}
                      className="h-8 text-xs"
                    />
                    {altChanged && (
                      <Button
                        type="button"
                        size="sm"
                        disabled={savingAltId === m.id}
                        onClick={() => void handleSaveAlt(m)}
                        className="w-full"
                      >
                        {savingAltId === m.id ? "Saving…" : "Save alt text"}
                      </Button>
                    )}
                  </div>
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
                      onClick={() => handleDelete(m)}
                      aria-label={`Delete ${m.filename}`}
                      className="text-muted-foreground hover:text-destructive"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      <Pagination
        page={currentPage}
        pageSize={PAGE_SIZE}
        totalItems={filtered.length}
        onPageChange={setPage}
        itemLabel="images"
      />
      {confirmDialog}
    </div>
  );
}
