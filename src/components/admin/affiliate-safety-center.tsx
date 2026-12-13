"use client";

import * as React from "react";
import { AlertTriangle, RotateCcw, ShieldAlert, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import type { AffiliateMode } from "@/lib/constants";

interface TagLogRow {
  id: number;
  oldTag: string | null;
  newTag: string | null;
  mode: "bulk_replace" | "emergency_disable" | "emergency_enable";
  affected: number;
  createdAt: number;
}

export function AffiliateSafetyCenter({
  brokenLinks,
}: {
  /** Server-rendered broken internal-link report, slotted in by the page. */
  brokenLinks?: React.ReactNode;
}) {
  const [mode, setMode] = React.useState<AffiliateMode>("active");
  const [tags, setTags] = React.useState({ us: "", uk: "", ca: "" });
  const [history, setHistory] = React.useState<TagLogRow[]>([]);
  const [health, setHealth] = React.useState({
    total: 0,
    withTag: 0,
    withoutTag: 0,
    brokenAsins: [] as string[],
  });

  const [confirmText, setConfirmText] = React.useState("");
  const [oldTag, setOldTag] = React.useState("");
  const [newTag, setNewTag] = React.useState("");
  const [previewInfo, setPreviewInfo] = React.useState<{
    postsAffected: number;
    linksAffected: number;
    sample: string[];
  } | null>(null);
  const [busy, setBusy] = React.useState(false);
  const [loading, setLoading] = React.useState(true);

  const loadAll = React.useCallback(async () => {
    try {
      const [statusRes, healthRes] = await Promise.all([
        fetch("/api/admin/affiliate/status"),
        fetch("/api/admin/affiliate/health"),
      ]);
      if (statusRes.ok) {
        const s = (await statusRes.json()) as {
          mode: AffiliateMode;
          tags: { us: string; uk: string; ca: string };
          history?: TagLogRow[];
        };
        setMode(s.mode);
        setTags(s.tags);
        setHistory(s.history || []);
        setOldTag((prev) => prev || s.tags?.us || "");
      }
      if (healthRes.ok) {
        const h = (await healthRes.json()) as {
          total: number;
          withTag: number;
          withoutTag: number;
          brokenAsins: string[];
        };
        setHealth(h);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    const frame = requestAnimationFrame(() => {
      void loadAll();
    });
    return () => cancelAnimationFrame(frame);
  }, [loadAll]);

  async function handleEmergencyToggle() {
    const nextMode: AffiliateMode = mode === "active" ? "disabled" : "active";
    const requiredKeyword = nextMode === "disabled" ? "DISABLE" : "ENABLE";

    if (confirmText.trim().toUpperCase() !== requiredKeyword) {
      toast.error(`Please type ${requiredKeyword} to confirm.`);
      return;
    }

    setBusy(true);
    try {
      const res = await fetch("/api/admin/affiliate/toggle", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: nextMode, confirm: requiredKeyword }),
      });
      const data = (await res.json()) as { error?: { message?: string } };
      if (!res.ok) {
        toast.error(data.error?.message || "Toggle failed.");
      } else {
        setConfirmText("");
        toast.success(
          nextMode === "disabled"
            ? "Emergency Kill Switch activated. All Amazon tags stripped across site."
            : "Affiliate tags re-enabled across site."
        );
        await loadAll();
      }
    } finally {
      setBusy(false);
    }
  }

  async function handlePreviewReplace() {
    if (!oldTag.trim() || !newTag.trim()) {
      toast.error("Enter both Old Tag and New Tag.");
      return;
    }
    setBusy(true);
    try {
      const res = await fetch("/api/admin/affiliate/preview-replace", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ oldTag: oldTag.trim(), newTag: newTag.trim() }),
      });
      const data = (await res.json()) as {
        postsAffected: number;
        linksAffected: number;
        sample: string[];
        error?: { message?: string };
      };
      if (!res.ok) {
        toast.error(data.error?.message || "Preview failed.");
      } else {
        setPreviewInfo(data);
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleBulkApply() {
    setBusy(true);
    try {
      const res = await fetch("/api/admin/affiliate/bulk-replace", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          oldTag: oldTag.trim(),
          newTag: newTag.trim(),
          confirm: true,
        }),
      });
      const data = (await res.json()) as {
        affected?: number;
        error?: { message?: string };
      };
      if (!res.ok) {
        toast.error(data.error?.message || "Bulk replace failed.");
      } else {
        toast.success(`Replaced tag across ${data.affected ?? 0} posts.`);
        setPreviewInfo(null);
        await loadAll();
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleUndo(logId: number) {
    setBusy(true);
    try {
      const res = await fetch("/api/admin/affiliate/undo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ logId }),
      });
      if (res.ok) {
        toast.success("Change rolled back.");
        await loadAll();
      } else {
        toast.error("Failed to undo change.");
      }
    } finally {
      setBusy(false);
    }
  }

  const isActive = mode === "active";
  const requiredWord = isActive ? "DISABLE" : "ENABLE";

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-serif text-3xl font-bold text-foreground">
          Affiliate Safety Center (Kill Switch)
        </h1>
        <p className="text-sm text-muted-foreground">
          Instantly strip or restore Amazon tracking tags across every product card and inline
          article link without breaking outbound product URLs.
        </p>
      </div>

      {/* Status + Emergency Kill Switch */}
      <Card className={isActive ? "border-border" : "border-2 border-destructive"}>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              {isActive ? (
                <ShieldCheck className="h-6 w-6 text-green-600" />
              ) : (
                <ShieldAlert className="h-6 w-6 text-destructive" />
              )}
              <div>
                <CardTitle className="font-serif text-xl">
                  Current Mode: {isActive ? "ACTIVE (Monetized)" : "DISABLED (Tagless Safe Mode)"}
                </CardTitle>
                <CardDescription>
                  US: <span className="font-mono">{tags.us || "—"}</span> · UK:{" "}
                  <span className="font-mono">{tags.uk || "—"}</span> · CA:{" "}
                  <span className="font-mono">{tags.ca || "—"}</span>
                </CardDescription>
              </div>
            </div>
            <Badge variant={isActive ? "default" : "destructive"}>
              {mode.toUpperCase()}
            </Badge>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="rounded-lg border border-border bg-background p-4 text-xs leading-relaxed text-muted-foreground">
            <AlertTriangle className="mr-1.5 inline h-4 w-4 text-amber-500" />
            Disabling affiliate tags removes <code>?tag=...</code> from all structured product
            buttons and inline Amazon links immediately while keeping every product link working for
            visitors and Googlebot.
          </div>

          <div className="flex flex-wrap items-end gap-3">
            <div className="w-60 space-y-1.5">
              <Label>
                Type <span className="font-mono font-bold">{requiredWord}</span> to confirm
              </Label>
              <Input
                value={confirmText}
                onChange={(e) => setConfirmText(e.target.value)}
                placeholder={requiredWord}
                className="font-mono"
              />
            </div>

            <Button
              type="button"
              variant={isActive ? "destructive" : "default"}
              disabled={busy || loading || confirmText.trim().toUpperCase() !== requiredWord}
              onClick={handleEmergencyToggle}
            >
              {isActive ? "Emergency Disable All Affiliate Tags" : "Re-Enable Affiliate Tags"}
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Link Health & Bulk Tag Replace */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="font-serif text-xl">Bulk Tag Migration</CardTitle>
            <CardDescription>
              Migrate stored HTML & product JSON from an old tracking tag to a new tracking tag.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Old Tag</Label>
                <Input
                  value={oldTag}
                  onChange={(e) => setOldTag(e.target.value)}
                  placeholder="example-20"
                  className="font-mono text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label>New Tag</Label>
                <Input
                  value={newTag}
                  onChange={(e) => setNewTag(e.target.value)}
                  placeholder="example-new-20"
                  className="font-mono text-xs"
                />
              </div>
            </div>

            <div className="flex items-center gap-2">
              <Button type="button" variant="outline" disabled={busy} onClick={handlePreviewReplace}>
                Preview Impact
              </Button>
              {previewInfo && (
                <Button type="button" disabled={busy} onClick={handleBulkApply}>
                  Apply to {previewInfo.postsAffected} Posts ({previewInfo.linksAffected} links)
                </Button>
              )}
            </div>

            {previewInfo && (
              <p className="font-mono text-xs text-muted-foreground">
                Matched {previewInfo.linksAffected} links across {previewInfo.postsAffected} posts.
              </p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="font-serif text-xl">Inline Link Health</CardTitle>
            <CardDescription>Stored inline Amazon link audit across all posts</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="grid grid-cols-3 gap-3 text-center">
              <div className="rounded-lg border border-border bg-background p-3">
                <p className="font-mono text-2xl font-bold">{health.total}</p>
                <p className="text-xs text-muted-foreground">Total Links</p>
              </div>
              <div className="rounded-lg border border-border bg-background p-3">
                <p className="font-mono text-2xl font-bold text-green-600">{health.withTag}</p>
                <p className="text-xs text-muted-foreground">With Tag</p>
              </div>
              <div className="rounded-lg border border-border bg-background p-3">
                <p className="font-mono text-2xl font-bold text-destructive">
                  {health.brokenAsins.length}
                </p>
                <p className="text-xs text-muted-foreground">Malformed ASINs</p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {brokenLinks}

      {/* Audit History + Rollback */}
      <Card>
        <CardHeader>
          <CardTitle className="font-serif text-xl">Tag Change Audit Log</CardTitle>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="divide-y divide-border text-xs" aria-label="Loading tag change audit log">
              {[0, 1, 2].map((i) => (
                <div key={i} className="flex items-center justify-between py-3" aria-hidden="true">
                  <div className="flex items-center">
                    <Skeleton className="mr-2 h-[22px] w-24 rounded-md" />
                    <Skeleton className={`h-4 ${i % 2 ? "w-36" : "w-48"}`} />
                  </div>
                  <div className="flex items-center gap-3">
                    <Skeleton className="h-4 w-36" />
                    <Skeleton className="h-4 w-12" />
                  </div>
                </div>
              ))}
            </div>
          ) : history.length > 0 ? (
            <div className="divide-y divide-border text-xs">
              {history.map((item) => (
                <div key={item.id} className="flex items-center justify-between py-3">
                  <div>
                    <Badge variant="outline" className="mr-2">
                      {item.mode}
                    </Badge>
                    <span className="font-mono">
                      {item.oldTag || "—"} → {item.newTag || "—"}
                    </span>
                    {item.affected > 0 && (
                      <span className="ml-2 text-muted-foreground">
                        ({item.affected} posts)
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-muted-foreground">
                      {new Date(item.createdAt * 1000).toLocaleString()}
                    </span>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleUndo(item.id)}
                      className="inline-flex items-center gap-1 font-semibold text-primary hover:underline"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      <span>Undo</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">No tag changes logged yet.</p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
