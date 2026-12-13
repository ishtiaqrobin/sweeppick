import { Suspense, cache } from "react";
import Link from "next/link";
import { count, desc, eq, gte } from "drizzle-orm";
import { ArrowRight, Plus, ShieldAlert, ShieldCheck } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { getCloudflareEnv, getDb } from "@/db";
import { getOrCreateSiteSettings } from "@/db/queries/settings";
import { clickEvents, posts } from "@/db/schema";
import { getClickAnalytics, getDashboardHealth } from "@/lib/admin-insights";
import { getGoogleStats, GOOGLE_SETUP_STEPS, type GoogleStats } from "@/lib/google-stats";
import { buildPostPath } from "@/lib/routes";
import { currentUnixSeconds, unixSecondsDaysAgo } from "@/lib/utils";

// Dashboard reads live D1 counters and the current clock, so it must never be
// statically prerendered. The static shell (headings, card titles, labels,
// buttons) renders immediately; each dynamic region streams in behind its own
// Suspense boundary. While a region loads, numbers show 0 and list areas show
// skeleton rows shaped like the real rows — never a full-page skeleton.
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

// Shared by the three health cards / three analytics cards so splitting them
// into separate Suspense regions does not repeat the underlying queries.
const loadHealth = cache(async () => {
  const db = await getDb();
  return getDashboardHealth(db, currentUnixSeconds());
});

const loadAnalytics = cache(async (rangeDays: number) => {
  const db = await getDb();
  return getClickAnalytics(db, rangeDays, currentUnixSeconds());
});

const MISSING_ITEM_LABELS = [
  "Missing SEO description",
  "Missing featured image",
  "Featured image without alt text",
  "Missing FAQ",
  "No internal links",
] as const;

async function AffiliateBadge() {
  const db = await getDb();
  const settings = await getOrCreateSiteSettings(db);
  const affiliateActive = settings.affiliateMode === "active";

  return (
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
  );
}

function KpiCard({ label, value, primary }: { label: string; value: number; primary?: boolean }) {
  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          {label}
        </CardTitle>
      </CardHeader>
      <CardContent>
        <p className={`font-mono text-3xl font-bold tabular-nums${primary ? " text-primary" : ""}`}>
          {value}
        </p>
      </CardContent>
    </Card>
  );
}

const KPI_LABELS = [
  "Published Guides",
  "Scheduled Queue",
  "Pending Drafts (Writer / Manual)",
  "Amazon Clicks (Last 7d)",
] as const;

function KpiCardsFallback() {
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4" aria-label="Loading dashboard counters">
      {KPI_LABELS.map((label, i) => (
        <KpiCard key={label} label={label} value={0} primary={i === 3} />
      ))}
    </div>
  );
}

async function KpiCards() {
  const db = await getDb();
  const sevenDaysAgo = unixSecondsDaysAgo(7);
  const [publishedRow, scheduledRow, draftRow, clicks7dRow] = await Promise.all([
    db.select({ c: count() }).from(posts).where(eq(posts.status, "published")).get(),
    db.select({ c: count() }).from(posts).where(eq(posts.status, "scheduled")).get(),
    db.select({ c: count() }).from(posts).where(eq(posts.status, "draft")).get(),
    db.select({ c: count() }).from(clickEvents).where(gte(clickEvents.clickedAt, sevenDaysAgo)).get(),
  ]);
  const values = [publishedRow?.c ?? 0, scheduledRow?.c ?? 0, draftRow?.c ?? 0, clicks7dRow?.c ?? 0];

  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {KPI_LABELS.map((label, i) => (
        <KpiCard key={label} label={label} value={values[i]} primary={i === 3} />
      ))}
    </div>
  );
}

/** Skeleton rows mirroring the health-card row: title line + meta line, py-3. */
function HealthListSkeleton({ label }: { label: string }) {
  return (
    <div className="divide-y divide-border" aria-label={label}>
      {[0, 1, 2].map((i) => (
        <div key={i} className="py-3">
          <Skeleton className={`h-5 ${i === 1 ? "w-3/5" : "w-4/5"}`} />
          <Skeleton className="h-4 w-32" />
        </div>
      ))}
    </div>
  );
}

async function NextScheduledCard() {
  const health = await loadHealth();
  return (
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
  );
}

function NextScheduledFallback() {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="font-serif text-xl">Next Scheduled</CardTitle>
      </CardHeader>
      <CardContent>
        <HealthListSkeleton label="Loading next scheduled posts" />
      </CardContent>
    </Card>
  );
}

async function StaleCard() {
  const health = await loadHealth();
  return (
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
  );
}

function StaleFallback() {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="font-serif text-xl">Stale (90+ days)</CardTitle>
      </CardHeader>
      <CardContent>
        <HealthListSkeleton label="Loading stale posts" />
      </CardContent>
    </Card>
  );
}

function MissingItemsCard({
  values,
  scanned,
}: {
  values: number[];
  scanned: number;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="font-serif text-xl">Missing Items</CardTitle>
      </CardHeader>
      <CardContent>
        <div className="divide-y divide-border text-sm">
          {MISSING_ITEM_LABELS.map((label, i) => (
            <Link
              key={label}
              href="/admin/posts"
              className="flex items-center justify-between py-2.5 hover:text-primary"
            >
              <span>{label}</span>
              <span
                className={`font-mono font-bold tabular-nums ${values[i] > 0 ? "text-destructive" : "text-green-600"}`}
              >
                {values[i]}
              </span>
            </Link>
          ))}
        </div>
        <p className="pt-3 text-xs text-muted-foreground">
          Across {scanned} published, scheduled and draft posts
          {scanned >= 500 ? " (most recently updated 500)" : ""}.
        </p>
      </CardContent>
    </Card>
  );
}

async function MissingItems() {
  const health = await loadHealth();
  return (
    <MissingItemsCard
      values={[
        health.missing.missingSeoDescription,
        health.missing.missingFeaturedImage,
        health.missing.missingFeaturedAlt,
        health.missing.missingFaq,
        health.missing.missingInternalLinks,
      ]}
      scanned={health.missing.scanned}
    />
  );
}

/** Skeleton rows mirroring an analytics row: label left, count right, py-2. */
function AnalyticsListSkeleton({ label, mono = false }: { label: string; mono?: boolean }) {
  return (
    <div className="divide-y divide-border text-sm" aria-label={label}>
      {[0, 1, 2, 3].map((i) => (
        <div key={i} className="flex items-center justify-between gap-3 py-2">
          <Skeleton className={`${mono ? "h-4 w-24" : `h-5 ${i % 2 ? "w-1/2" : "w-2/3"}`}`} />
          <span className="font-mono font-bold tabular-nums">0</span>
        </div>
      ))}
    </div>
  );
}

function AnalyticsCard({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="font-serif text-lg">{title}</CardTitle>
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  );
}

async function TopPostsCard({ rangeDays }: { rangeDays: number }) {
  const analytics = await loadAnalytics(rangeDays);
  return (
    <AnalyticsCard title="Top Posts">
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
    </AnalyticsCard>
  );
}

async function TopAsinsCard({ rangeDays }: { rangeDays: number }) {
  const analytics = await loadAnalytics(rangeDays);
  return (
    <AnalyticsCard title="Top ASINs">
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
    </AnalyticsCard>
  );
}

async function ByPlacementCard({ rangeDays }: { rangeDays: number }) {
  const analytics = await loadAnalytics(rangeDays);
  return (
    <AnalyticsCard title="By Placement">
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
    </AnalyticsCard>
  );
}

async function ClickAnalyticsHeading({ rangeDays }: { rangeDays: number }) {
  const analytics = await loadAnalytics(rangeDays);
  return (
    <h2 className="font-serif text-xl font-bold">
      Click Analytics{" "}
      <span className="text-sm font-normal text-muted-foreground">
        ({analytics.totalClicks} clicks, last {rangeDays} days)
      </span>
    </h2>
  );
}

function RecentArticlesShell({ children }: { children: React.ReactNode }) {
  return (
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
      <CardContent>{children}</CardContent>
    </Card>
  );
}

async function RecentArticles() {
  const db = await getDb();
  const recentPosts = await db.select().from(posts).orderBy(desc(posts.updatedAt)).limit(6);
  return (
    <RecentArticlesShell>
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
    </RecentArticlesShell>
  );
}

function RecentArticlesFallback() {
  return (
    <RecentArticlesShell>
      <div className="divide-y divide-border" aria-label="Loading recent articles">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="flex items-center justify-between gap-3 py-3">
            <div className="min-w-0 flex-1">
              <Skeleton className={`h-5 ${i % 2 ? "w-3/5" : "w-4/5"}`} />
              <Skeleton className="h-4 w-40 max-w-full" />
            </div>
            <Skeleton className="h-[22px] w-[72px] shrink-0 rounded-md" />
          </div>
        ))}
      </div>
    </RecentArticlesShell>
  );
}

function RecentClicksShell({ children }: { children: React.ReactNode }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="font-serif text-xl">Recent Outbound Amazon Clicks</CardTitle>
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  );
}

async function RecentClicks() {
  const db = await getDb();
  const recentClicks = await db
    .select()
    .from(clickEvents)
    .orderBy(desc(clickEvents.clickedAt))
    .limit(8);
  return (
    <RecentClicksShell>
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
    </RecentClicksShell>
  );
}

function RecentClicksFallback() {
  return (
    <RecentClicksShell>
      <div className="divide-y divide-border text-xs" aria-label="Loading recent clicks">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="flex items-center justify-between py-2.5">
            <Skeleton className={`h-4 ${i % 2 ? "w-36" : "w-48"}`} />
            <Skeleton className="h-4 w-20" />
          </div>
        ))}
      </div>
    </RecentClicksShell>
  );
}

function GoogleStatCard({
  title,
  stats,
  children,
}: {
  title: string;
  stats: Array<{ label: string; value: string }>;
  children: React.ReactNode;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="font-serif text-lg">{title}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid grid-cols-3 gap-3">
          {stats.map((s) => (
            <div key={s.label}>
              <p className="font-mono text-2xl font-bold tabular-nums">{s.value}</p>
              <p className="text-xs text-muted-foreground">{s.label}</p>
            </div>
          ))}
        </div>
        {children}
      </CardContent>
    </Card>
  );
}

function GoogleStatsShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="space-y-4">
      <h2 className="font-serif text-xl font-bold">
        Google Analytics & Search Console{" "}
        <span className="text-sm font-normal text-muted-foreground">(last 28 days)</span>
      </h2>
      {children}
    </div>
  );
}

function GoogleStatsFallback() {
  return (
    <GoogleStatsShell>
      <div className="grid gap-6 lg:grid-cols-2">
        <GoogleStatCard
          title="GA4 Traffic"
          stats={[
            { label: "Sessions", value: "0" },
            { label: "Users", value: "0" },
            { label: "Pageviews", value: "0" },
          ]}
        >
          <AnalyticsListSkeleton label="Loading top pages" />
        </GoogleStatCard>
        <GoogleStatCard
          title="Search Console"
          stats={[
            { label: "Clicks", value: "0" },
            { label: "Impressions", value: "0" },
            { label: "Avg. position", value: "0" },
          ]}
        >
          <AnalyticsListSkeleton label="Loading top queries" />
        </GoogleStatCard>
      </div>
    </GoogleStatsShell>
  );
}

async function GoogleStatsSection() {
  let stats: GoogleStats;
  try {
    const [db, env] = await Promise.all([getDb(), getCloudflareEnv()]);
    stats = await getGoogleStats(db, env);
  } catch (error) {
    stats = {
      connected: false,
      error: error instanceof Error ? error.message : "Google stats request failed.",
      fetchedAt: null,
      ga: null,
      gsc: null,
    };
  }

  if (!stats.connected) {
    return (
      <GoogleStatsShell>
        <Card>
          <CardHeader>
            <CardTitle className="font-serif text-lg">Not connected</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            {stats.error && <p className="text-muted-foreground">{stats.error}</p>}
            <ol className="list-decimal space-y-1.5 pl-5 text-muted-foreground">
              {GOOGLE_SETUP_STEPS.map((step) => (
                <li key={step}>{step}</li>
              ))}
            </ol>
          </CardContent>
        </Card>
      </GoogleStatsShell>
    );
  }

  return (
    <GoogleStatsShell>
      {stats.error && <p className="text-sm text-amber-600 dark:text-amber-400">{stats.error}</p>}
      <div className="grid gap-6 lg:grid-cols-2">
        <GoogleStatCard
          title="GA4 Traffic"
          stats={[
            { label: "Sessions", value: String(stats.ga?.sessions ?? 0) },
            { label: "Users", value: String(stats.ga?.users ?? 0) },
            { label: "Pageviews", value: String(stats.ga?.pageviews ?? 0) },
          ]}
        >
          {stats.ga && stats.ga.topPages.length > 0 ? (
            <div className="divide-y divide-border text-sm">
              {stats.ga.topPages.map((row) => (
                <div key={row.path} className="flex items-center justify-between gap-3 py-2">
                  <span className="min-w-0 truncate font-mono text-xs">{row.path}</span>
                  <span className="font-mono font-bold tabular-nums">{row.pageviews}</span>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">No pageviews in this range.</p>
          )}
        </GoogleStatCard>
        <GoogleStatCard
          title="Search Console"
          stats={[
            { label: "Clicks", value: String(stats.gsc?.clicks ?? 0) },
            { label: "Impressions", value: String(stats.gsc?.impressions ?? 0) },
            {
              label: "Avg. position",
              value: stats.gsc ? stats.gsc.position.toFixed(1) : "0",
            },
          ]}
        >
          {stats.gsc && stats.gsc.topQueries.length > 0 ? (
            <div className="divide-y divide-border text-sm">
              {stats.gsc.topQueries.map((row) => (
                <div key={row.query} className="flex items-center justify-between gap-3 py-2">
                  <span className="min-w-0 truncate font-medium">{row.query}</span>
                  <span className="font-mono text-xs tabular-nums text-muted-foreground">
                    {row.clicks} clicks · {row.impressions} imp.
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">No search queries in this range.</p>
          )}
          {stats.gsc && (
            <p className="text-xs text-muted-foreground">
              CTR {(stats.gsc.ctr * 100).toFixed(1)}%
              {stats.fetchedAt
                ? ` · updated ${new Date(stats.fetchedAt * 1000).toLocaleString("en-US", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })} (cached ~6h)`
                : ""}
            </p>
          )}
        </GoogleStatCard>
      </div>
    </GoogleStatsShell>
  );
}

export default async function AdminDashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ range?: string }>;
}) {
  const { range } = await searchParams;
  const rangeDays = range === "30" ? 30 : 7;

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
          <Suspense fallback={<Skeleton className="h-10 w-64 rounded-md" />}>
            <AffiliateBadge />
          </Suspense>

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
      <Suspense fallback={<KpiCardsFallback />}>
        <KpiCards />
      </Suspense>

      {/* Content Health */}
      <div className="grid gap-6 lg:grid-cols-3">
        <Suspense fallback={<NextScheduledFallback />}>
          <NextScheduledCard />
        </Suspense>
        <Suspense fallback={<StaleFallback />}>
          <StaleCard />
        </Suspense>
        <Suspense
          fallback={<MissingItemsCard values={[0, 0, 0, 0, 0]} scanned={0} />}
        >
          <MissingItems />
        </Suspense>
      </div>

      {/* Click Analytics */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Suspense
            fallback={
              <h2 className="font-serif text-xl font-bold">
                Click Analytics{" "}
                <span className="text-sm font-normal text-muted-foreground">
                  (0 clicks, last {rangeDays} days)
                </span>
              </h2>
            }
          >
            <ClickAnalyticsHeading rangeDays={rangeDays} />
          </Suspense>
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
          <Suspense
            fallback={
              <AnalyticsCard title="Top Posts">
                <AnalyticsListSkeleton label="Loading top posts" />
              </AnalyticsCard>
            }
          >
            <TopPostsCard rangeDays={rangeDays} />
          </Suspense>
          <Suspense
            fallback={
              <AnalyticsCard title="Top ASINs">
                <AnalyticsListSkeleton label="Loading top ASINs" mono />
              </AnalyticsCard>
            }
          >
            <TopAsinsCard rangeDays={rangeDays} />
          </Suspense>
          <Suspense
            fallback={
              <AnalyticsCard title="By Placement">
                <AnalyticsListSkeleton label="Loading clicks by placement" />
              </AnalyticsCard>
            }
          >
            <ByPlacementCard rangeDays={rangeDays} />
          </Suspense>
        </div>
      </div>

      {/* GA4 + Search Console (service account; setup card until connected) */}
      <Suspense fallback={<GoogleStatsFallback />}>
        <GoogleStatsSection />
      </Suspense>

      {/* Recent Posts & Outbound Clicks */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Suspense fallback={<RecentArticlesFallback />}>
          <RecentArticles />
        </Suspense>
        <Suspense fallback={<RecentClicksFallback />}>
          <RecentClicks />
        </Suspense>
      </div>
    </div>
  );
}
