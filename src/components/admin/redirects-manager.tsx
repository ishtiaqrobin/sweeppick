"use client";

import * as React from "react";
import { Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label } from "@/components/ui/input";
import { Pagination } from "@/components/ui/pagination";
import { Skeleton } from "@/components/ui/skeleton";
import { useConfirmDialog } from "@/components/admin/confirm-dialog";

interface RedirectRow {
  id: number;
  fromPath: string;
  toPath: string;
  statusCode: number;
}

export function RedirectsManager() {
  const [rows, setRows] = React.useState<RedirectRow[]>([]);
  const [fromPath, setFromPath] = React.useState("");
  const [toPath, setToPath] = React.useState("");
  const [loading, setLoading] = React.useState(true);
  const [page, setPage] = React.useState(1);
  const [confirm, confirmDialog] = useConfirmDialog();

  const loadRedirects = React.useCallback(async () => {
    try {
      const res = await fetch("/api/admin/redirects");
      if (res.ok) {
        const data = (await res.json()) as { redirects?: RedirectRow[] };
        setRows(data.redirects || []);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    const frame = requestAnimationFrame(() => {
      void loadRedirects();
    });
    // The Recent 404s list below creates redirects too; refresh when it does.
    const onRedirectCreated = () => {
      void loadRedirects();
    };
    window.addEventListener("sweeppick:redirect-created", onRedirectCreated);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("sweeppick:redirect-created", onRedirectCreated);
    };
  }, [loadRedirects]);

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/admin/redirects", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ fromPath: fromPath.trim(), toPath: toPath.trim(), statusCode: 301 }),
    });
    const data = (await res.json()) as { error?: { message?: string } };
    if (res.ok) {
      toast.success("301 redirect saved.");
      setFromPath("");
      setToPath("");
      await loadRedirects();
    } else {
      toast.error(data.error?.message || "Invalid redirect.");
    }
  }

  function handleDelete(row: RedirectRow) {
    void confirm({
      title: "Delete this redirect?",
      description: `The ${row.statusCode} redirect ${row.fromPath} → ${row.toPath} will be removed. Visitors to the old path will get a 404.`,
      confirmLabel: "Delete redirect",
      onConfirm: async () => {
        const res = await fetch(`/api/admin/redirects?id=${row.id}`, { method: "DELETE" });
        if (!res.ok) {
          toast.error("Failed to delete redirect.");
          return;
        }
        toast.success("Redirect removed.");
        await loadRedirects();
      },
    });
  }

  const PAGE_SIZE = 20;
  const pageCount = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount);
  const paged = rows.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-serif text-3xl font-bold">301 Redirect Manager</h1>
        <p className="text-sm text-muted-foreground">
          Preserve SEO link equity when renaming slugs. Slug edits on published posts are added
          automatically.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="font-serif text-xl">Add 301 Redirect</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleAdd} className="grid gap-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
            <div className="space-y-1.5">
              <Label>From Path</Label>
              <Input
                required
                value={fromPath}
                onChange={(e) => setFromPath(e.target.value)}
                placeholder="/reviews/old-slug"
                className="font-mono text-xs"
              />
            </div>
            <div className="space-y-1.5">
              <Label>To Path</Label>
              <Input
                required
                value={toPath}
                onChange={(e) => setToPath(e.target.value)}
                placeholder="/reviews/new-slug"
                className="font-mono text-xs"
              />
            </div>
            <Button type="submit">
              <Plus className="h-4 w-4" />
              <span>Add Rule</span>
            </Button>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="font-serif text-xl">Active Redirects ({rows.length})</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="divide-y divide-border font-mono text-xs">
            {loading &&
              Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="flex items-center justify-between py-2.5" aria-hidden="true">
                  <Skeleton className={`h-4 ${i % 2 ? "w-2/5" : "w-1/2"}`} />
                  <Skeleton className="h-4 w-4 shrink-0" />
                </div>
              ))}
            {!loading && rows.length === 0 && (
              <p className="py-4 text-center font-sans text-sm text-muted-foreground">
                No redirects yet.
              </p>
            )}
            {paged.map((r) => (
              <div key={r.id} className="flex items-center justify-between py-2.5">
                <span>
                  {r.fromPath} → <strong className="text-primary">{r.toPath}</strong> ({r.statusCode})
                </span>
                <button
                  type="button"
                  onClick={() => handleDelete(r)}
                  aria-label={`Delete redirect ${r.fromPath}`}
                  className="text-muted-foreground hover:text-destructive"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
          <Pagination
            page={currentPage}
            pageSize={PAGE_SIZE}
            totalItems={rows.length}
            onPageChange={setPage}
            itemLabel="redirects"
            className="mt-4"
          />
        </CardContent>
      </Card>
      {confirmDialog}
    </div>
  );
}
