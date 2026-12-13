import Link from "next/link";
import { count, desc, eq, gte } from "drizzle-orm";
import { ArrowRight, Plus, ShieldAlert, ShieldCheck } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { getDb } from "@/db";
import { getOrCreateSiteSettings } from "@/db/queries/settings";
import { clickEvents, posts } from "@/db/schema";
import { getClickAnalytics, getDashboardHealth } from "@/lib/admin-insights";
import { buildPostPath } from "@/lib/routes";
import { currentUnixSeconds, unixSecondsDaysAgo } from "@/lib/utils";

// Dashboard reads live D1 counters and the current clock, so it must never be
// statically prerendered.
export const dynamic = "force-dynamic";

function formatDateTime(unixSeconds: number | null): string {
  if (!unixSeconds) return "—";
  return new Date(unixSeconds * 1000).toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default async function AdminDashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ range?: string }>;
}) {
  const { range } = await searchParams;
  const rangeDays = range === "30" ? 30 : 7;
  const db = await getDb();
  const nowSec = currentUnixSeconds();
  const sevenDaysAgo = unixSecondsDaysAgo(7);

  const [
    settings,
    publishedRow,
    scheduledRow,
    draftRow,
    clicks7dRow,
    recentPosts,
    recentClicks,
    health,
    analytics,
  ] = await Promise.all([
    getOrCreateSiteSettings(db),
    db.select({ c: count() }).from(posts).where(eq(posts.status, "published")).get(),
    db.select({ c: count() }).from(posts).where(eq(posts.status, "scheduled")).get(),
    db.select({ c: count() }).from(posts).where(eq(posts.status, "draft")).get(),
    db.select({ c: count() }).from(clickEvents).where(gte(clickEvents.clickedAt, sevenDaysAgo)).get(),
    db.select().from(posts).orderBy(desc(posts.updatedAt)).limit(6),
    db.select().from(clickEvents).orderBy(desc(clickEvents.clickedAt)).limit(8),
    getDashboardHealth(db, nowSec),
    getClickAnalytics(db, rangeDays, nowSec),
  ]);

  const missingItems: Array<{ label: string; value: number }> = [
    { label: "Missing SEO description", value: health.missing.missingSeoDescription },
    { label: "Missing featured image", value: health.missing.missingFeaturedImage },
    { label: "Featured image without alt text", value: health.missing.missingFeaturedAlt },
    { label: "Missing FAQ", value: health.missing.missingFaq },
    { label: "No internal links", value: health.missing.missingInternalLinks },
  ];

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

      {/* Content Health */}
      <div className="grid gap-6 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle className="font-serif text-xl">Next Scheduled</CardTitle>
          </CardHeader>
          <CardContent>
            {health.nextScheduled.length > 0 ? (
              <div className="divide-y divide-border">
                {health.nextScheduled.map((p) => (
                  <div key={p.id} className="py-3">
                    <Link
                      href={`/admin/posts/${p.id}`}
                      className="block truncate text-sm font-semibold text-foreground hover:text-primary"
                    >
                      {p.title}
                    </Link>
                    <p className="text-xs text-muted-foreground">
                      {formatDateTime(p.publishedAt)}
                    </p>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">Nothing scheduled ahead.</p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="font-serif text-xl">Stale (90+ days)</CardTitle>
          </CardHeader>
          <CardContent>
            {health.stale.length > 0 ? (
              <div className="divide-y divide-border">
                {health.stale.map((p) => (
                  <div key={p.id} className="py-3">
                    <Link
                      href={`/admin/posts/${p.id}`}
                      className="block truncate text-sm font-semibold text-foreground hover:text-primary"
                    >
                      {p.title}
                    </Link>
                    <p className="text-xs text-muted-foreground">
                      Updated {formatDateTime(p.updatedAt)}
                    </p>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">
                No published post is older than 90 days without an update.
              </p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="font-serif text-xl">Missing Items</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="divide-y divide-border text-sm">
              {missingItems.map((item) => (
                <Link
                  key={item.label}
                  href="/admin/posts"
                  className="flex items-center justify-between py-2.5 hover:text-primary"
                >
                  <span>{item.label}</span>
                  <span
                    className={`font-mono font-bold tabular-nums ${item.value > 0 ? "text-destructive" : "text-green-600"}`}
                  >
                    {item.value}
                  </span>
                </Link>
              ))}
            </div>
            <p className="pt-3 text-xs text-muted-foreground">
              Across {health.missing.scanned} published, scheduled and draft posts
              {health.missing.scanned >= 500 ? " (most recently updated 500)" : ""}.
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Click Analytics */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-serif text-xl font-bold">
            Click Analytics{" "}
            <span className="text-sm font-normal text-muted-foreground">
              ({analytics.totalClicks} clicks, last {rangeDays} days)
            </span>
          </h2>
          <div className="flex items-center gap-1 rounded-md border border-border p-1 text-xs font-semibold">
            {[7, 30].map((days) => (
              <Link
                key={days}
                href={`/admin?range=${days}`}
                className={`rounded px-2.5 py-1 ${rangeDays === days ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"}`}
              >
                {days}d
              </Link>
            ))}
          </div>
        </div>

        <div className="grid gap-6 lg:grid-cols-3">
          <Card>
            <CardHeader>
              <CardTitle className="font-serif text-lg">Top Posts</CardTitle>
            </CardHeader>
            <CardContent>
              {analytics.byPost.length > 0 ? (
                <div className="divide-y divide-border text-sm">
                  {analytics.byPost.map((row) => (
                    <div key={row.postId} className="flex items-center justify-between gap-3 py-2">
                      <Link
                        href={`/admin/posts/${row.postId}`}
                        className="min-w-0 truncate font-medium hover:text-primary"
                      >
                        {row.title ?? `Post #${row.postId} (deleted)`}
                      </Link>
                      <span className="font-mono font-bold tabular-nums">{row.clicks}</span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">No clicks in this range.</p>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="font-serif text-lg">Top ASINs</CardTitle>
            </CardHeader>
            <CardContent>
              {analytics.byAsin.length > 0 ? (
                <div className="divide-y divide-border text-sm">
                  {analytics.byAsin.map((row) => (
                    <div key={row.asin} className="flex items-center justify-between gap-3 py-2">
                      <span className="font-mono text-xs font-semibold">{row.asin}</span>
                      <span className="font-mono font-bold tabular-nums">{row.clicks}</span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">No clicks in this range.</p>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="font-serif text-lg">By Placement</CardTitle>
            </CardHeader>
            <CardContent>
              {analytics.byPlacement.length > 0 ? (
                <div className="divide-y divide-border text-sm">
                  {analytics.byPlacement.map((row) => (
                    <div key={row.placement} className="flex items-center justify-between gap-3 py-2">
                      <span className="min-w-0 truncate font-medium">{row.placement}</span>
                      <span className="font-mono font-bold tabular-nums">{row.clicks}</span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">No clicks in this range.</p>
              )}
            </CardContent>
          </Card>
        </div>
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

