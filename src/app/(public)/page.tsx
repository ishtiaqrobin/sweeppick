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
import { PostCard, formatShortDate } from "@/components/public/post-card";
import { buildPostPath } from "@/lib/routes";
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
  const featuredPost = featuredRoundups[0] ?? latestPosts[0] ?? null;
  if (featuredPost) seenPostIds.add(featuredPost.id);
  const justPublished = takeUnique(latestPosts, 3);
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
              Independent guides & reviews
            </Badge>
            <h1 className="font-serif text-4xl font-bold leading-tight tracking-tight text-foreground sm:text-5xl">
              Robot vacuum picks you can <em className="text-primary">actually</em> trust.
            </h1>
            <p className="mt-4 text-lg leading-relaxed text-muted-foreground">
              {tagline}. Spec-verified roundups, reviews and guides — manufacturer data and
              owner-review patterns, no fake hands-on testing, no prices we can&apos;t verify.
            </p>

            <div className="mt-7 flex flex-wrap items-center gap-3">
              <form action="/search" method="GET" className="flex w-full max-w-xl items-center gap-1 rounded-full border border-input bg-background p-1.5 shadow-sm">
                <input
                  type="search"
                  name="q"
                  placeholder="Search robot vacuums, LiDAR, pet hair…"
                  className="h-11 min-w-0 flex-1 rounded-full bg-transparent px-4 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none"
                />
                <button
                  type="submit"
                  className="inline-flex h-11 shrink-0 items-center justify-center rounded-full bg-primary px-6 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary-hover"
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

            <div className="mt-4 flex flex-wrap gap-2">
              {[
                ["Best Budget", "/category/budget"],
                ["Pet Hair", "/category/pet-hair"],
                ["Hardwood Floors", "/search?q=hardwood"],
                ["LiDAR Navigation", "/category/lidar-navigation"],
                ["Comparisons", "/search?q=vs"],
                ["How-To", "/search?q=how+to"],
              ].map(([label, href]) => (
                <Link key={label} href={href} className="rounded-full border border-border bg-background px-3.5 py-1.5 text-[13px] font-medium text-muted-foreground transition-colors hover:border-primary hover:text-primary">
                  {label}
                </Link>
              ))}
            </div>

            <div className="mt-8">
              <AffiliateDisclosure text={disclosureText} />
            </div>
          </div>
        </div>
      </section>


      {/* Featured + Just Published */}
      {featuredPost && (
        <section className="mx-auto max-w-6xl px-4 pt-12 sm:px-6" aria-label="Featured">
          <div className="mb-6 flex items-end justify-between border-b-2 border-foreground pb-3">
            <h2 className="font-serif text-2xl font-bold text-foreground sm:text-3xl">Featured</h2>
            <Link href="/search" className="text-sm font-semibold text-primary">All articles →</Link>
          </div>
          <div className="grid gap-8 lg:grid-cols-[1.6fr_1fr]">
            <article className="min-w-0">
              <Link href={buildPostPath({ routePrefix: featuredPost.routePrefix, slug: featuredPost.slug })} className="block overflow-hidden rounded-2xl bg-secondary">
                {featuredPost.featuredImageUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={featuredPost.featuredImageUrl} alt={featuredPost.featuredImageAlt || featuredPost.title} className="aspect-[16/9] w-full object-cover" />
                ) : (
                  <span className="flex aspect-[16/9] items-center justify-center font-serif text-xl text-muted-foreground">{featuredPost.title}</span>
                )}
              </Link>
              <Badge className="mt-4">Featured</Badge>
              <h3 className="mt-2 font-serif text-3xl font-bold leading-tight text-foreground">
                <Link href={buildPostPath({ routePrefix: featuredPost.routePrefix, slug: featuredPost.slug })}>{featuredPost.title}</Link>
              </h3>
              {featuredPost.excerpt && <p className="mt-2 leading-relaxed text-muted-foreground">{featuredPost.excerpt}</p>}
              <p className="mt-2 text-[13px] text-muted-foreground">{formatShortDate(featuredPost.publishedAt ?? featuredPost.updatedAt)} · {featuredPost.readingTimeMin} min read</p>
            </article>
            <div className="min-w-0">
              <h3 className="mb-2 text-xs font-bold uppercase tracking-widest text-muted-foreground">Just published</h3>
              {justPublished.map((post) => (
                <article key={post.id} className="grid grid-cols-[96px_1fr] gap-3.5 border-b border-border py-3.5">
                  <Link href={buildPostPath({ routePrefix: post.routePrefix, slug: post.slug })} className="overflow-hidden rounded-[10px] bg-secondary">
                    {post.featuredImageUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={post.featuredImageUrl} alt={post.featuredImageAlt || post.title} loading="lazy" className="aspect-[4/3] h-full w-full object-cover" />
                    ) : <span className="block aspect-[4/3]" />}
                  </Link>
                  <div className="min-w-0">
                    <h4 className="font-serif text-[17px] font-semibold leading-snug text-foreground">
                      <Link href={buildPostPath({ routePrefix: post.routePrefix, slug: post.slug })}>{post.title}</Link>
                    </h4>
                    <p className="mt-1 text-xs text-muted-foreground">{formatShortDate(post.publishedAt ?? post.updatedAt)} · {post.readingTimeMin} min read</p>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Start Here */}
      <section className="mx-auto max-w-6xl px-4 pt-12 sm:px-6" aria-label="Start here">
        <div className="mb-6 border-b-2 border-foreground pb-3">
          <h2 className="font-serif text-2xl font-bold text-foreground sm:text-3xl">New here? Start here</h2>
        </div>
        <div className="grid gap-5 md:grid-cols-3">
          {[
            ["1", "Pick your budget winner", "Start with the pillar: seven verified budget picks, ranked with clear best-for labels.", "Best Budget Robot Vacuums", "/best/budget-robot-vacuums"],
            ["2", "Understand navigation", "LiDAR vs camera explained in plain language — the one spec that changes daily cleaning most.", "LiDAR Navigation Guides", "/category/lidar-navigation"],
            ["3", "See how we choose", "Our methodology: what we verify, what we never claim, and how affiliate links work.", "How We Evaluate", "/guides/how-we-evaluate"],
          ].map(([num, title, text, linkLabel, href]) => (
            <div key={num} className="rounded-2xl border border-border bg-card p-6">
              <span className="mb-3.5 flex h-9 w-9 items-center justify-center rounded-full bg-accent font-bold text-accent-foreground">{num}</span>
              <h3 className="font-serif text-xl font-bold text-foreground">{title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{text}</p>
              <Link href={href} className="mt-3.5 inline-block text-sm font-semibold text-primary">{linkLabel} →</Link>
            </div>
          ))}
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
        <div className="rounded-3xl bg-[#141413] p-8 text-[#faf9f5] dark:bg-secondary sm:p-11">
          <div className="max-w-2xl">
            <p className="text-xs font-bold uppercase tracking-wider text-primary">
              Editorial Independence
            </p>
            <h2 className="mt-1 font-serif text-2xl font-bold sm:text-3xl">
              Plain-language advice, kept up to date.
            </h2>
          </div>
          <div className="mt-6 grid gap-6 sm:grid-cols-3">
            <div className="space-y-2 border-t-2 border-primary pt-4">
              <Radar className="h-5 w-5 text-primary" />
              <h3 className="font-serif text-lg font-bold">Spec-verified</h3>
              <p className="text-sm leading-relaxed text-muted-foreground">
Every model & dock checked on its live listing before it earns a place in a guide.
              </p>
            </div>
            <div className="space-y-2 border-t-2 border-primary pt-4">
              <PawPrint className="h-5 w-5 text-primary" />
              <h3 className="font-serif text-lg font-bold">No fake testing</h3>
              <p className="text-sm leading-relaxed text-muted-foreground">
Research-based and disclosed on every page — until we test units ourselves, we say so.
              </p>
            </div>
            <div className="space-y-2 border-t-2 border-primary pt-4">
              <ShieldCheck className="h-5 w-5 text-primary" />
              <h3 className="font-serif text-lg font-bold">Updated weekly</h3>
              <p className="text-sm leading-relaxed text-muted-foreground">
Lineups re-checked as models go out of stock; brands cannot buy a spot.{" "}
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
