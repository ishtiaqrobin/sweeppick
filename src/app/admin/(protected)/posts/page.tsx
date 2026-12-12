import Link from "next/link";
import { desc, eq } from "drizzle-orm";
import { ExternalLink, Plus } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { getDb } from "@/db";
import { posts } from "@/db/schema";
import type { PostStatus } from "@/lib/constants";
import { buildPostPath } from "@/lib/routes";

export default async function AdminPostsListPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>;
}) {
  const { status } = await searchParams;
  const db = await getDb();

  const validStatus =
    status && ["draft", "scheduled", "published", "archived"].includes(status)
      ? (status as PostStatus)
      : undefined;

  const rows = await db
    .select()
    .from(posts)
    .where(validStatus ? eq(posts.status, validStatus) : undefined)
    .orderBy(desc(posts.updatedAt), desc(posts.id))
    .limit(200);

  const tabs = [
    { label: "All", value: "" },
    { label: "Published", value: "published" },
    { label: "Scheduled", value: "scheduled" },
    { label: "Drafts", value: "draft" },
  ];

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
        {tabs.map((tab) => {
          const active = (validStatus || "") === tab.value;
          return (
            <Link
              key={tab.label}
              href={tab.value ? `/admin/posts?status=${tab.value}` : "/admin/posts"}
              className={`rounded-md border px-3.5 py-1.5 text-xs font-semibold ${
                active
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border bg-card text-muted-foreground hover:text-foreground"
              }`}
            >
              {tab.label}
            </Link>
          );
        })}
      </div>

      <Card>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border bg-secondary/50 text-xs uppercase text-muted-foreground">
                <tr>
                  <th className="px-4 py-3">Title & Route</th>
                  <th className="px-4 py-3">Type</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Words</th>
                  <th className="px-4 py-3">Source</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {rows.map((p) => {
                  const publicPath = buildPostPath({
                    routePrefix: p.routePrefix,
                    slug: p.slug,
                  });
                  return (
                    <tr key={p.id} className="hover:bg-secondary/30">
                      <td className="px-4 py-3">
                        <Link
                          href={`/admin/posts/${p.id}`}
                          className="font-semibold text-foreground hover:text-primary"
                        >
                          {p.title}
                        </Link>
                        <p className="font-mono text-xs text-muted-foreground">{publicPath}</p>
                      </td>
                      <td className="px-4 py-3 text-xs">{p.postType}</td>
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
                {rows.length === 0 && (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-muted-foreground">
                      No posts found for this filter.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

