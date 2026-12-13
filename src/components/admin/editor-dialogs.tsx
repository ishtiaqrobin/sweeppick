"use client";

import * as React from "react";
import { Link2, Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Skeleton } from "@/components/ui/skeleton";

function Modal({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/50 p-4 pt-[10vh]"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-lg rounded-xl border border-border bg-popover p-5 text-popover-foreground shadow-xl">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="font-serif text-lg font-bold">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="rounded p-1 text-muted-foreground hover:bg-secondary hover:text-foreground"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

interface PostSearchResult {
  id: number;
  title: string;
  slug: string;
  routePrefix: string;
  status: string;
  focusKeyword?: string | null;
}

/**
 * Internal-link inserter: search existing posts (title/slug/focus keyword)
 * or paste a manual URL. onInsert receives href + optional link text (used
 * when the editor selection is empty).
 */
export function LinkInsertDialog({
  initialUrl,
  hasSelection,
  onClose,
  onInsert,
  onRemove,
}: {
  initialUrl: string;
  hasSelection: boolean;
  onClose: () => void;
  onInsert: (href: string, text?: string) => void;
  onRemove: () => void;
}) {
  const [tab, setTab] = React.useState<"internal" | "manual">("internal");
  const [query, setQuery] = React.useState("");
  const [results, setResults] = React.useState<PostSearchResult[]>([]);
  const [loading, setLoading] = React.useState(false);
  const [manualUrl, setManualUrl] = React.useState(initialUrl || "https://");
  const [manualText, setManualText] = React.useState("");

  React.useEffect(() => {
    const q = query.trim();
    if (q.length < 2) return;
    const t = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await fetch(
          `/api/admin/posts?q=${encodeURIComponent(q)}&limit=10`
        );
        const data = (await res.json()) as { posts?: PostSearchResult[] };
        setResults(data.posts ?? []);
      } catch {
        setResults([]);
      } finally {
        setLoading(false);
      }
    }, 250);
    return () => clearTimeout(t);
  }, [query]);

  return (
    <Modal title="Insert Link" onClose={onClose}>
      <Tabs value={tab} onValueChange={(v) => setTab(v as "internal" | "manual")}>
        <TabsList className="h-8">
          <TabsTrigger value="internal" className="text-xs">
            Internal Post
          </TabsTrigger>
          <TabsTrigger value="manual" className="text-xs">
            Manual URL
          </TabsTrigger>
        </TabsList>

        <TabsContent value="internal" className="space-y-3 pt-3">
          <div className="relative">
            <Search className="absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search posts by title, slug or keyword…"
              className="pl-9"
            />
          </div>
          <div className="max-h-64 space-y-1 overflow-y-auto">
            {loading && (
              <div className="space-y-1 py-1" aria-label="Searching posts">
                {Array.from({ length: 3 }).map((_, i) => (
                  <div
                    key={i}
                    className="flex w-full items-start gap-2 rounded-lg border border-border px-3 py-2"
                    aria-hidden="true"
                  >
                    <Skeleton className="mt-0.5 h-4 w-4 shrink-0" />
                    <span className="min-w-0 flex-1">
                      <Skeleton className={`h-5 ${i % 2 ? "w-3/5" : "w-4/5"}`} />
                      <Skeleton className="h-4 w-2/5" />
                    </span>
                  </div>
                ))}
              </div>
            )}
            {!loading && query.trim().length >= 2 && results.length === 0 && (
              <p className="py-3 text-sm text-muted-foreground">No posts found.</p>
            )}
            {results.map((post) => (
              <button
                key={post.id}
                type="button"
                onClick={() =>
                  onInsert(
                    `/${post.routePrefix}/${post.slug}`,
                    hasSelection ? undefined : post.title
                  )
                }
                className="flex w-full items-start gap-2 rounded-lg border border-border px-3 py-2 text-left hover:bg-secondary"
              >
                <Link2 className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                <span className="min-w-0">
                  <span className="block truncate text-sm font-medium">{post.title}</span>
                  <span className="block font-mono text-xs text-muted-foreground">
                    /{post.routePrefix}/{post.slug} · {post.status}
                  </span>
                </span>
              </button>
            ))}
          </div>
          {!hasSelection && (
            <p className="text-xs text-muted-foreground">
              No text selected — the post title will be inserted as link text.
            </p>
          )}
        </TabsContent>

        <TabsContent value="manual" className="space-y-3 pt-3">
          <div className="space-y-1.5">
            <Label>URL</Label>
            <Input
              autoFocus
              value={manualUrl}
              onChange={(e) => setManualUrl(e.target.value)}
              placeholder="https://www.amazon.com/dp/… or /guides/…"
              className="font-mono text-xs"
            />
          </div>
          {!hasSelection && (
            <div className="space-y-1.5">
              <Label>Link text</Label>
              <Input
                value={manualText}
                onChange={(e) => setManualText(e.target.value)}
                placeholder="Text readers will click"
              />
            </div>
          )}
          <div className="flex justify-between gap-2 pt-1">
            <Button type="button" variant="outline" onClick={onRemove}>
              Remove link
            </Button>
            <Button
              type="button"
              disabled={!manualUrl.trim()}
              onClick={() =>
                onInsert(manualUrl.trim(), hasSelection ? undefined : manualText.trim() || manualUrl.trim())
              }
            >
              Insert Link
            </Button>
          </div>
        </TabsContent>
      </Tabs>
    </Modal>
  );
}

interface MediaItem {
  id: number;
  url: string;
  filename: string;
  altText?: string | null;
}

/** Image inserter: media library picker (search) or manual URL + alt. */
export function ImageInsertDialog({
  onClose,
  onInsert,
}: {
  onClose: () => void;
  onInsert: (src: string, alt: string) => void;
}) {
  const [tab, setTab] = React.useState<"library" | "url">("library");
  const [query, setQuery] = React.useState("");
  const [items, setItems] = React.useState<MediaItem[]>([]);
  const [loading, setLoading] = React.useState(false);
  const [url, setUrl] = React.useState("https://media.sweeppick.com/");
  const [alt, setAlt] = React.useState("");

  React.useEffect(() => {
    const t = setTimeout(async () => {
      setLoading(true);
      try {
        const q = query.trim();
        const res = await fetch(
          q ? `/api/admin/media?q=${encodeURIComponent(q)}` : "/api/admin/media"
        );
        const data = (await res.json()) as { media?: MediaItem[] };
        setItems((data.media ?? []).slice(0, 24));
      } catch {
        setItems([]);
      } finally {
        setLoading(false);
      }
    }, 250);
    return () => clearTimeout(t);
  }, [query]);

  return (
    <Modal title="Insert Image" onClose={onClose}>
      <Tabs value={tab} onValueChange={(v) => setTab(v as "library" | "url")}>
        <TabsList className="h-8">
          <TabsTrigger value="library" className="text-xs">
            Media Library
          </TabsTrigger>
          <TabsTrigger value="url" className="text-xs">
            Image URL
          </TabsTrigger>
        </TabsList>

        <TabsContent value="library" className="space-y-3 pt-3">
          <div className="relative">
            <Search className="absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search by filename or alt text…"
              className="pl-9"
            />
          </div>
          {loading ? (
            <div className="grid grid-cols-3 gap-2" aria-label="Loading media library">
              {Array.from({ length: 6 }).map((_, i) => (
                <div
                  key={i}
                  className="overflow-hidden rounded-lg border border-border"
                  aria-hidden="true"
                >
                  <Skeleton className="aspect-[4/3] w-full rounded-none" />
                  <div className="px-1.5 py-1">
                    <Skeleton className="h-4 w-3/4" />
                  </div>
                </div>
              ))}
            </div>
          ) : items.length === 0 ? (
            <p className="py-3 text-sm text-muted-foreground">
              No media found. Upload images from the Media page first.
            </p>
          ) : (
            <div className="grid max-h-72 grid-cols-3 gap-2 overflow-y-auto">
              {items.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  title={item.altText || item.filename}
                  onClick={() => onInsert(item.url, item.altText || "")}
                  className="overflow-hidden rounded-lg border border-border hover:ring-2 hover:ring-primary"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={item.url}
                    alt={item.altText || item.filename}
                    className="aspect-[4/3] w-full object-cover"
                    loading="lazy"
                  />
                  <span className="block truncate px-1.5 py-1 text-left text-[11px] text-muted-foreground">
                    {item.filename}
                  </span>
                </button>
              ))}
            </div>
          )}
        </TabsContent>

        <TabsContent value="url" className="space-y-3 pt-3">
          <div className="space-y-1.5">
            <Label>Image URL</Label>
            <Input
              autoFocus
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              className="font-mono text-xs"
            />
          </div>
          <div className="space-y-1.5">
            <Label>Alt text</Label>
            <Input
              value={alt}
              onChange={(e) => setAlt(e.target.value)}
              placeholder="Describe the image for readers and search engines"
            />
          </div>
          <div className="flex justify-end pt-1">
            <Button
              type="button"
              disabled={!url.trim()}
              onClick={() => onInsert(url.trim(), alt.trim())}
            >
              Insert Image
            </Button>
          </div>
        </TabsContent>
      </Tabs>
    </Modal>
  );
}
