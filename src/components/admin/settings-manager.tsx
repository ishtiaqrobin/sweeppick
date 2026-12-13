"use client";

import * as React from "react";
import { Download, KeyRound, RefreshCw, Save, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label, Textarea } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { useConfirmDialog } from "@/components/admin/confirm-dialog";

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
  const [siteName, setSiteName] = React.useState("SweepPick");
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
        setSiteName(settings.siteName || "SweepPick");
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
      {confirmDialog}
    </div>
  );
}
