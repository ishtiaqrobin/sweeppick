"use client";

import * as React from "react";
import { Download, KeyRound, RefreshCw, Save, Trash2, Upload } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label, Textarea } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { useConfirmDialog } from "@/components/admin/confirm-dialog";
import { ChangePasswordCard } from "@/components/admin/change-password-card";

interface BackupPreview {
  posts: number;
  categories: number;
  products: number;
  mediaRefs: number;
  redirects: number;
  postCategoryLinks: number;
  hasSettings: boolean;
  amazonTags: { us: string; uk: string; ca: string } | null;
  exportedAt: string | null;
}

interface RestoreResult {
  categoriesUpserted: number;
  productsUpserted: number;
  postsInserted: number;
  postsUpdated: number;
  mediaRefsInserted: number;
  redirectsUpserted: number;
  linksMerged: number;
  settingsApplied: boolean;
}

interface ApiKeyItem {
  id: number;
  name: string;
  createdAt: number;
  lastUsedAt: number | null;
  revokedAt: number | null;
}

export function SettingsManager({
  indexNowStatus,
}: {
  /** Server-rendered last-IndexNow-ping card, slotted in by the page. */
  indexNowStatus?: React.ReactNode;
}) {
  const [siteName, setSiteName] = React.useState("Sweep Pick");
  const [tagline, setTagline] = React.useState("");
  const [amazonTagUs, setAmazonTagUs] = React.useState("");
  const [amazonTagUk, setAmazonTagUk] = React.useState("");
  const [amazonTagCa, setAmazonTagCa] = React.useState("");
  const [youtubeChannelUrl, setYoutubeChannelUrl] = React.useState("");
  const [authorName, setAuthorName] = React.useState("");
  const [authorBio, setAuthorBio] = React.useState("");
  const [disclosureText, setDisclosureText] = React.useState("");

  const [apiKeys, setApiKeys] = React.useState<ApiKeyItem[]>([]);
  const [newKeyName, setNewKeyName] = React.useState("sweeppick-writer");
  const [createdRawKey, setCreatedRawKey] = React.useState<string | null>(null);
  const [saving, setSaving] = React.useState(false);
  const [loading, setLoading] = React.useState(true);
  const [restoreFileName, setRestoreFileName] = React.useState<string | null>(null);
  const [restorePreview, setRestorePreview] = React.useState<BackupPreview | null>(null);
  const [restorePayload, setRestorePayload] = React.useState<string | null>(null);
  const [restoreResult, setRestoreResult] = React.useState<RestoreResult | null>(null);
  const [restoring, setRestoring] = React.useState(false);
  const [confirm, confirmDialog] = useConfirmDialog();

  const loadData = React.useCallback(async () => {
    try {
      const [sRes, kRes] = await Promise.all([
        fetch("/api/admin/settings"),
        fetch("/api/admin/api-keys"),
      ]);
      if (sRes.ok) {
        const { settings } = (await sRes.json()) as {
          settings: Record<string, string | null | undefined>;
        };
        setSiteName(settings.siteName || "Sweep Pick");
        setTagline(settings.tagline || "");
        setAmazonTagUs(settings.amazonTagUs || "");
        setAmazonTagUk(settings.amazonTagUk || "");
        setAmazonTagCa(settings.amazonTagCa || "");
        setYoutubeChannelUrl(settings.youtubeChannelUrl || "");
        setAuthorName(settings.authorName || "");
        setAuthorBio(settings.authorBio || "");
        setDisclosureText(settings.disclosureText || "");
      }
      if (kRes.ok) {
        const data = (await kRes.json()) as { apiKeys?: ApiKeyItem[] };
        setApiKeys(data.apiKeys || []);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    const frame = requestAnimationFrame(() => {
      void loadData();
    });
    return () => cancelAnimationFrame(frame);
  }, [loadData]);

  async function handleSaveSettings(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/admin/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          siteName,
          tagline,
          amazonTagUs,
          amazonTagUk,
          amazonTagCa,
          youtubeChannelUrl,
          authorName,
          authorBio,
          disclosureText,
        }),
      });
      if (res.ok) {
        toast.success("Site settings saved & cache revalidated.");
      } else {
        toast.error("Failed to update settings.");
      }
    } finally {
      setSaving(false);
    }
  }

  async function handleCreateKey() {
    const res = await fetch("/api/admin/api-keys", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: newKeyName }),
    });
    const data = (await res.json()) as {
      rawKey?: string;
      error?: { message?: string };
    };
    if (res.ok && data.rawKey) {
      setCreatedRawKey(data.rawKey);
      toast.success("API key generated. Copy it now—it will not be shown again.");
      await loadData();
    } else {
      toast.error(data.error?.message || "Failed to generate key.");
    }
  }

  function handleRevokeKey(key: ApiKeyItem) {
    void confirm({
      title: `Revoke API key "${key.name}"?`,
      description:
        "Any software using this key (e.g. sweeppick-writer) will immediately lose API access. This cannot be undone — you would need to generate a new key.",
      confirmLabel: "Revoke key",
      onConfirm: async () => {
        const res = await fetch(`/api/admin/api-keys?id=${key.id}`, { method: "DELETE" });
        if (!res.ok) {
          toast.error("Failed to revoke API key.");
          return;
        }
        toast.success("API key revoked.");
        await loadData();
      },
    });
  }

  async function handleRestoreFile(file: File | undefined) {
    setRestoreResult(null);
    setRestorePreview(null);
    setRestorePayload(null);
    setRestoreFileName(file?.name ?? null);
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) {
      toast.error("Backup file too large (max 10 MB).");
      return;
    }
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as {
        exportedAt?: string;
        data?: Record<string, unknown>;
      };
      const data = parsed.data;
      if (!data || typeof data !== "object") {
        toast.error("Not a Sweep Pick backup file (missing data section).");
        return;
      }
      const count = (key: string) => (Array.isArray(data[key]) ? data[key].length : 0);
      const settings = Array.isArray(data.siteSettings)
        ? (data.siteSettings[0] as Record<string, string> | undefined)
        : undefined;
      setRestorePreview({
        posts: count("posts"),
        categories: count("categories"),
        products: count("manualProducts"),
        mediaRefs: count("media"),
        redirects: count("redirects"),
        postCategoryLinks: count("postCategories"),
        hasSettings: Boolean(settings),
        amazonTags: settings
          ? {
              us: settings.amazonTagUs ?? "",
              uk: settings.amazonTagUk ?? "",
              ca: settings.amazonTagCa ?? "",
            }
          : null,
        exportedAt: parsed.exportedAt ?? null,
      });
      setRestorePayload(text);
    } catch {
      toast.error("Backup file is not valid JSON.");
    }
  }

  function handleRestore() {
    if (!restorePreview || !restorePayload) return;
    const p = restorePreview;
    void confirm({
      title: `Merge-restore backup${restoreFileName ? ` "${restoreFileName}"` : ""}?`,
      description: (
        <>
          Merge only — nothing is deleted. Upserts {p.posts} posts, {p.categories}{" "}
          categories, {p.products} products, {p.mediaRefs} media references,{" "}
          {p.redirects} redirects and {p.postCategoryLinks} post-category links
          (existing items with the same slug/ASIN are overwritten).
          {p.hasSettings && p.amazonTags ? (
            <>
              {" "}
              Site settings will also be overwritten, including Amazon tags (US:{" "}
              {p.amazonTags.us || "—"}, UK: {p.amazonTags.uk || "—"}, CA:{" "}
              {p.amazonTags.ca || "—"}).
            </>
          ) : null}{" "}
          API keys and secrets are never restored.
        </>
      ),
      confirmLabel: "Merge restore",
      destructive: false,
      onConfirm: async () => {
        setRestoring(true);
        try {
          const res = await fetch("/api/admin/backup/restore", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: restorePayload,
          });
          const data = (await res.json()) as {
            result?: RestoreResult;
            error?: { message?: string };
          };
          if (!res.ok || !data.result) {
            toast.error(data.error?.message || "Restore failed.");
            return;
          }
          setRestoreResult(data.result);
          toast.success(
            `Restore complete: ${data.result.postsInserted} posts added, ${data.result.postsUpdated} updated.`
          );
          await loadData();
        } finally {
          setRestoring(false);
        }
      },
    });
  }

  async function handlePurgeCache() {
    const res = await fetch("/api/admin/revalidate", { method: "POST" });
    if (res.ok) toast.success("ISR & Sitemap cache purged.");
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-serif text-3xl font-bold">Site Settings, API Keys & Backup</h1>
          <p className="text-sm text-muted-foreground">
            Configure Amazon Associates tags, E-E-A-T author profile, writer API keys, and full
            backups.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button type="button" variant="outline" onClick={handlePurgeCache}>
            <RefreshCw className="h-4 w-4" />
            <span>Purge ISR Cache</span>
          </Button>
          {/* Plain anchor: this is a JSON file download, not a page navigation. */}
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
          <a
            href="/api/admin/backup"
            className="inline-flex h-10 items-center gap-2 rounded-md bg-secondary px-4 text-sm font-semibold text-secondary-foreground hover:opacity-90"
          >
            <Download className="h-4 w-4" />
            <span>Download Full JSON Backup</span>
          </a>
        </div>
      </div>

      {indexNowStatus}

      <Card>
        <CardHeader>
          <CardTitle className="font-serif text-xl">Brand, Amazon Tags & Author E-E-A-T</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSaveSettings} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Site Name</Label>
                <Input value={siteName} onChange={(e) => setSiteName(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label>Tagline</Label>
                <Input value={tagline} onChange={(e) => setTagline(e.target.value)} />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label>Amazon US Tracking ID</Label>
                <Input
                  value={amazonTagUs}
                  onChange={(e) => setAmazonTagUs(e.target.value)}
                  placeholder="example-20"
                  className="font-mono text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label>Amazon UK Tracking ID (Optional)</Label>
                <Input
                  value={amazonTagUk}
                  onChange={(e) => setAmazonTagUk(e.target.value)}
                  placeholder="example-21"
                  className="font-mono text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label>Amazon CA Tracking ID (Optional)</Label>
                <Input
                  value={amazonTagCa}
                  onChange={(e) => setAmazonTagCa(e.target.value)}
                  placeholder="exampleca-20"
                  className="font-mono text-xs"
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Author Display Name</Label>
                <Input value={authorName} onChange={(e) => setAuthorName(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label>YouTube Channel URL (Person/Org sameAs Schema)</Label>
                <Input
                  value={youtubeChannelUrl}
                  onChange={(e) => setYoutubeChannelUrl(e.target.value)}
                  placeholder="https://www.youtube.com/@your-channel"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label>Author Bio (Shown on every article)</Label>
              <Textarea
                rows={2}
                value={authorBio}
                onChange={(e) => setAuthorBio(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label>FTC & Amazon Associates Disclosure Text</Label>
              <Input
                value={disclosureText}
                onChange={(e) => setDisclosureText(e.target.value)}
              />
            </div>

            <Button type="submit" disabled={saving || loading}>
              <Save className="h-4 w-4" />
              <span>{saving ? "Saving…" : "Save Settings"}</span>
            </Button>
          </form>
        </CardContent>
      </Card>

      {/* Writer API Keys */}
      <Card>
        <CardHeader>
          <CardTitle className="font-serif text-xl">Writer Integration API Keys (/api/v1/*)</CardTitle>
          <CardDescription>
            Bearer tokens for sweeppick-writer. Only SHA-256 hashes are stored in D1.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <Input
              value={newKeyName}
              onChange={(e) => setNewKeyName(e.target.value)}
              placeholder="Key label (e.g. sweeppick-writer)"
              className="max-w-xs"
            />
            <Button type="button" onClick={handleCreateKey}>
              <KeyRound className="h-4 w-4" />
              <span>Generate API Key</span>
            </Button>
          </div>

          {createdRawKey && (
            <div className="rounded-lg border border-primary bg-accent p-4 text-xs">
              <p className="font-bold text-accent-foreground">
                Copy this API Key now (shown once):
              </p>
              <code className="mt-1 block break-all font-mono text-sm font-semibold">
                {createdRawKey}
              </code>
            </div>
          )}

          <div className="divide-y divide-border text-xs">
            {loading &&
              [0, 1].map((i) => (
                <div
                  key={i}
                  className="flex items-center justify-between py-2.5"
                  aria-hidden="true"
                >
                  <div className="flex items-center">
                    <Skeleton className="h-4 w-32" />
                    <Skeleton className="ml-2 h-4 w-28" />
                  </div>
                  <Skeleton className="h-4 w-16" />
                </div>
              ))}
            {apiKeys.map((k) => (
              <div key={k.id} className="flex items-center justify-between py-2.5">
                <div>
                  <span className="font-semibold">{k.name}</span>
                  <span className="ml-2 text-muted-foreground">
                    Created {new Date(k.createdAt * 1000).toLocaleDateString()}
                  </span>
                  {k.revokedAt && (
                    <span className="ml-2 font-semibold text-destructive">(REVOKED)</span>
                  )}
                </div>
                {!k.revokedAt && (
                  <button
                    type="button"
                    onClick={() => handleRevokeKey(k)}
                    className="inline-flex items-center gap-1 text-destructive hover:underline"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>Revoke</span>
                  </button>
                )}
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      <ChangePasswordCard />

      {/* Backup restore (merge-only) */}
      <Card>
        <CardHeader>
          <CardTitle className="font-serif text-xl">Backup Restore (Merge)</CardTitle>
          <CardDescription>
            Restore a downloaded JSON backup by merging: posts, categories,
            products, media references, redirects and settings are upserted by
            slug/ASIN. Nothing is deleted; API keys and secrets never restore.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-md border border-border bg-secondary px-3 py-2 text-xs font-medium text-secondary-foreground hover:opacity-90">
              <Upload className="h-3.5 w-3.5" />
              <span>{restoreFileName ?? "Choose backup JSON…"}</span>
              <input
                type="file"
                accept="application/json,.json"
                className="hidden"
                onChange={(e) => void handleRestoreFile(e.target.files?.[0])}
              />
            </label>
            <Button
              type="button"
              disabled={!restorePreview || restoring}
              onClick={handleRestore}
            >
              <Upload className="h-4 w-4" />
              <span>{restoring ? "Restoring…" : "Merge Restore"}</span>
            </Button>
          </div>

          {restorePreview && (
            <div className="rounded-lg border border-border bg-background p-3 text-sm">
              <p className="mb-2 text-xs font-bold uppercase tracking-wide text-muted-foreground">
                Preview{restorePreview.exportedAt ? ` — exported ${restorePreview.exportedAt}` : ""}
              </p>
              <ul className="grid gap-1 sm:grid-cols-2">
                <li>Posts: <span className="font-mono font-bold tabular-nums">{restorePreview.posts}</span></li>
                <li>Categories: <span className="font-mono font-bold tabular-nums">{restorePreview.categories}</span></li>
                <li>Products: <span className="font-mono font-bold tabular-nums">{restorePreview.products}</span></li>
                <li>Media references: <span className="font-mono font-bold tabular-nums">{restorePreview.mediaRefs}</span></li>
                <li>Redirects: <span className="font-mono font-bold tabular-nums">{restorePreview.redirects}</span></li>
                <li>Post-category links: <span className="font-mono font-bold tabular-nums">{restorePreview.postCategoryLinks}</span></li>
                <li>
                  Settings:{" "}
                  {restorePreview.hasSettings && restorePreview.amazonTags
                    ? `yes (Amazon tags US ${restorePreview.amazonTags.us || "—"} / UK ${restorePreview.amazonTags.uk || "—"} / CA ${restorePreview.amazonTags.ca || "—"})`
                    : "none"}
                </li>
                <li>Mode: Merge (upsert, never delete)</li>
              </ul>
            </div>
          )}

          {restoreResult && (
            <div className="rounded-lg border border-primary bg-accent p-3 text-sm text-accent-foreground">
              <p className="font-bold">Restore complete</p>
              <p>
                Posts {restoreResult.postsInserted} added / {restoreResult.postsUpdated}{" "}
                updated · Categories {restoreResult.categoriesUpserted} · Products{" "}
                {restoreResult.productsUpserted} · Media references{" "}
                {restoreResult.mediaRefsInserted} added · Redirects{" "}
                {restoreResult.redirectsUpserted} · Links {restoreResult.linksMerged} ·
                Settings {restoreResult.settingsApplied ? "applied" : "not in backup"}.
              </p>
            </div>
          )}
        </CardContent>
      </Card>
      {confirmDialog}
    </div>
  );
}
