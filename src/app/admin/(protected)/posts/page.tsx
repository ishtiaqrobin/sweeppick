"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Copy, ExternalLink, Plus, Search, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Pagination } from "@/components/ui/pagination";
import { Skeleton } from "@/components/ui/skeleton";
import { useConfirmDialog } from "@/components/admin/confirm-dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  POST_STATUSES,
  POST_TYPES,
  POST_TYPE_LABELS,
  type PostStatus,
  type PostType,
  type RoutePrefix,
} from "@/lib/constants";
import { buildPostPath } from "@/lib/routes";

interface PostRow {
  id: number;
  title: string;
  slug: string;
  postType: PostType;
  routePrefix: RoutePrefix;
  status: PostStatus;
  publishedAt: number | null;
  updatedAt: number;
  wordCount: number;
  sourceSoftware: string;
}

interface CategoryOption {
  id: number;
  name: string;
  postIds: number[];
}

const STATUS_TABS: { label: string; value: "" | PostStatus }[] = [
  { label: "All", value: "" },
  { label: "Published", value: "published" },
  { label: "Scheduled", value: "scheduled" },
  { label: "Drafts", value: "draft" },
  { label: "Archived", value: "archived" },
];

const STATUS_LABELS: Record<PostStatus, string> = {
  draft: "Draft",
  scheduled: "Scheduled",
  published: "Published",
  archived: "Archived",
};

async function readError(res: Response, fallback: string): Promise<string> {
  try {
    const data = (await res.json()) as { error?: { message?: string } };
    return data.error?.message || fallback;
  } catch {
    return fallback;
  }
}

/** Real table head — static, never skeletonized. */
function PostsTableHead({
  checked,
  onToggleAll,
  disabled = false,
}: {
  checked: boolean;
  onToggleAll?: (checked: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <thead className="border-b border-border bg-secondary/50 text-xs uppercase text-muted-foreground">
      <tr>
        <th className="w-10 px-4 py-3">
          <input
            type="checkbox"
            checked={checked}
            disabled={disabled}
            onChange={(e) => onToggleAll?.(e.target.checked)}
            aria-label="Select all filtered posts"
            className="h-4 w-4 accent-primary"
          />
        </th>
        <th className="px-4 py-3">Title & Route</th>
        <th className="px-4 py-3">Type</th>
        <th className="px-4 py-3">Status</th>
        <th className="px-4 py-3">Words</th>
        <th className="px-4 py-3">Source</th>
        <th className="px-4 py-3 text-right">Actions</th>
      </tr>
    </thead>
  );
}

/** Skeleton table-body rows mirroring the real cells (checkbox, title+route,
 * type, status badge, words, source, actions) at the real row padding. */
function PostsSkeletonRows() {
  return (
    <>
      {Array.from({ length: 6 }).map((_, i) => (
        <tr key={`skeleton-${i}`} aria-hidden="true">
          <td className="px-4 py-3">
            <Skeleton className="h-4 w-4 rounded-sm" />
          </td>
          <td className="px-4 py-3">
            <Skeleton className={`h-5 ${i % 2 ? "w-48" : "w-64"} max-w-full`} />
            <Skeleton className="h-4 w-36 max-w-full" />
          </td>
          <td className="px-4 py-3">
            <Skeleton className="h-4 w-16" />
          </td>
          <td className="px-4 py-3">
            <Skeleton className="h-[22px] w-[72px] rounded-md" />
          </td>
          <td className="px-4 py-3">
            <Skeleton className="h-4 w-10" />
          </td>
          <td className="px-4 py-3">
            <Skeleton className="h-4 w-14" />
          </td>
          <td className="px-4 py-3">
            <div className="flex items-center justify-end gap-3">
              <Skeleton className="h-4 w-8" />
              <Skeleton className="h-4 w-16" />
            </div>
          </td>
        </tr>
      ))}
    </>
  );
}

function AdminPostsList() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const statusParam = searchParams.get("status");
  const activeStatus: "" | PostStatus =
    statusParam && (POST_STATUSES as readonly string[]).includes(statusParam)
      ? (statusParam as PostStatus)
      : "";

  const [rows, setRows] = React.useState<PostRow[]>([]);
  const [categories, setCategories] = React.useState<CategoryOption[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [search, setSearch] = React.useState("");
  const [typeFilter, setTypeFilter] = React.useState<string>("all");
  const [categoryFilter, setCategoryFilter] = React.useState<string>("all");
  const [selected, setSelected] = React.useState<Set<number>>(new Set());
  const [bulkStatus, setBulkStatus] = React.useState<PostStatus>("draft");
  const [busy, setBusy] = React.useState(false);
  const [duplicatingId, setDuplicatingId] = React.useState<number | null>(null);
  const [page, setPage] = React.useState(1);
  const [confirm, confirmDialog] = useConfirmDialog();

  const load = React.useCallback(async () => {
    try {
      const [postsRes, categoriesRes] = await Promise.all([
        fetch("/api/admin/posts"),
        fetch("/api/admin/categories"),
      ]);
      if (postsRes.ok) {
        const data = (await postsRes.json()) as { posts?: PostRow[] };
        setRows(data.posts || []);
      } else {
        toast.error(await readError(postsRes, "Failed to load posts."));
      }
      if (categoriesRes.ok) {
        const data = (await categoriesRes.json()) as { categories?: CategoryOption[] };
        setCategories(data.categories || []);
      }
    } catch {
      toast.error("Failed to load posts.");
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    const frame = requestAnimationFrame(() => {
      void load();
    });
    return () => cancelAnimationFrame(frame);
  }, [load]);

  const categoryNamesByPost = React.useMemo(() => {
    const map = new Map<number, string[]>();
    for (const category of categories) {
      for (const postId of category.postIds || []) {
        const names = map.get(postId) ?? [];
        names.push(category.name);
        map.set(postId, names);
      }
    }
    return map;
  }, [categories]);

  const filtered = React.useMemo(() => {
    const term = search.trim().toLowerCase();
    const categoryPostIds =
      categoryFilter === "all"
        ? null
        : new Set(
            categories.find((c) => String(c.id) === categoryFilter)?.postIds || []
          );
    return rows.filter((post) => {
      if (activeStatus && post.status !== activeStatus) return false;
      if (typeFilter !== "all" && post.postType !== typeFilter) return false;
      if (categoryPostIds && !categoryPostIds.has(post.id)) return false;
      if (
        term &&
        !post.title.toLowerCase().includes(term) &&
        !post.slug.toLowerCase().includes(term)
      ) {
        return false;
      }
      return true;
    });
  }, [rows, activeStatus, typeFilter, categoryFilter, categories, search]);

  // Back to page 1 whenever the result set changes shape
  // (adjust-state-during-render pattern, no effect).
  const filterKey = `${search}|${typeFilter}|${categoryFilter}|${activeStatus}`;
  const [prevFilterKey, setPrevFilterKey] = React.useState(filterKey);
  if (filterKey !== prevFilterKey) {
    setPrevFilterKey(filterKey);
    setPage(1);
  }

  const PAGE_SIZE = 20;
  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount);
  const paged = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  const allFilteredSelected =
    filtered.length > 0 && filtered.every((post) => selected.has(post.id));

  function setStatusTab(value: "" | PostStatus) {
    setSelected(new Set());
    router.replace(value ? `/admin/posts?status=${value}` : "/admin/posts", {
      scroll: false,
    });
  }

  function toggleSelected(id: number, checked: boolean) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (checked) {
        next.add(id);
      } else {
        next.delete(id);
      }
      return next;
    });
  }

  function toggleSelectAll(checked: boolean) {
    setSelected((prev) => {
      const next = new Set(prev);
      for (const post of filtered) {
        if (checked) {
          next.add(post.id);
        } else {
          next.delete(post.id);
        }
      }
      return next;
    });
  }

  async function handleDuplicate(post: PostRow) {
    setDuplicatingId(post.id);
    try {
      const res = await fetch(`/api/admin/posts/${post.id}/duplicate`, {
        method: "POST",
      });
      if (!res.ok) {
        toast.error(await readError(res, "Failed to duplicate post."));
        return;
      }
      const data = (await res.json()) as { post?: { id: number; title: string } };
      const newId = data.post?.id;
      toast.success(`Duplicated as draft: ${data.post?.title || post.title}`, {
        ...(newId
          ? {
              action: {
                label: "Open draft",
                onClick: () => router.push(`/admin/posts/${newId}`),
              },
            }
          : {}),
      });
      await load();
    } catch {
      toast.error("Failed to duplicate post.");
    } finally {
      setDuplicatingId(null);
    }
  }

  async function handleBulk(action: "status" | "delete") {
    const ids = Array.from(selected);
    if (ids.length === 0) return;

    const confirmed = await confirm(
      action === "delete"
        ? {
            title: `Delete ${ids.length} post${ids.length === 1 ? "" : "s"}?`,
            description: `${ids.length} post${ids.length === 1 ? "" : "s"} will be deleted permanently. This cannot be undone.`,
            confirmLabel: "Delete",
          }
        : {
            title: `Set ${ids.length} post${ids.length === 1 ? "" : "s"} to "${STATUS_LABELS[bulkStatus]}"?`,
            description: `The status of ${ids.length} selected post${ids.length === 1 ? "" : "s"} will change to ${STATUS_LABELS[bulkStatus]}.`,
            confirmLabel: "Apply status",
            destructive: false,
          }
    );
    if (!confirmed) return;

    setBusy(true);
    try {
      const res = await fetch("/api/admin/posts/bulk", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ids,
          action,
          ...(action === "status" ? { status: bulkStatus } : {}),
        }),
      });
      if (!res.ok) {
        toast.error(await readError(res, "Bulk action failed."));
        return;
      }
      const data = (await res.json()) as { count?: number };
      const count = data.count ?? ids.length;
      toast.success(
        action === "delete"
          ? `Deleted ${count} post${count === 1 ? "" : "s"}.`
          : `Set ${count} post${count === 1 ? "" : "s"} to ${STATUS_LABELS[bulkStatus]}.`
      );
      setSelected(new Set());
      await load();
    } catch {
      toast.error("Bulk action failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-serif text-3xl font-bold text-foreground">Posts</h1>
          <p className="text-sm text-muted-foreground">
            Review drafts from sweeppick-writer, schedule publications, and manage live guides.
          </p>
        </div>

        <Link
          href="/admin/posts/new"
          className="inline-flex h-10 items-center gap-2 rounded-md bg-primary px-4 text-sm font-semibold text-primary-foreground hover:bg-primary-hover"
        >
          <Plus className="h-4 w-4" />
          <span>New Post</span>
        </Link>
      </div>

      {/* Status Filter Tabs */}
      <div className="flex flex-wrap gap-2">
        {STATUS_TABS.map((tab) => {
          const active = activeStatus === tab.value;
          return (
            <button
              key={tab.label}
              type="button"
              onClick={() => setStatusTab(tab.value)}
              className={`rounded-md border px-3.5 py-1.5 text-xs font-semibold ${
                active
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border bg-card text-muted-foreground hover:text-foreground"
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Search + type/category filters (client-side over the latest 200) */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative min-w-56 flex-1 sm:max-w-xs">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search title or slug…"
            className="pl-9"
            aria-label="Search posts by title or slug"
          />
        </div>
        <div className="w-48">
          <Select value={typeFilter} onValueChange={setTypeFilter}>
            <SelectTrigger aria-label="Filter by post type">
              <SelectValue placeholder="All types" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All types</SelectItem>
              {POST_TYPES.map((type) => (
                <SelectItem key={type} value={type}>
                  {POST_TYPE_LABELS[type]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="w-52">
          <Select value={categoryFilter} onValueChange={setCategoryFilter}>
            <SelectTrigger aria-label="Filter by category">
              <SelectValue placeholder="All categories" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All categories</SelectItem>
              {categories.map((category) => (
                <SelectItem key={category.id} value={String(category.id)}>
                  {category.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <p className="text-xs text-muted-foreground">
          Showing {filtered.length} of {rows.length}
          {rows.length >= 200 ? " (latest 200)" : ""}
        </p>
      </div>

      {/* Bulk action bar */}
      {selected.size > 0 && (
        <div className="flex flex-wrap items-center gap-3 rounded-md border border-border bg-card px-4 py-3">
          <p className="text-sm font-semibold">
            {selected.size} selected
          </p>
          <div className="w-40">
            <Select
              value={bulkStatus}
              onValueChange={(value) => setBulkStatus(value as PostStatus)}
            >
              <SelectTrigger aria-label="Bulk status">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {POST_STATUSES.map((status) => (
                  <SelectItem key={status} value={status}>
                    {STATUS_LABELS[status]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <Button
            type="button"
            size="sm"
            disabled={busy}
            onClick={() => void handleBulk("status")}
          >
            Apply status
          </Button>
          <Button
            type="button"
            size="sm"
            variant="destructive"
            disabled={busy}
            onClick={() => void handleBulk("delete")}
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span>Delete</span>
          </Button>
          <button
            type="button"
            onClick={() => setSelected(new Set())}
            className="text-xs font-semibold text-muted-foreground hover:text-foreground"
          >
            Clear selection
          </button>
        </div>
      )}

      <Card>
        <CardContent className="p-0">
          <div className="relative overflow-x-auto">
            <table className="w-full text-left text-sm">
              <PostsTableHead checked={allFilteredSelected} onToggleAll={toggleSelectAll} />
              <tbody className="divide-y divide-border">
                {paged.map((p) => {
                  const publicPath = buildPostPath({
                    routePrefix: p.routePrefix,
                    slug: p.slug,
                  });
                  const categoryNames = categoryNamesByPost.get(p.id) || [];
                  return (
                    <tr key={p.id} className="hover:bg-secondary/30">
                      <td className="px-4 py-3">
                        <input
                          type="checkbox"
                          checked={selected.has(p.id)}
                          onChange={(e) => toggleSelected(p.id, e.target.checked)}
                          aria-label={`Select ${p.title}`}
                          className="h-4 w-4 accent-primary"
                        />
                      </td>
                      <td className="px-4 py-3">
                        <Link
                          href={`/admin/posts/${p.id}`}
                          className="font-semibold text-foreground hover:text-primary"
                        >
                          {p.title}
                        </Link>
                        <p className="font-mono text-xs text-muted-foreground">{publicPath}</p>
                        {categoryNames.length > 0 && (
                          <p className="text-xs text-muted-foreground">
                            {categoryNames.join(", ")}
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs">{POST_TYPE_LABELS[p.postType] ?? p.postType}</td>
                      <td className="px-4 py-3">
                        <Badge
                          variant={
                            p.status === "published"
                              ? "default"
                              : p.status === "scheduled"
                                ? "secondary"
                                : "outline"
                          }
                        >
                          {p.status}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 font-mono text-xs tabular-nums">
                        {p.wordCount.toLocaleString()}
                      </td>
                      <td className="px-4 py-3 text-xs text-muted-foreground">
                        {p.sourceSoftware}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-3 text-xs font-semibold">
                          <Link
                            href={`/admin/posts/${p.id}`}
                            className="text-primary hover:underline"
                          >
                            Edit
                          </Link>
                          <button
                            type="button"
                            disabled={duplicatingId === p.id}
                            onClick={() => void handleDuplicate(p)}
                            className="inline-flex items-center gap-1 text-muted-foreground hover:text-foreground disabled:opacity-50"
                          >
                            <Copy className="h-3 w-3" />
                            <span>{duplicatingId === p.id ? "Copying…" : "Duplicate"}</span>
                          </button>
                          {p.status === "published" && (
                            <Link
                              href={publicPath}
                              target="_blank"
                              className="inline-flex items-center gap-1 text-muted-foreground hover:text-foreground"
                            >
                              <span>Live</span>
                              <ExternalLink className="h-3 w-3" />
                            </Link>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {!loading && filtered.length === 0 && (
                  <tr>
                    <td colSpan={7} className="px-4 py-8 text-center text-muted-foreground">
                      No posts found for this filter.
                    </td>
                  </tr>
                )}
                {loading && <PostsSkeletonRows />}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      <Pagination
        page={currentPage}
        pageSize={PAGE_SIZE}
        totalItems={filtered.length}
        onPageChange={setPage}
        itemLabel="posts"
      />
      {confirmDialog}
    </div>
  );
}

export default function AdminPostsListPage() {
  return (
    <React.Suspense
      fallback={
        <div className="space-y-6" aria-label="Loading posts">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h1 className="font-serif text-3xl font-bold text-foreground">Posts</h1>
              <p className="text-sm text-muted-foreground">
                Review drafts from sweeppick-writer, schedule publications, and manage live guides.
              </p>
            </div>
            <Link
              href="/admin/posts/new"
              className="inline-flex h-10 items-center gap-2 rounded-md bg-primary px-4 text-sm font-semibold text-primary-foreground hover:bg-primary-hover"
            >
              <Plus className="h-4 w-4" />
              <span>New Post</span>
            </Link>
          </div>

          <div className="flex flex-wrap gap-2">
            {STATUS_TABS.map((tab, i) => (
              <button
                key={tab.label}
                type="button"
                disabled
                className={`rounded-md border px-3.5 py-1.5 text-xs font-semibold ${
                  i === 0
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border bg-card text-muted-foreground"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="relative min-w-56 flex-1 sm:max-w-xs">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                disabled
                placeholder="Search title or slug…"
                className="pl-9"
                aria-label="Search posts by title or slug"
              />
            </div>
            <div className="w-48">
              <Select value="all" disabled>
                <SelectTrigger aria-label="Filter by post type">
                  <SelectValue placeholder="All types" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All types</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="w-52">
              <Select value="all" disabled>
                <SelectTrigger aria-label="Filter by category">
                  <SelectValue placeholder="All categories" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All categories</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <p className="text-xs text-muted-foreground">Showing 0 of 0</p>
          </div>

          <Card>
            <CardContent className="p-0">
              <div className="relative overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <PostsTableHead checked={false} disabled />
                  <tbody className="divide-y divide-border">
                    <PostsSkeletonRows />
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        </div>
      }
    >
      <AdminPostsList />
    </React.Suspense>
  );
}
