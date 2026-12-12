import Link from "next/link";
import { count, desc, eq, gte } from "drizzle-orm";
import { ArrowRight, Plus, ShieldAlert, ShieldCheck } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { getDb } from "@/db";
import { getOrCreateSiteSettings } from "@/db/queries/settings";
import { clickEvents, posts } from "@/db/schema";
import { buildPostPath } from "@/lib/routes";
import { unixSecondsDaysAgo } from "@/lib/utils";

// Dashboard reads live D1 counters and the current clock, so it must never be
// statically prerendered.
export const dynamic = "force-dynamic";

export default async function AdminDashboardPage() {
  const db = await getDb();
  const sevenDaysAgo = unixSecondsDaysAgo(7);

  const [
    settings,
    publishedRow,
    scheduledRow,
    draftRow,
    clicks7dRow,
    recentPosts,
    recentClicks,
  ] = await Promise.all([
    getOrCreateSiteSettings(db),
    db.select({ c: count() }).from(posts).where(eq(posts.status, "published")).get(),
    db.select({ c: count() }).from(posts).where(eq(posts.status, "scheduled")).get(),
    db.select({ c: count() }).from(posts).where(eq(posts.status, "draft")).get(),
    db.select({ c: count() }).from(clickEvents).where(gte(clickEvents.clickedAt, sevenDaysAgo)).get(),
    db.select().from(posts).orderBy(desc(posts.updatedAt)).limit(6),
    db.select().from(clickEvents).orderBy(desc(clickEvents.clickedAt)).limit(8),
  ]);

  const affiliateActive = settings.affiliateMode === "active";

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-serif text-3xl font-bold text-foreground">Editorial Dashboard</h1>
          <p className="text-sm text-muted-foreground">
            Manage reviews, scheduled publications, R2 media, and Amazon affiliate safety.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <Link
            href="/admin/affiliate"
            className={`inline-flex h-10 items-center gap-2 rounded-md border px-3.5 text-xs font-semibold ${affiliateActive
                ? "border-green-600/30 bg-green-500/10 text-green-700 dark:text-green-400"
                : "border-destructive bg-destructive/15 text-destructive"
              }`}
          >
            {affiliateActive ? (
              <>
                <ShieldCheck className="h-4 w-4" />
                <span>Affiliate Tags: ACTIVE ({settings.amazonTagUs || "no tag"})</span>
              </>
            ) : (
              <>
                <ShieldAlert className="h-4 w-4" />
                <span>EMERGENCY MODE: TAGS DISABLED</span>
              </>
            )}
          </Link>

          <Link
            href="/admin/posts/new"
            className="inline-flex h-10 items-center gap-2 rounded-md bg-primary px-4 text-sm font-semibold text-primary-foreground hover:bg-primary-hover"
          >
            <Plus className="h-4 w-4" />
            <span>New Post</span>
          </Link>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Published Guides
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="font-mono text-3xl font-bold tabular-nums">{publishedRow?.c ?? 0}</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Scheduled Queue
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="font-mono text-3xl font-bold tabular-nums">{scheduledRow?.c ?? 0}</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Pending Drafts (Writer / Manual)
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="font-mono text-3xl font-bold tabular-nums">{draftRow?.c ?? 0}</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Amazon Clicks (Last 7d)
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="font-mono text-3xl font-bold text-primary tabular-nums">
              {clicks7dRow?.c ?? 0}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Recent Posts & Outbound Clicks */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="font-serif text-xl">Recent Articles</CardTitle>
            <Link
              href="/admin/posts"
              className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
            >
              <span>All Posts</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </CardHeader>
          <CardContent>
            {recentPosts.length > 0 ? (
              <div className="divide-y divide-border">
                {recentPosts.map((p) => (
                  <div key={p.id} className="flex items-center justify-between gap-3 py-3">
                    <div className="min-w-0">
                      <Link
                        href={`/admin/posts/${p.id}`}
                        className="block truncate text-sm font-semibold text-foreground hover:text-primary"
                      >
                        {p.title}
                      </Link>
                      <p className="font-mono text-xs text-muted-foreground">
                        {buildPostPath({ routePrefix: p.routePrefix, slug: p.slug })}
                      </p>
                    </div>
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
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">No posts yet.</p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="font-serif text-xl">Recent Outbound Amazon Clicks</CardTitle>
          </CardHeader>
          <CardContent>
            {recentClicks.length > 0 ? (
              <div className="divide-y divide-border text-xs">
                {recentClicks.map((clk) => (
                  <div key={clk.id} className="flex items-center justify-between py-2.5">
                    <div>
                      <span className="font-mono font-semibold text-foreground">
                        {clk.asin || "Amazon Link"}
                      </span>
                      <span className="ml-2 text-muted-foreground">({clk.placement})</span>
                    </div>
                    <div className="font-mono text-muted-foreground">
                      {(clk.country || "us").toUpperCase()} ·{" "}
                      {new Date(clk.clickedAt * 1000).toLocaleTimeString("en-US", {
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">
                Outbound Amazon button clicks will appear here in real time.
              </p>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

