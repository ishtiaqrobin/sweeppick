"use client";

import * as React from "react";
import { ArrowRight, X } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Pagination } from "@/components/ui/pagination";
import { Skeleton } from "@/components/ui/skeleton";
import { useConfirmDialog } from "@/components/admin/confirm-dialog";
import type { NotFoundRow } from "@/lib/admin-insights";

function formatLastSeen(unixSeconds: number | null): string {
  if (!unixSeconds) return "—";
  return new Date(unixSeconds * 1000).toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

async function clearNotFoundEntry(path: string): Promise<boolean> {
  const res = await fetch("/api/admin/not-found", {
    method: "DELETE",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ path }),
  });
  return res.ok;
}

/**
 * Recent 404s from not_found_log (server-fetched by the redirects page).
 * Each row can become a 301 redirect (which also clears the log entry) or be
 * dismissed from the log.
 */
export function NotFoundList({
  initialRows,
  unavailable,
}: {
  initialRows: NotFoundRow[];
  unavailable: boolean;
}) {
  const [rows, setRows] = React.useState<NotFoundRow[]>(initialRows);
  const [targets, setTargets] = React.useState<Record<string, string>>({});
  const [busyPath, setBusyPath] = React.useState<string | null>(null);
  const [page, setPage] = React.useState(1);
  const [confirm, confirmDialog] = useConfirmDialog();

  async function handleCreateRedirect(row: NotFoundRow) {
    const toPath = (targets[row.path] ?? "").trim();
    if (!toPath.startsWith("/") || toPath.startsWith("//")) {
      toast.error("Target must be an internal path starting with /.");
      return;
    }
    setBusyPath(row.path);
    try {
      const res = await fetch("/api/admin/redirects", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fromPath: row.path, toPath, statusCode: 301 }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: { message?: string };
      };
      if (!res.ok) {
        toast.error(data.error?.message || "Could not create redirect for this path.");
        return;
      }
      await clearNotFoundEntry(row.path);
      setRows((prev) => prev.filter((r) => r.path !== row.path));
      window.dispatchEvent(new Event("sweeppick:redirect-created"));
      toast.success(`301 redirect saved: ${row.path} → ${toPath}`);
    } finally {
      setBusyPath(null);
    }
  }

  function handleDismiss(row: NotFoundRow) {
    void confirm({
      title: "Dismiss this 404 entry?",
      description: `${row.path} (${row.hitCount} ${row.hitCount === 1 ? "hit" : "hits"}) will be removed from the log without creating a redirect. It will reappear if requested again.`,
      confirmLabel: "Dismiss",
      onConfirm: async () => {
        setBusyPath(row.path);
        try {
          const ok = await clearNotFoundEntry(row.path);
          if (!ok) {
            toast.error("Could not dismiss this 404 entry.");
            return;
          }
          setRows((prev) => prev.filter((r) => r.path !== row.path));
          toast.success("404 entry dismissed.");
        } finally {
          setBusyPath(null);
        }
      },
    });
  }

  const PAGE_SIZE = 20;
  const pageCount = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount);
  const paged = rows.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  return (
    <Card>
      <CardHeader>
        <CardTitle className="font-serif text-xl">Recent 404s ({rows.length})</CardTitle>
        <CardDescription>
          Paths visitors or crawlers requested that returned 404, most-hit first. Turn one into a
          301 redirect or dismiss it.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {unavailable ? (
          <p className="text-sm text-muted-foreground">
            The 404 log table is not available yet — it appears here once the migration that adds{" "}
            <code className="font-mono text-xs">not_found_log</code> has run.
          </p>
        ) : rows.length === 0 ? (
          <p className="text-sm text-muted-foreground">No 404s recorded.</p>
        ) : (
          <div className="divide-y divide-border">
            {paged.map((row) => (
              <div
                key={row.path}
                className="grid items-center gap-3 py-3 sm:grid-cols-[minmax(0,1fr)_auto]"
              >
                <div className="min-w-0">
                  <p className="break-all font-mono text-xs font-semibold">{row.path}</p>
                  <p className="mt-1 flex items-center gap-2 text-xs text-muted-foreground">
                    <Badge variant={row.hitCount >= 10 ? "destructive" : "secondary"}>
                      {row.hitCount} {row.hitCount === 1 ? "hit" : "hits"}
                    </Badge>
                    <span>Last seen {formatLastSeen(row.lastSeen)}</span>
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Input
                    value={targets[row.path] ?? ""}
                    onChange={(e) =>
                      setTargets((prev) => ({ ...prev, [row.path]: e.target.value }))
                    }
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        void handleCreateRedirect(row);
                      }
                    }}
                    placeholder="/target-path"
                    aria-label={`Redirect target for ${row.path}`}
                    className="w-52 font-mono text-xs"
                  />
                  <Button
                    type="button"
                    size="sm"
                    disabled={busyPath === row.path}
                    onClick={() => handleCreateRedirect(row)}
                  >
                    <ArrowRight className="h-4 w-4" />
                    <span>Create redirect</span>
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    disabled={busyPath === row.path}
                    onClick={() => handleDismiss(row)}
                    aria-label={`Dismiss ${row.path}`}
                  >
                    <X className="h-4 w-4" />
                    <span>Dismiss</span>
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
        {!unavailable && (
          <Pagination
            page={currentPage}
            pageSize={PAGE_SIZE}
            totalItems={rows.length}
            onPageChange={setPage}
            itemLabel="404 entries"
            className="mt-4"
          />
        )}
      </CardContent>
      {confirmDialog}
    </Card>
  );
}

/**
 * Suspense fallback while the server reads the 404 log: real card shell,
 * title (count 0) and description; skeleton rows shaped like the real rows
 * (path + hit badge/meta left, target input + buttons right).
 */
export function NotFoundListFallback() {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="font-serif text-xl">Recent 404s (0)</CardTitle>
        <CardDescription>
          Paths visitors or crawlers requested that returned 404, most-hit first. Turn one into a
          301 redirect or dismiss it.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <div className="divide-y divide-border" aria-label="Loading recent 404s">
          {[0, 1, 2].map((i) => (
            <div
              key={i}
              className="grid items-center gap-3 py-3 sm:grid-cols-[minmax(0,1fr)_auto]"
              aria-hidden="true"
            >
              <div className="min-w-0">
                <Skeleton className={`h-4 ${i % 2 ? "w-44" : "w-60"} max-w-full`} />
                <div className="mt-1 flex items-center gap-2">
                  <Skeleton className="h-[22px] w-16 rounded-md" />
                  <Skeleton className="h-4 w-32" />
                </div>
              </div>
              <div className="flex items-center gap-2">
                <Skeleton className="h-10 w-52" />
                <Skeleton className="h-8 w-[132px]" />
                <Skeleton className="h-8 w-[92px]" />
              </div>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}
