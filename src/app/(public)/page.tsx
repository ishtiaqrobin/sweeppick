import Link from "next/link";
import {
  ArrowRight,
  CheckCircle,
  PawPrint,
  Radar,
  RobotVacuum,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { AffiliateDisclosure } from "@/components/public/affiliate-disclosure";
import { PostCard } from "@/components/public/post-card";
import { Badge } from "@/components/ui/badge";
import { getDb, getCloudflareEnv, hasCloudflareDb } from "@/db";
import {
  listCategoriesWithPostCounts,
  listPopularPosts,
  listPublicPosts,
} from "@/db/queries/posts";
import { getSiteSettings } from "@/db/queries/settings";
import { DEFAULT_CATEGORIES, SITE_DEFAULTS } from "@/lib/constants";
import { buildOrganizationSchema, buildWebsiteSchema } from "@/lib/schema-jsonld";

// ISR: regenerated at runtime via the OpenNext memory queue (see
// open-next.config.ts — without a queue, revalidation messages are
// dropped and the build-time empty snapshot is served forever).
// The 60s window bounds staleness; revalidatePath("/") on publish is
// best-effort until a tag cache is configured.
export const revalidate = 60;

export default async function HomePage() {
  let siteName: string = SITE_DEFAULTS.siteName;
  let tagline: string = SITE_DEFAULTS.tagline;
  let siteUrl: string = SITE_DEFAULTS.defaultUrl;
  let disclosureText: string = SITE_DEFAULTS.defaultDisclosure;
  let categories: Awaited<ReturnType<typeof listCategoriesWithPostCounts>> = [];
  let featuredRoundups: Awaited<ReturnType<typeof listPublicPosts>> = [];
  let popularPosts: Awaited<ReturnType<typeof listPopularPosts>> = [];
  let latestPosts: Awaited<ReturnType<typeof listPublicPosts>> = [];

  // Build-time prerender has no D1 (stub binding); skip DB there and let
  // runtime ISR regeneration populate. Each query settles independently
  // so one failure cannot blank the whole homepage.
  if (await hasCloudflareDb()) {
    try {
      const env = await getCloudflareEnv();
      siteUrl = env.NEXT_PUBLIC_SITE_URL || SITE_DEFAULTS.defaultUrl;
      const db = await getDb();
      const [settingsR, catsR, roundupsR, popularR, recentR] =
        await Promise.allSettled([
          getSiteSettings(db),
          listCategoriesWithPostCounts(db),
          listPublicPosts(db, { routePrefix: "best", limit: 9 }),
          listPopularPosts(db, 18),
          listPublicPosts(db, { limit: 24 }),
        ]);
      if (settingsR.status === "fulfilled" && settingsR.value) {
        siteName = settingsR.value.siteName || SITE_DEFAULTS.siteName;
        tagline = settingsR.value.tagline || SITE_DEFAULTS.tagline;
        disclosureText =
          settingsR.value.disclosureText || SITE_DEFAULTS.defaultDisclosure;
      } else if (settingsR.status === "rejected") {
        console.error("[homepage] settings query failed:", settingsR.reason);
      }
      if (catsR.status === "fulfilled") categories = catsR.value;
      else console.error("[homepage] categories query failed:", catsR.reason);
      if (roundupsR.status === "fulfilled") featuredRoundups = roundupsR.value;
      else console.error("[homepage] roundups query failed:", roundupsR.reason);
      if (popularR.status === "fulfilled") popularPosts = popularR.value;
      else console.error("[homepage] popular query failed:", popularR.reason);
      if (recentR.status === "fulfilled") latestPosts = recentR.value;
      else console.error("[homepage] latest query failed:", recentR.reason);
    } catch (err) {
      console.error("[homepage] failed to load homepage data:", err);
    }
  }

  // A post appears in only one homepage section: Top Roundups first,
  // then Popular, then Latest.
  const seenPostIds = new Set<number>();
  const takeUnique = <T extends { id: number }>(posts: T[], limit: number): T[] => {
    const out: T[] = [];
    for (const post of posts) {
      if (seenPostIds.has(post.id)) continue;
      seenPostIds.add(post.id);
      out.push(post);
      if (out.length >= limit) break;
    }
    return out;
  };
  featuredRoundups = takeUnique(featuredRoundups, 3);
  popularPosts = takeUnique(popularPosts, 6);
  latestPosts = takeUnique(latestPosts, 9);

  // Only categories with published posts; empty ones are thin pages.
  const visibleCategories = categories
    .filter((c) => c.postCount > 0)
    .map((c) => c.category);
  const browseCategories =
    visibleCategories.length > 0
      ? visibleCategories
      : categories.length > 0
        ? []
        : DEFAULT_CATEGORIES.map((cat, idx) => ({
          id: -(idx + 1),
          name: cat.name,
          slug: cat.slug,
          description: cat.description,
          seoTitle: null,
          seoDescription: null,
          parentId: null,
          sortOrder: cat.sortOrder,
          createdAt: 0,
        }));

  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      buildOrganizationSchema({ siteName, siteUrl }),
      buildWebsiteSchema({ siteName, siteUrl }),
    ],
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />

      {/* Editorial Hero */}
      <section className="border-b border-border bg-card/70">
        <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6 lg:py-20">
          <div className="max-w-3xl">
            <Badge variant="secondary" className="mb-4">
              Robot-First Vacuum Research
            </Badge>
            <h1 className="font-serif text-4xl font-bold leading-tight tracking-tight text-foreground sm:text-5xl">
              Robot vacuum picks based on specs that actually matter.
            </h1>
            <p className="mt-4 text-lg leading-relaxed text-muted-foreground">
              {tagline}. We compare navigation, obstacle avoidance, suction, dock functions, and
              maintenance costs across robot vacuums, cordless sticks, and wet-dry cleaners — with
              honest trade-offs and no paid placements.
            </p>

            <div className="mt-7 flex flex-wrap items-center gap-3">
              <form action="/search" method="GET" className="flex w-full max-w-md items-center gap-2">
                <input
                  type="search"
                  name="q"
                  placeholder="Search robot vacuums, LiDAR, pet hair…"
                  className="h-11 flex-1 rounded-md border border-input bg-background px-3.5 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring"
                />
                <button
                  type="submit"
                  className="inline-flex h-11 items-center justify-center rounded-md bg-primary px-5 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary-hover"
                >
                  Search
                </button>
              </form>

              <Link
                href="/how-we-research"
                className="inline-flex h-11 items-center gap-1.5 rounded-md border border-border bg-background px-4 text-sm font-medium text-foreground hover:bg-secondary"
              >
                <span>How We Research</span>
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>

            <div className="mt-8">
              <AffiliateDisclosure text={disclosureText} />
            </div>
          </div>
        </div>
      </section>

      {/* Browse Categories */}
      {browseCategories.length > 0 && (
      <section className="mx-auto max-w-6xl px-4 pt-12 sm:px-6" aria-label="Browse categories">
        <div className="mb-6">
          <p className="text-xs font-bold uppercase tracking-wider text-primary">
            Browse Categories
          </p>
          <h2 className="mt-1 font-serif text-2xl font-bold text-foreground sm:text-3xl">
            Find the right vacuum for your home
          </h2>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {browseCategories.map((cat) => (
            <Link
              key={cat.slug}
              href={`/category/${cat.slug}`}
              className="group rounded-xl border border-border bg-card p-5 transition-shadow hover:shadow-md"
            >
              <h3 className="font-serif text-lg font-bold text-foreground group-hover:text-primary">
                {cat.name}
              </h3>
              {cat.description && (
                <p className="mt-1.5 line-clamp-3 text-sm leading-relaxed text-muted-foreground">
                  {cat.description}
                </p>
              )}
            </Link>
          ))}
        </div>
      </section>
      )}

      {/* Featured Top Picks / Roundups */}
      {featuredRoundups.length > 0 && (
        <section className="mx-auto max-w-6xl px-4 pt-12 sm:px-6">
          <div className="mb-6 flex items-end justify-between">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-primary">
                Pillar Buying Guides
              </p>
              <h2 className="mt-1 font-serif text-2xl font-bold text-foreground sm:text-3xl">
                Our Top Vacuum Roundups
              </h2>
            </div>
          </div>
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {featuredRoundups.map((post) => (
              <PostCard key={post.id} post={post} />
            ))}
          </div>
        </section>
      )}

      {/* Popular Posts */}
      {popularPosts.length > 0 && (
        <section className="mx-auto max-w-6xl px-4 pt-12 sm:px-6" aria-label="Popular posts">
          <div className="mb-6">
            <p className="text-xs font-bold uppercase tracking-wider text-primary">
              Popular Posts
            </p>
            <h2 className="mt-1 font-serif text-2xl font-bold text-foreground sm:text-3xl">
              Latest Vacuum Guides
            </h2>
          </div>
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {popularPosts.map((post) => (
              <PostCard key={post.id} post={post} />
            ))}
          </div>
        </section>
      )}

      {/* Latest Reviews, Comparisons & Guides */}
      <section className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
        <div className="mb-6">
          <p className="text-xs font-bold uppercase tracking-wider text-primary">
            Fresh Research
          </p>
          <h2 className="mt-1 font-serif text-2xl font-bold text-foreground sm:text-3xl">
            Latest Reviews &amp; Guides
          </h2>
        </div>

        {latestPosts.length > 0 ? (
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {latestPosts.map((post) => (
              <PostCard key={post.id} post={post} />
            ))}
          </div>
        ) : (
          <div className="rounded-xl border border-dashed border-border bg-card p-10 text-center">
            <RobotVacuum className="mx-auto h-10 w-10 text-primary" />
            <h3 className="mt-3 font-serif text-xl font-bold">First Vacuum Guides Coming Soon</h3>
            <p className="mt-1 text-sm text-muted-foreground">
              Publish your first draft from the Editorial Admin Panel to display it here.
            </p>
          </div>
        )}
      </section>

      {/* Trust & Research Methodology Banner */}
      <section className="mx-auto max-w-6xl px-4 pb-6 sm:px-6">
        <div className="rounded-2xl border border-border bg-card p-8 sm:p-10">
          <div className="max-w-2xl">
            <p className="text-xs font-bold uppercase tracking-wider text-primary">
              Editorial Independence
            </p>
            <h2 className="mt-1 font-serif text-2xl font-bold text-foreground sm:text-3xl">
              Why Readers Trust {siteName}
            </h2>
          </div>
          <div className="mt-6 grid gap-6 sm:grid-cols-3">
            <div className="space-y-2">
              <Radar className="h-5 w-5 text-primary" />
              <h3 className="font-serif text-lg font-bold">Spec-Verified Research</h3>
              <p className="text-sm leading-relaxed text-muted-foreground">
                Suction, navigation, dock functions, battery, and dimensions are checked against
                manufacturer manuals and listings — and we say plainly when a claim is
                manufacturer-stated rather than independently measured.
              </p>
            </div>
            <div className="space-y-2">
              <PawPrint className="h-5 w-5 text-primary" />
              <h3 className="font-serif text-lg font-bold">Real Homes, Honest Trade-Offs</h3>
              <p className="text-sm leading-relaxed text-muted-foreground">
                Pet hair, thresholds, dark floors, and low furniture break spec-sheet promises.
                Every pick lists clear deal-breakers for real homes.
              </p>
            </div>
            <div className="space-y-2">
              <ShieldCheck className="h-5 w-5 text-primary" />
              <h3 className="font-serif text-lg font-bold">Zero Paid Placements</h3>
              <p className="text-sm leading-relaxed text-muted-foreground">
                Brands cannot buy a spot in our guides. Reader purchases via affiliate links fund
                our independent research.{" "}
                <CheckCircle className="inline h-4 w-4 text-primary" />{" "}
                <Sparkles className="inline h-4 w-4 text-primary" />
              </p>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
