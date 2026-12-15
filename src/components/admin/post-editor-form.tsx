"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Eye,
  Library,
  Plus,
  Save,
  Trash2,
  Upload,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label, Textarea } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  MOP_TYPES,
  NAVIGATION_TYPES,
  POST_STATUSES,
  POST_TYPE_LABELS,
  POST_TYPES,
  type PostStatus,
  type PostType,
} from "@/lib/constants";
import type { FaqItem } from "@/lib/post-processor";
import { routePrefixForPostType } from "@/lib/routes";
import type { SchemaProductItem } from "@/lib/schema-jsonld";
import { normalizePostSlug } from "@/lib/slug";
import { prepareImageForUpload } from "@/lib/image-client";
import { buildSeoChecklist } from "@/lib/seo-checklist";
import { parseHowToStepsText } from "@/lib/post-template";
import { analyzeReadability } from "@/lib/readability";
import { ImageInsertDialog } from "./editor-dialogs";
import { PostHistoryPanel } from "./post-history-panel";
import { ProductImageField } from "./product-image-field";
import { SerpPreview } from "./serp-preview";
import { TipTapHtmlEditor } from "./tiptap-editor";

/** Radix Select forbids value=""; sentinel for "no selection" (maps to null). */
const NONE_VALUE = "__none__";

export interface PostEditorInitialData {
  id?: number;
  title: string;
  slug: string;
  postType: PostType;
  status: PostStatus;
  publishedAt: number | null;
  excerpt: string;
  contentHtml: string;
  categoryIds: number[];
  featuredImageUrl: string;
  featuredImageAlt: string;
  youtubeVideoId: string;
  seoTitle: string;
  seoDescription: string;
  focusKeyword: string;
  rating: string;
  verdictSummary: string;
  canonicalUrl: string;
  noindex: boolean;
  ogImageUrl: string;
  updatedAt: number | null;
  products: SchemaProductItem[];
  faqs: FaqItem[];
  howToStepsText: string;
}

function unixToLocalDatetimeValue(unixSec: number | null): string {
  if (!unixSec) return "";
  const d = new Date(unixSec * 1000);
  const offsetMs = d.getTimezoneOffset() * 60_000;
  return new Date(d.getTime() - offsetMs).toISOString().slice(0, 16);
}

export function PostEditorForm({
  initialData,
  availableCategories,
}: {
  initialData?: Partial<PostEditorInitialData>;
  availableCategories: Array<{ id: number; name: string; slug: string }>;
}) {
  const router = useRouter();
  const isEdit = Boolean(initialData?.id);

  const [title, setTitle] = React.useState(initialData?.title || "");
  const [slug, setSlug] = React.useState(initialData?.slug || "");
  const [slugTouched, setSlugTouched] = React.useState(Boolean(initialData?.slug));
  const [postType, setPostType] = React.useState<PostType>(initialData?.postType || "roundup");
  const [status, setStatus] = React.useState<PostStatus>(initialData?.status || "draft");
  const [scheduledLocal, setScheduledLocal] = React.useState(
    unixToLocalDatetimeValue(initialData?.publishedAt ?? null)
  );
  const [excerpt, setExcerpt] = React.useState(initialData?.excerpt || "");
  const [contentHtml, setContentHtml] = React.useState(
    initialData?.contentHtml || "<h2>Overview</h2><p>Start writing your review…</p>"
  );
  const [selectedCategoryIds, setSelectedCategoryIds] = React.useState<number[]>(
    initialData?.categoryIds || []
  );
  const [featuredImageUrl, setFeaturedImageUrl] = React.useState(
    initialData?.featuredImageUrl || ""
  );
  const [featuredImageAlt, setFeaturedImageAlt] = React.useState(
    initialData?.featuredImageAlt || ""
  );
  const [youtubeVideoId, setYoutubeVideoId] = React.useState(initialData?.youtubeVideoId || "");
  const [seoTitle, setSeoTitle] = React.useState(initialData?.seoTitle || "");
  const [seoDescription, setSeoDescription] = React.useState(initialData?.seoDescription || "");
  const [focusKeyword, setFocusKeyword] = React.useState(initialData?.focusKeyword || "");
  const [rating, setRating] = React.useState(initialData?.rating || "");
  const [verdictSummary, setVerdictSummary] = React.useState(initialData?.verdictSummary || "");
  const [products, setProducts] = React.useState<SchemaProductItem[]>(
    initialData?.products || []
  );
  const [faqs, setFaqs] = React.useState<FaqItem[]>(initialData?.faqs || []);
  const [howToStepsText, setHowToStepsText] = React.useState(initialData?.howToStepsText || "");
  const [canonicalUrl, setCanonicalUrl] = React.useState(initialData?.canonicalUrl || "");
  const [noindex, setNoindex] = React.useState(Boolean(initialData?.noindex));
  const [ogImageUrl, setOgImageUrl] = React.useState(initialData?.ogImageUrl || "");
  const [saving, setSaving] = React.useState(false);
  const [uploadingImage, setUploadingImage] = React.useState(false);
  const [editorKey, setEditorKey] = React.useState(0);
  const [featuredPickerOpen, setFeaturedPickerOpen] = React.useState(false);
  const [catalogOpen, setCatalogOpen] = React.useState(false);
  const [restoreOffer, setRestoreOffer] = React.useState<null | {
    savedAt: number;
    data: Record<string, unknown>;
  }>(null);

  const routePrefix = routePrefixForPostType(postType);
  // Informational types hide products/score unless data already exists
  // (kept intact in state/payload either way).
  const isInformationalType = ["troubleshooting", "howto", "buying_guide", "info", "qa"].includes(postType);
  const showProducts = !isInformationalType || products.length > 0 || rating !== "";
  const showSteps = ["howto", "troubleshooting", "buying_guide"].includes(postType);
  const verdictLabel =
    postType === "troubleshooting"
      ? "Quick Fix Summary (shown at the top)"
      : isInformationalType
        ? "Short Answer (shown at the top)"
        : "Quick Verdict Summary";

  // ---- Autosave (localStorage only; zero server cost) ----
  const autosaveKey = `sweeppick:post-autosave:${initialData?.id ?? "new"}`;
  const snapshot = React.useMemo(
    () => ({
      title, slug, postType, status, scheduledLocal, excerpt, contentHtml,
      selectedCategoryIds, featuredImageUrl, featuredImageAlt, youtubeVideoId,
      seoTitle, seoDescription, focusKeyword, rating, verdictSummary,
      canonicalUrl, noindex, ogImageUrl, products, faqs, howToStepsText,
    }),
    [title, slug, postType, status, scheduledLocal, excerpt, contentHtml,
     selectedCategoryIds, featuredImageUrl, featuredImageAlt, youtubeVideoId,
     seoTitle, seoDescription, focusKeyword, rating, verdictSummary,
     canonicalUrl, noindex, ogImageUrl, products, faqs, howToStepsText]
  );
  const snapshotJson = JSON.stringify(snapshot);
  const [initialSnapshotJson, setInitialSnapshotJson] = React.useState(snapshotJson);
  const isDirty = snapshotJson !== initialSnapshotJson;

  React.useEffect(() => {
    try {
      const raw = localStorage.getItem(autosaveKey);
      if (!raw) return;
      const parsed = JSON.parse(raw) as { savedAt: number; data: Record<string, unknown> };
      const serverUpdatedMs = (initialData?.updatedAt ?? 0) * 1000;
      if (parsed.savedAt > serverUpdatedMs && JSON.stringify(parsed.data) !== initialSnapshotJson) {
        const offer = parsed;
        setTimeout(() => setRestoreOffer(offer), 0);
      }
    } catch { /* ignore corrupt autosave */ }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  React.useEffect(() => {
    if (!isDirty) return;
    const t = setTimeout(() => {
      try {
        localStorage.setItem(autosaveKey, JSON.stringify({ savedAt: Date.now(), data: snapshot }));
      } catch { /* storage full — autosave is best-effort */ }
    }, 3000);
    return () => clearTimeout(t);
  }, [snapshot, isDirty, autosaveKey]);

  React.useEffect(() => {
    if (!isDirty) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => e.preventDefault();
    const onClick = (e: MouseEvent) => {
      const anchor = (e.target as HTMLElement).closest?.("a[href^='/admin']");
      if (anchor && !window.confirm("You have unsaved changes. Leave anyway? (Autosave backup is kept in this browser.)")) {
        e.preventDefault();
        e.stopPropagation();
      }
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    document.addEventListener("click", onClick, true);
    return () => {
      window.removeEventListener("beforeunload", onBeforeUnload);
      document.removeEventListener("click", onClick, true);
    };
  }, [isDirty]);

  function restoreAutosave() {
    if (!restoreOffer) return;
    const d = restoreOffer.data as Partial<typeof snapshot>;
    if (typeof d.title === "string") setTitle(d.title);
    if (typeof d.slug === "string") { setSlug(d.slug); setSlugTouched(true); }
    if (d.postType) setPostType(d.postType);
    if (d.status) setStatus(d.status);
    if (typeof d.scheduledLocal === "string") setScheduledLocal(d.scheduledLocal);
    if (typeof d.excerpt === "string") setExcerpt(d.excerpt);
    if (typeof d.contentHtml === "string") setContentHtml(d.contentHtml);
    if (Array.isArray(d.selectedCategoryIds)) {
      setSelectedCategoryIds(d.selectedCategoryIds.filter((v) => typeof v === "number"));
    } else if (Array.isArray((d as { selectedCategories?: unknown }).selectedCategories)) {
      // Legacy autosave stored category NAMES; map to first matching ID.
      const names = (d as { selectedCategories: string[] }).selectedCategories;
      setSelectedCategoryIds(
        names
          .map((name) => availableCategories.find((c) => c.name === name)?.id)
          .filter((id): id is number => typeof id === "number")
      );
    }
    if (typeof d.featuredImageUrl === "string") setFeaturedImageUrl(d.featuredImageUrl);
    if (typeof d.featuredImageAlt === "string") setFeaturedImageAlt(d.featuredImageAlt);
    if (typeof d.youtubeVideoId === "string") setYoutubeVideoId(d.youtubeVideoId);
    if (typeof d.seoTitle === "string") setSeoTitle(d.seoTitle);
    if (typeof d.seoDescription === "string") setSeoDescription(d.seoDescription);
    if (typeof d.focusKeyword === "string") setFocusKeyword(d.focusKeyword);
    if (typeof d.rating === "string") setRating(d.rating);
    if (typeof d.verdictSummary === "string") setVerdictSummary(d.verdictSummary);
    if (typeof d.canonicalUrl === "string") setCanonicalUrl(d.canonicalUrl);
    if (typeof d.noindex === "boolean") setNoindex(d.noindex);
    if (typeof d.ogImageUrl === "string") setOgImageUrl(d.ogImageUrl);
    if (Array.isArray(d.products)) setProducts(d.products);
    if (Array.isArray(d.faqs)) setFaqs(d.faqs);
    if (typeof d.howToStepsText === "string") setHowToStepsText(d.howToStepsText);
    setEditorKey((k) => k + 1);
    setRestoreOffer(null);
    toast.success("Autosave restored. Review, then save.");
  }

  function handleTitleChange(nextTitle: string) {
    setTitle(nextTitle);
    if (!slugTouched) {
      setSlug(normalizePostSlug(nextTitle, postType));
    }
  }

  function toggleCategory(catId: number) {
    setSelectedCategoryIds((prev) =>
      prev.includes(catId) ? prev.filter((c) => c !== catId) : [...prev, catId]
    );
  }

  async function handleFeaturedUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploadingImage(true);
    try {
      const prepared = await prepareImageForUpload(file);
      const fd = new FormData();
      fd.append("file", prepared);
      fd.append("alt", featuredImageAlt || title || file.name);

      const res = await fetch("/api/admin/media", { method: "POST", body: fd });
      const data = (await res.json()) as {
        media?: { url: string };
        error?: { message?: string };
      };
      if (!res.ok || !data.media) {
        toast.error(data.error?.message || "Image upload failed.");
      } else {
        setFeaturedImageUrl(data.media.url);
        toast.success("Uploaded to Cloudflare R2.");
      }
    } catch {
      toast.error("Error uploading image.");
    } finally {
      setUploadingImage(false);
    }
  }

  async function handleSave(overrideStatus?: PostStatus) {
    const targetStatus = overrideStatus ?? status;
    if (!title.trim() || title.trim().length < 5) {
      toast.error("Title must be at least 5 characters.");
      return;
    }

    let publishedAtUnix: number | null = null;
    if (targetStatus === "scheduled") {
      if (!scheduledLocal) {
        toast.error("Select a schedule date and time first.");
        return;
      }
      publishedAtUnix = Math.floor(new Date(scheduledLocal).getTime() / 1000);
    } else if (scheduledLocal) {
      publishedAtUnix = Math.floor(new Date(scheduledLocal).getTime() / 1000);
    }

    setSaving(true);
    try {
      const payload = {
        title: title.trim(),
        slug: slug.trim() || undefined,
        postType,
        status: targetStatus,
        publishedAt: publishedAtUnix,
        excerpt: excerpt.trim() || null,
        contentHtml,
        categoryIds: selectedCategoryIds,
        featuredImageUrl: featuredImageUrl.trim() || null,
        featuredImageAlt: featuredImageAlt.trim() || null,
        youtubeVideoId: youtubeVideoId.trim() || null,
        seoTitle: seoTitle.trim() || null,
        seoDescription: seoDescription.trim() || null,
        focusKeyword: focusKeyword.trim() || null,
        canonicalUrl: canonicalUrl.trim() || null,
        noindex,
        ogImageUrl: ogImageUrl.trim() || null,
        rating: rating ? Number(rating) : null,
        verdictSummary: verdictSummary.trim() || null,
        products: products
          .filter((p) => p.asin.trim() && p.name.trim())
          .map((p) => ({
            ...p,
            imageUrl: p.imageUrl?.trim() || null,
            imageAlt: p.imageAlt?.trim() || null,
            keyFeatures: (p.keyFeatures || []).map((s) => s.trim()).filter(Boolean),
            whyRecommend: p.whyRecommend?.trim() || null,
            pros: (p.pros || []).map((s) => s.trim()).filter(Boolean),
            cons: (p.cons || []).map((s) => s.trim()).filter(Boolean),
            dockFunctions: (p.dockFunctions || [])
              .map((s) => s.trim())
              .filter(Boolean) as typeof p.dockFunctions,
          })),
        faqs: faqs.filter((f) => f.question.trim() && f.answer.trim()),
        howToSteps: parseHowToStepsText(howToStepsText),
      };

      const endpoint = isEdit ? `/api/admin/posts/${initialData!.id}` : "/api/admin/posts";
      const method = isEdit ? "PATCH" : "POST";

      const res = await fetch(endpoint, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = (await res.json()) as {
        post?: { id: number };
        error?: { message?: string };
      };

      if (!res.ok || !data.post) {
        toast.error(data.error?.message || "Failed to save post.");
        setSaving(false);
        return;
      }

      setStatus(targetStatus);
      try { localStorage.removeItem(autosaveKey); } catch { /* noop */ }
      setInitialSnapshotJson(JSON.stringify({ ...snapshot, status: targetStatus }));
      toast.success(isEdit ? "Post updated." : "Post created.");
      if (!isEdit) {
        router.push(`/admin/posts/${data.post.id}`);
      } else {
        router.refresh();
      }
    } catch {
      toast.error("Network error saving post.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Sticky Top Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card p-4">
        <div>
          <h1 className="font-serif text-2xl font-bold text-foreground">
            {isEdit ? "Edit Editorial Post" : "New Editorial Post"}
          </h1>
          <p className="font-mono text-xs text-muted-foreground">
            /{routePrefix}/{slug || "post-slug"}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isDirty && (
            <span className="text-xs text-muted-foreground">Unsaved changes · autosaved locally</span>
          )}
          {isEdit && (
            <Button
              type="button"
              variant="outline"
              onClick={async () => {
                try {
                  const res = await fetch(`/api/admin/posts/${initialData!.id}/preview-token`, { method: "POST" });
                  const data = (await res.json()) as { url?: string };
                  if (data.url) {
                    if (isDirty) toast.info("Preview shows the last saved version — save to include current changes.");
                    window.open(data.url, "_blank", "noopener");
                  } else toast.error("Could not create preview link.");
                } catch { toast.error("Could not create preview link."); }
              }}
            >
              <Eye className="h-4 w-4" />
              <span>Preview</span>
            </Button>
          )}
          <Button
            type="button"
            variant="outline"
            disabled={saving}
            onClick={() => handleSave("draft")}
          >
            Save Draft
          </Button>
          <Button type="button" disabled={saving} onClick={() => handleSave()}>
            <Save className="h-4 w-4" />
            <span>{saving ? "Saving…" : isEdit ? "Update Post" : "Save Post"}</span>
          </Button>
        </div>
      </div>

      {restoreOffer && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-100">
          <span>
            A newer autosave from {new Date(restoreOffer.savedAt).toLocaleString()} exists in this browser.
          </span>
          <span className="flex gap-2">
            <Button type="button" size="sm" onClick={restoreAutosave}>Restore autosave</Button>
            <Button type="button" size="sm" variant="outline" onClick={() => {
              try { localStorage.removeItem(autosaveKey); } catch { /* noop */ }
              setRestoreOffer(null);
            }}>Discard</Button>
          </span>
        </div>
      )}

      {/* 2-Column Workspace */}
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
        {/* Left Column: Content, Products & FAQs */}
        <div className="space-y-6">
          <Card>
            <CardContent className="space-y-4 pt-6">
              <div className="space-y-1.5">
                <Label htmlFor="post-title">Article Title (H1)</Label>
                <Input
                  id="post-title"
                  value={title}
                  onChange={(e) => handleTitleChange(e.target.value)}
                  placeholder="Best Robot Vacuums for Pet Hair (2026)"
                  className="font-serif text-lg font-semibold"
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="post-slug">Clean URL Slug</Label>
                  <Input
                    id="post-slug"
                    value={slug}
                    onChange={(e) => {
                      setSlugTouched(true);
                      setSlug(e.target.value);
                    }}
                    placeholder="robot-vacuums-for-pet-hair"
                    className="font-mono text-xs"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="post-type">Article Archetype (Route Silo)</Label>
                  <Select
                    value={postType}
                    onValueChange={(value) => {
                      const nextType = value as PostType;
                      setPostType(nextType);
                      if (!slugTouched && title) {
                        setSlug(normalizePostSlug(title, nextType));
                      }
                    }}
                  >
                    <SelectTrigger id="post-type">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {POST_TYPES.map((pt) => (
                        <SelectItem key={pt} value={pt}>
                          {POST_TYPE_LABELS[pt]} (/{routePrefixForPostType(pt)}/)
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="post-excerpt">Editorial Summary / Excerpt</Label>
                <Textarea
                  id="post-excerpt"
                  rows={2}
                  value={excerpt}
                  onChange={(e) => setExcerpt(e.target.value)}
                  placeholder="1–2 sentence summary shown below H1 and on archive cards…"
                />
              </div>

              <div className="space-y-1.5">
                <Label>Article Body (Visual TipTap + Raw HTML)</Label>
                <TipTapHtmlEditor key={editorKey} value={contentHtml} onChange={setContentHtml} />
              </div>
            </CardContent>
          </Card>

          {/* Quick Verdict & Structured Products */}
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle className="font-serif text-lg">
                {showProducts
                  ? "Quick Verdict & Structured Top Picks (JSON-LD + Cards)"
                  : verdictLabel}
              </CardTitle>
              {showProducts && (
              <span className="flex gap-2">
                <Button type="button" size="sm" variant="outline" onClick={() => setCatalogOpen(true)}>
                  <Library className="h-3.5 w-3.5" />
                  <span>Add from Catalog</span>
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    setProducts((prev) => [
                      ...prev,
                      { asin: "", name: "", badge: "Best Overall", pros: [], cons: [] },
                    ])
                  }
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Add Product</span>
                </Button>
              </span>
              )}
            </CardHeader>
            <CardContent className="space-y-4">
              <div className={showProducts ? "grid gap-4 sm:grid-cols-[1fr_140px]" : "grid gap-4"}>
                <div className="space-y-1.5">
                  <Label>{verdictLabel}</Label>
                  <Textarea
                    rows={2}
                    value={verdictSummary}
                    onChange={(e) => setVerdictSummary(e.target.value)}
                    placeholder="The Example Robot Vacuum X1 wins for pet owners thanks to LiDAR mapping and a tangle-free brush…"
                  />
                </div>
                {showProducts && (
                <div className="space-y-1.5">
                  <Label>Sweep Pick Editorial Score (1–5, not an Amazon rating)</Label>
                  <Input
                    type="number"
                    step="0.1"
                    min="1"
                    max="5"
                    value={rating}
                    onChange={(e) => setRating(e.target.value)}
                    placeholder="4.8"
                  />
                </div>
                )}
              </div>

              {showProducts && products.map((prod, idx) => (
                <div key={idx} className="space-y-3 rounded-lg border border-border bg-card/60 p-4">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold uppercase text-primary">
                      Product #{idx + 1}
                    </span>
                    <span className="flex items-center gap-1">
                      <button type="button" aria-label="Move product up" disabled={idx === 0}
                        onClick={() => setProducts((prev) => { const next=[...prev]; [next[idx-1],next[idx]]=[next[idx],next[idx-1]]; return next; })}
                        className="rounded p-1 text-muted-foreground hover:bg-secondary disabled:opacity-30">
                        <ArrowUp className="h-3.5 w-3.5" />
                      </button>
                      <button type="button" aria-label="Move product down" disabled={idx === products.length - 1}
                        onClick={() => setProducts((prev) => { const next=[...prev]; [next[idx+1],next[idx]]=[next[idx],next[idx+1]]; return next; })}
                        className="rounded p-1 text-muted-foreground hover:bg-secondary disabled:opacity-30">
                        <ArrowDown className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        aria-label="Remove product"
                        onClick={() => setProducts((prev) => prev.filter((_, i) => i !== idx))}
                        className="rounded p-1 text-destructive hover:bg-secondary"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </span>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-4">
                    <Input
                      placeholder="ASIN (e.g. B0SWEEP001)"
                      value={prod.asin}
                      onChange={(e) =>
                        setProducts((prev) =>
                          prev.map((item, i) =>
                            i === idx ? { ...item, asin: e.target.value.toUpperCase() } : item
                          )
                        )
                      }
                      className="font-mono text-xs"
                    />
                    <Input
                      placeholder="Product Name"
                      value={prod.name}
                      onChange={(e) =>
                        setProducts((prev) =>
                          prev.map((item, i) =>
                            i === idx ? { ...item, name: e.target.value } : item
                          )
                        )
                      }
                      className="sm:col-span-2"
                    />
                    <Input
                      placeholder="Badge (Best Overall)"
                      value={prod.badge || ""}
                      onChange={(e) =>
                        setProducts((prev) =>
                          prev.map((item, i) =>
                            i === idx ? { ...item, badge: e.target.value } : item
                          )
                        )
                      }
                    />
                  </div>
                  <div className="grid gap-3 sm:grid-cols-4">
                    <Input
                      placeholder="Brand"
                      value={prod.brand || ""}
                      onChange={(e) =>
                        setProducts((prev) =>
                          prev.map((item, i) => (i === idx ? { ...item, brand: e.target.value } : item))
                        )
                      }
                    />
                    <Input
                      placeholder="Model"
                      value={prod.model || ""}
                      onChange={(e) =>
                        setProducts((prev) =>
                          prev.map((item, i) => (i === idx ? { ...item, model: e.target.value } : item))
                        )
                      }
                    />
                    <Input
                      placeholder="ASIN UK (optional)"
                      value={prod.asinUk || ""}
                      onChange={(e) =>
                        setProducts((prev) =>
                          prev.map((item, i) =>
                            i === idx ? { ...item, asinUk: e.target.value.toUpperCase() || null } : item
                          )
                        )
                      }
                      className="font-mono text-xs"
                    />
                    <Input
                      placeholder="ASIN CA (optional)"
                      value={prod.asinCa || ""}
                      onChange={(e) =>
                        setProducts((prev) =>
                          prev.map((item, i) =>
                            i === idx ? { ...item, asinCa: e.target.value.toUpperCase() || null } : item
                          )
                        )
                      }
                      className="font-mono text-xs"
                    />
                  </div>
                  <div className="grid gap-3 sm:grid-cols-4">
                    <Input
                      type="number"
                      placeholder="Suction (Pa)"
                      value={prod.suctionPa ?? ""}
                      onChange={(e) =>
                        setProducts((prev) =>
                          prev.map((item, i) =>
                            i === idx
                              ? { ...item, suctionPa: e.target.value ? Number(e.target.value) : null }
                              : item
                          )
                        )
                      }
                    />
                    <Select
                      value={prod.navigationType || NONE_VALUE}
                      onValueChange={(value) =>
                        setProducts((prev) =>
                          prev.map((item, i) =>
                            i === idx
                              ? {
                                  ...item,
                                  navigationType: value === NONE_VALUE ? null : value,
                                }
                              : item
                          )
                        )
                      }
                    >
                      <SelectTrigger aria-label="Navigation type">
                        <SelectValue placeholder="Navigation…" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value={NONE_VALUE}>Navigation…</SelectItem>
                        {NAVIGATION_TYPES.map((n) => (
                          <SelectItem key={n} value={n}>
                            {n}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <Select
                      value={prod.mopType || NONE_VALUE}
                      onValueChange={(value) =>
                        setProducts((prev) =>
                          prev.map((item, i) =>
                            i === idx
                              ? { ...item, mopType: value === NONE_VALUE ? null : value }
                              : item
                          )
                        )
                      }
                    >
                      <SelectTrigger aria-label="Mop type">
                        <SelectValue placeholder="Mop type…" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value={NONE_VALUE}>Mop type…</SelectItem>
                        {MOP_TYPES.map((m) => (
                          <SelectItem key={m} value={m}>
                            {m}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <Input
                      type="number"
                      placeholder="Battery (minutes)"
                      value={prod.batteryMinutes ?? ""}
                      onChange={(e) =>
                        setProducts((prev) =>
                          prev.map((item, i) =>
                            i === idx
                              ? {
                                  ...item,
                                  batteryMinutes: e.target.value ? Number(e.target.value) : null,
                                }
                              : item
                          )
                        )
                      }
                    />
                  </div>
                  <div className="grid gap-3 sm:grid-cols-4">
                    <Input
                      placeholder="Dock functions (comma-separated: self-empty, mop-wash…)"
                      value={(prod.dockFunctions || []).join(", ")}
                      onChange={(e) =>
                        setProducts((prev) =>
                          prev.map((item, i) =>
                            i === idx
                              ? {
                                  ...item,
                                  // Keep raw text while typing (trimming here
                                  // eats the space after a comma); normalize on save.
                                  dockFunctions: e.target.value.split(","),
                                }
                              : item
                          )
                        )
                      }
                      className="sm:col-span-2"
                    />
                    <Input
                      placeholder="Best for (e.g. pet hair on carpet)"
                      value={prod.bestFor || ""}
                      onChange={(e) =>
                        setProducts((prev) =>
                          prev.map((item, i) => (i === idx ? { ...item, bestFor: e.target.value } : item))
                        )
                      }
                    />
                    <Input
                      type="number"
                      step="0.1"
                      min="1"
                      max="5"
                      placeholder="Editorial score (1–5)"
                      value={prod.editorialScore ?? prod.rating ?? ""}
                      onChange={(e) =>
                        setProducts((prev) =>
                          prev.map((item, i) =>
                            i === idx
                              ? {
                                  ...item,
                                  editorialScore: e.target.value ? Number(e.target.value) : null,
                                  rating: e.target.value ? Number(e.target.value) : null,
                                }
                              : item
                          )
                        )
                      }
                    />
                  </div>
                  <ProductImageField
                    imageUrl={prod.imageUrl}
                    imageAlt={prod.imageAlt}
                    altFallback={prod.name}
                    onChange={(patch) =>
                      setProducts((prev) =>
                        prev.map((item, i) => (i === idx ? { ...item, ...patch } : item))
                      )
                    }
                  />
                  <Textarea
                    rows={2}
                    placeholder="Key Features (one per line, from Top Highlights)"
                    value={(prod.keyFeatures || []).join("\n")}
                    onChange={(e) =>
                      setProducts((prev) =>
                        prev.map((item, i) =>
                          i === idx
                            ? { ...item, keyFeatures: e.target.value.split("\n") }
                            : item
                        )
                      )
                    }
                  />
                  <Textarea
                    rows={2}
                    placeholder="Why We Recommend It (one short paragraph)"
                    value={prod.whyRecommend || ""}
                    onChange={(e) =>
                      setProducts((prev) =>
                        prev.map((item, i) =>
                          i === idx ? { ...item, whyRecommend: e.target.value } : item
                        )
                      )
                    }
                  />
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Textarea
                      rows={2}
                      placeholder="Pros (one per line)"
                      value={(prod.pros || []).join("\n")}
                      onChange={(e) =>
                        setProducts((prev) =>
                          prev.map((item, i) =>
                            i === idx
                              ? {
                                  ...item,
                                  // Keep raw lines while typing (trimming here
                                  // eats trailing spaces); normalize on save.
                                  pros: e.target.value.split("\n"),
                                }
                              : item
                          )
                        )
                      }
                    />
                    <Textarea
                      rows={2}
                      placeholder="Cons / Trade-offs (one per line)"
                      value={(prod.cons || []).join("\n")}
                      onChange={(e) =>
                        setProducts((prev) =>
                          prev.map((item, i) =>
                            i === idx
                              ? {
                                  ...item,
                                  // Keep raw lines while typing (trimming here
                                  // eats trailing spaces); normalize on save.
                                  cons: e.target.value.split("\n"),
                                }
                              : item
                          )
                        )
                      }
                    />
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>

          {/* Structured How-To / fix steps */}
          {showSteps && (
            <Card>
              <CardHeader>
                <CardTitle className="font-serif text-lg">
                  {postType === "troubleshooting" ? "Fix Steps" : "How-To Steps"} (numbered section{postType === "howto" ? " + HowTo schema" : ""})
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                <Label htmlFor="howto-steps">One step per line: Step title | step text</Label>
                <Textarea
                  id="howto-steps"
                  rows={6}
                  value={howToStepsText}
                  onChange={(e) => setHowToStepsText(e.target.value)}
                  placeholder={"Clean the charging contacts | Wipe both contacts with a dry microfiber cloth.\nReseat the robot | Place it on the dock until the charge light turns on."}
                />
                <p className="text-xs text-muted-foreground">
                  Lines without a | use the whole line as both title and text.
                </p>
              </CardContent>
            </Card>
          )}

          {/* Structured FAQs */}
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle className="font-serif text-lg">FAQ Section (FAQPage Schema)</CardTitle>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setFaqs((prev) => [...prev, { question: "", answer: "" }])}
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Add FAQ</span>
              </Button>
            </CardHeader>
            <CardContent className="space-y-3">
              {faqs.map((faq, idx) => (
                <div key={idx} className="space-y-2 rounded-lg border border-border p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <Input
                      placeholder="Question"
                      value={faq.question}
                      onChange={(e) =>
                        setFaqs((prev) =>
                          prev.map((f, i) => (i === idx ? { ...f, question: e.target.value } : f))
                        )
                      }
                    />
                    <button
                      type="button"
                      onClick={() => setFaqs((prev) => prev.filter((_, i) => i !== idx))}
                      className="text-muted-foreground hover:text-destructive"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                  <Textarea
                    rows={2}
                    placeholder="Concise, helpful answer…"
                    value={faq.answer}
                    onChange={(e) =>
                      setFaqs((prev) =>
                        prev.map((f, i) => (i === idx ? { ...f, answer: e.target.value } : f))
                      )
                    }
                  />
                </div>
              ))}
            </CardContent>
          </Card>
        </div>

        {/* Right Column: Publishing, SEO SERP Preview, Media & YouTube */}
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="font-serif text-lg">Publishing & Schedule</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="post-status">Status</Label>
                <Select
                  value={status}
                  onValueChange={(value) => setStatus(value as PostStatus)}
                >
                  <SelectTrigger id="post-status">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {POST_STATUSES.map((st) => (
                      <SelectItem key={st} value={st}>
                        {st.toUpperCase()}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="schedule-dt">Publish / Schedule Date & Time</Label>
                <Input
                  id="schedule-dt"
                  type="datetime-local"
                  value={scheduledLocal}
                  onChange={(e) => setScheduledLocal(e.target.value)}
                />
              </div>

              <div className="space-y-2">
                <Label>Categories</Label>
                <div className="flex flex-wrap gap-1.5">
                  {availableCategories.map((cat) => {
                    const active = selectedCategoryIds.includes(cat.id);
                    const duplicateName =
                      availableCategories.filter((c) => c.name === cat.name).length > 1;
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => toggleCategory(cat.id)}
                        className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                          active
                            ? "border-primary bg-primary text-primary-foreground"
                            : "border-border bg-background text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        {duplicateName ? `${cat.name} (${cat.slug})` : cat.name}
                      </button>
                    );
                  })}
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="font-serif text-lg">SEO & SERP Preview</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <SerpPreview
                title={title}
                seoTitle={seoTitle}
                description={seoDescription || excerpt}
                slug={slug}
                routePrefix={routePrefix}
              />

              <div className="space-y-1.5">
                <Label>Focus Keyword</Label>
                <Input
                  value={focusKeyword}
                  onChange={(e) => setFocusKeyword(e.target.value)}
                  placeholder="best robot vacuum for pet hair"
                />
              </div>

              <div className="space-y-1.5">
                <Label>Custom SEO Title (≤ 60 chars)</Label>
                <Input
                  value={seoTitle}
                  onChange={(e) => setSeoTitle(e.target.value)}
                  placeholder="Leave blank to use Article Title | Sweep Pick"
                />
              </div>

              <div className="space-y-1.5">
                <Label>Meta Description (≤ 155 chars)</Label>
                <Textarea
                  rows={3}
                  value={seoDescription}
                  onChange={(e) => setSeoDescription(e.target.value)}
                  placeholder="Summarize the research and top pick…"
                />
              </div>

              <div className="space-y-1.5">
                <Label>Canonical URL (optional)</Label>
                <Input
                  value={canonicalUrl}
                  onChange={(e) => setCanonicalUrl(e.target.value)}
                  placeholder="Leave blank for the post URL"
                  className="font-mono text-xs"
                />
              </div>

              <div className="space-y-1.5">
                <Label>OG / Social Image URL (optional)</Label>
                <Input
                  value={ogImageUrl}
                  onChange={(e) => setOgImageUrl(e.target.value)}
                  placeholder="Leave blank to use featured image"
                  className="font-mono text-xs"
                />
              </div>

              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={noindex}
                  onChange={(e) => setNoindex(e.target.checked)}
                  className="h-4 w-4 accent-primary"
                />
                <span>Noindex (exclude from search + sitemap)</span>
              </label>

              <div className="rounded-lg border border-border bg-background p-3">
                <p className="mb-2 text-xs font-bold uppercase tracking-wide text-muted-foreground">
                  SEO Checklist
                </p>
                <ul className="space-y-1.5">
                  {buildSeoChecklist({
                    title, seoTitle, seoDescription, slug, focusKeyword,
                    contentHtml, featuredImageUrl, featuredImageAlt,
                    faqCount: faqs.filter((f) => f.question.trim() && f.answer.trim()).length,
                    postType,
                  }).map((check) => (
                    <li key={check.id} className="flex items-start gap-2 text-sm" title={check.pass ? undefined : check.hint}>
                      {check.pass ? (
                        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-green-600 dark:text-green-400" />
                      ) : (
                        <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
                      )}
                      <span className={check.pass ? "" : "text-muted-foreground"}>
                        {check.label}
                        {!check.pass && <span className="block text-xs">{check.hint}</span>}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="rounded-lg border border-border bg-background p-3">
                <p className="mb-2 text-xs font-bold uppercase tracking-wide text-muted-foreground">
                  Readability Hints
                </p>
                <ul className="space-y-1.5">
                  {analyzeReadability(contentHtml).hints.map((check) => (
                    <li key={check.id} className="flex items-start gap-2 text-sm" title={check.pass ? undefined : check.hint}>
                      {check.pass ? (
                        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-green-600 dark:text-green-400" />
                      ) : (
                        <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
                      )}
                      <span className={check.pass ? "" : "text-muted-foreground"}>
                        {check.label}
                        {!check.pass && <span className="block text-xs">{check.hint}</span>}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="font-serif text-lg">Media & YouTube Video</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-1.5">
                <Label>Featured Image URL (R2 WebP)</Label>
                <Input
                  value={featuredImageUrl}
                  onChange={(e) => setFeaturedImageUrl(e.target.value)}
                  placeholder="https://media.sweeppick.com/posts/..."
                />
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setFeaturedPickerOpen(true)}
                  className="inline-flex items-center gap-2 rounded-md border border-border bg-secondary px-3 py-2 text-xs font-medium text-secondary-foreground hover:opacity-90"
                >
                  <Library className="h-3.5 w-3.5" />
                  <span>Choose from Library</span>
                </button>
                <label className="inline-flex cursor-pointer items-center gap-2 rounded-md border border-border bg-secondary px-3 py-2 text-xs font-medium text-secondary-foreground hover:opacity-90">
                  <Upload className="h-3.5 w-3.5" />
                  <span>{uploadingImage ? "Uploading to R2…" : "Upload WebP/Image to R2"}</span>
                  <input
                    type="file"
                    accept="image/webp,image/jpeg,image/png,image/avif"
                    onChange={handleFeaturedUpload}
                    className="hidden"
                  />
                </label>
              </div>

              <div className="space-y-1.5">
                <Label>Featured Image Alt Text</Label>
                <Input
                  value={featuredImageAlt}
                  onChange={(e) => setFeaturedImageAlt(e.target.value)}
                  placeholder="Example Robot Vacuum X1 cleaning hardwood floors"
                />
              </div>

              <div className="space-y-1.5">
                <Label>YouTube Video ID (for Review Embed + VideoObject Schema)</Label>
                <Input
                  value={youtubeVideoId}
                  onChange={(e) => setYoutubeVideoId(e.target.value)}
                  placeholder="e.g. dQw4w9WgXcQ"
                  className="font-mono text-xs"
                />
              </div>
            </CardContent>
          </Card>

          {isEdit && initialData?.id ? <PostHistoryPanel postId={initialData.id} /> : null}
        </div>
      </div>

      {featuredPickerOpen && (
        <ImageInsertDialog
          onClose={() => setFeaturedPickerOpen(false)}
          onInsert={(src, alt) => {
            setFeaturedImageUrl(src);
            if (alt) setFeaturedImageAlt(alt);
            setFeaturedPickerOpen(false);
          }}
        />
      )}
      {catalogOpen && (
        <CatalogPickerDialog
          existingAsins={products.map((p) => p.asin.toUpperCase())}
          onClose={() => setCatalogOpen(false)}
          onPick={(product) => {
            setProducts((prev) => [...prev, product]);
            setCatalogOpen(false);
            toast.success(`Added ${product.name} from catalog.`);
          }}
        />
      )}
    </div>
  );
}

interface CatalogProduct {
  asin: string;
  asinUk: string | null;
  asinCa: string | null;
  title: string;
  brand: string | null;
  model: string | null;
  imageUrl: string | null;
  imageAlt: string | null;
  suctionPa: number | null;
  navigationType: string | null;
  obstacleAvoidance: string | null;
  mopType: string | null;
  dockFunctionsJson: string | null;
  batteryMinutes: number | null;
  dustbinMl: number | null;
  waterTankMl: number | null;
  heightCm: number | null;
  noiseDb: number | null;
  floorTypesJson: string | null;
  petHairSuitability: string | null;
  appVoiceSupport: string | null;
  ourRating: number | null;
  prosJson: string | null;
  consJson: string | null;
  bestFor: string | null;
}

function parseJsonArray(raw: string | null): string[] {
  if (!raw) return [];
  try {
    const v = JSON.parse(raw) as unknown;
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}

/** Pick a Manual Products catalog entry; prefills the post product (single source of truth for specs). */
function CatalogPickerDialog({
  existingAsins,
  onClose,
  onPick,
}: {
  existingAsins: string[];
  onClose: () => void;
  onPick: (product: SchemaProductItem) => void;
}) {
  const [query, setQuery] = React.useState("");
  const [items, setItems] = React.useState<CatalogProduct[]>([]);
  const [loading, setLoading] = React.useState(true);

  React.useEffect(() => {
    (async () => {
      try {
        const res = await fetch("/api/admin/products");
        const data = (await res.json()) as { products?: CatalogProduct[] };
        setItems(data.products ?? []);
      } catch {
        setItems([]);
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const q = query.trim().toLowerCase();
  const filtered = items.filter(
    (p) =>
      !q ||
      p.title.toLowerCase().includes(q) ||
      p.asin.toLowerCase().includes(q) ||
      (p.brand ?? "").toLowerCase().includes(q) ||
      (p.model ?? "").toLowerCase().includes(q)
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/50 p-4 pt-[10vh]"
      role="dialog"
      aria-modal="true"
      aria-label="Add product from catalog"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-lg rounded-xl border border-border bg-popover p-5 text-popover-foreground shadow-xl">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="font-serif text-lg font-bold">Add from Catalog</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="rounded p-1 text-muted-foreground hover:bg-secondary">
            ✕
          </button>
        </div>
        <Input
          autoFocus
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search catalog by name, brand, model or ASIN…"
        />
        <div className="mt-3 max-h-80 space-y-1 overflow-y-auto">
          {loading && (
            <div className="space-y-1 py-1" aria-label="Loading catalog">
              {Array.from({ length: 4 }).map((_, i) => (
                <div
                  key={i}
                  className="flex w-full items-center justify-between gap-2 rounded-lg border border-border px-3 py-2"
                  aria-hidden="true"
                >
                  <span className="min-w-0 flex-1">
                    <Skeleton className={`h-5 ${i % 2 ? "w-3/5" : "w-4/5"}`} />
                    <Skeleton className="h-4 w-2/5" />
                  </span>
                  <Skeleton className="h-4 w-8 shrink-0" />
                </div>
              ))}
            </div>
          )}
          {!loading && filtered.length === 0 && (
            <p className="py-3 text-sm text-muted-foreground">
              No catalog products found. Add products under Manual Products first.
            </p>
          )}
          {filtered.map((p) => {
            const already = existingAsins.includes(p.asin.toUpperCase());
            return (
              <button
                key={p.asin}
                type="button"
                disabled={already}
                onClick={() =>
                  onPick({
                    asin: p.asin,
                    asinUk: p.asinUk,
                    asinCa: p.asinCa,
                    name: p.title,
                    brand: p.brand,
                    model: p.model,
                    badge: "",
                    imageUrl: p.imageUrl,
                    imageAlt: p.imageAlt,
                    editorialScore: p.ourRating,
                    rating: p.ourRating,
                    suctionPa: p.suctionPa,
                    navigationType: p.navigationType,
                    obstacleAvoidance: p.obstacleAvoidance,
                    mopType: p.mopType,
                    dockFunctions: parseJsonArray(p.dockFunctionsJson) as SchemaProductItem["dockFunctions"],
                    batteryMinutes: p.batteryMinutes,
                    dustbinMl: p.dustbinMl,
                    waterTankMl: p.waterTankMl,
                    heightCm: p.heightCm,
                    noiseDb: p.noiseDb,
                    floorTypes: parseJsonArray(p.floorTypesJson) as SchemaProductItem["floorTypes"],
                    petHairSuitability: p.petHairSuitability,
                    appVoiceSupport: p.appVoiceSupport,
                    bestFor: p.bestFor,
                    pros: parseJsonArray(p.prosJson),
                    cons: parseJsonArray(p.consJson),
                  })
                }
                className="flex w-full items-center justify-between gap-2 rounded-lg border border-border px-3 py-2 text-left hover:bg-secondary disabled:opacity-50"
              >
                <span className="min-w-0">
                  <span className="block truncate text-sm font-medium">{p.title}</span>
                  <span className="block font-mono text-xs text-muted-foreground">
                    {p.asin}{p.brand ? ` · ${p.brand}` : ""}{p.model ? ` ${p.model}` : ""}
                  </span>
                </span>
                <span className="shrink-0 text-xs font-semibold text-primary">
                  {already ? "Added" : "Add"}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
