"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Eye, History, RotateCcw, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useConfirmDialog } from "@/components/admin/confirm-dialog";

interface RevisionMeta {
  id: number;
  title: string;
  slug: string;
  excerpt: string | null;
  status: string;
  wordCount: number;
  createdAt: number;
}

function stripTags(html: string): string {
  return html
    .replace(/<\/(p|h2|h3|h4|li|blockquote)>/gi, "\n\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/**
 * Editor History panel: last 10 revision snapshots (taken automatically
 * before every save). View is read-only text; Restore asks for confirmation
 * and snapshots the current version first, so a restore can be undone.
 */
export function PostHistoryPanel({ postId }: { postId: number }) {
  const router = useRouter();
  const [revisions, setRevisions] = React.useState<RevisionMeta[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [migrationPending, setMigrationPending] = React.useState(false);
  const [viewing, setViewing] = React.useState<{
    meta: RevisionMeta;
    text: string;
  } | null>(null);
  const [confirm, confirmDialog] = useConfirmDialog();

  const load = React.useCallback(async () => {
    try {
      const res = await fetch(`/api/admin/posts/${postId}/revisions`);
      if (res.ok) {
        const data = (await res.json()) as {
          revisions?: RevisionMeta[];
          migrationPending?: boolean;
        };
        setRevisions(data.revisions ?? []);
        setMigrationPending(Boolean(data.migrationPending));
      }
    } finally {
      setLoading(false);
    }
  }, [postId]);

  React.useEffect(() => {
    const frame = requestAnimationFrame(() => {
      void load();
    });
    return () => cancelAnimationFrame(frame);
  }, [load]);

  async function handleView(meta: RevisionMeta) {
    const res = await fetch(`/api/admin/posts/${postId}/revisions`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ revisionId: meta.id, action: "view" }),
    });
    if (!res.ok) {
      toast.error("Could not load that revision.");
      return;
    }
    const data = (await res.json()) as {
      revision: RevisionMeta & { contentHtml: string };
    };
    setViewing({ meta, text: stripTags(data.revision.contentHtml) });
  }

  function handleRestore(meta: RevisionMeta) {
    const when = new Date(meta.createdAt * 1000).toLocaleString();
    void confirm({
      title: `Restore revision from ${when}?`,
      description: `Title, slug, excerpt, content and status revert to "${meta.title}" (${meta.wordCount} words, ${meta.status}). The current version is saved to History first, so this can be undone. SEO fields, products, FAQs and categories are not changed. Unsaved editor changes will be lost.`,
      confirmLabel: "Restore revision",
      destructive: false,
      onConfirm: async () => {
        const res = await fetch(`/api/admin/posts/${postId}/revisions`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ revisionId: meta.id, action: "restore" }),
        });
        if (!res.ok) {
          toast.error("Restore failed.");
          return;
        }
        toast.success("Revision restored. Reloading editor…");
        router.refresh();
      },
    });
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 font-serif text-lg">
          <History className="h-4 w-4" />
          History ({loading ? 0 : revisions.length})
        </CardTitle>
      </CardHeader>
      <CardContent>
        {loading ? (
          <div className="divide-y divide-border" aria-label="Loading revision history">
            {[0, 1].map((i) => (
              <div key={i} className="flex items-center justify-between gap-3 py-2.5">
                <div className="min-w-0 flex-1">
                  <Skeleton className={`h-5 ${i ? "w-3/5" : "w-4/5"}`} />
                  <Skeleton className="h-4 w-40 max-w-full" />
                </div>
                <Skeleton className="h-8 w-24 shrink-0 rounded-md" />
              </div>
            ))}
          </div>
        ) : migrationPending ? (
          <p className="text-sm text-muted-foreground">
            Revisions table not created yet — apply migration
            0002_post_revisions.sql to D1, then history will appear here.
          </p>
        ) : revisions.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            No revisions yet. A snapshot of the previous version is saved
            automatically on every update (last 10 kept).
          </p>
        ) : (
          <div className="divide-y divide-border">
            {revisions.map((rev) => (
              <div key={rev.id} className="flex items-center justify-between gap-3 py-2.5">
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold">{rev.title}</p>
                  <p className="text-xs text-muted-foreground">
                    {new Date(rev.createdAt * 1000).toLocaleString()} · {rev.status} ·{" "}
                    {rev.wordCount} words
                  </p>
                </div>
                <div className="flex shrink-0 gap-1.5">
                  <Button type="button" variant="outline" size="sm" onClick={() => void handleView(rev)}>
                    <Eye className="h-3.5 w-3.5" />
                    <span>View</span>
                  </Button>
                  <Button type="button" variant="outline" size="sm" onClick={() => handleRestore(rev)}>
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>Restore</span>
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </CardContent>

      {viewing && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Revision preview"
          onClick={() => setViewing(null)}
        >
          <div
            className="flex max-h-[85vh] w-full max-w-2xl flex-col rounded-xl border border-border bg-card shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 border-b border-border p-4">
              <div className="min-w-0">
                <p className="truncate font-serif text-lg font-bold">{viewing.meta.title}</p>
                <p className="text-xs text-muted-foreground">
                  {new Date(viewing.meta.createdAt * 1000).toLocaleString()} ·{" "}
                  {viewing.meta.status} · {viewing.meta.wordCount} words · read-only
                </p>
              </div>
              <button
                type="button"
                onClick={() => setViewing(null)}
                aria-label="Close revision preview"
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-secondary hover:text-foreground"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="overflow-y-auto p-4">
              <pre className="whitespace-pre-wrap font-sans text-sm leading-relaxed">
                {viewing.text || "(empty content)"}
              </pre>
            </div>
          </div>
        </div>
      )}
      {confirmDialog}
    </Card>
  );
}
