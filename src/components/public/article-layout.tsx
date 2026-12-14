import Link from "next/link";
import { Award, CheckCircle2, ChevronRight, Clock, XCircle } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import type { CategoryRecord, PostRecord, SiteSettingsRecord } from "@/db/schema";
import { applyAffiliateModeToHtml, buildAmazonUrl } from "@/lib/amazon-link";
import type { FaqItem, TocItem } from "@/lib/post-processor";
import { buildPostPath, buildPostUrl } from "@/lib/routes";
import type { CategoryWithPostCount, PopularPostItem } from "@/db/queries/posts";
import {
  buildPostJsonLdGraph,
  type BreadcrumbItem,
  type SchemaProductItem,
} from "@/lib/schema-jsonld";
import { SITE_DEFAULTS } from "@/lib/constants";
import { AffiliateDisclosure } from "./affiliate-disclosure";
import { AmazonButton } from "./amazon-button";
import { LiteYouTubeCard } from "./lite-youtube-card";
import { formatShortDate, PostCard } from "./post-card";
import { InlineArticleBody, StickyMobileCTA } from "./sticky-mobile-cta";
import { TableOfContents } from "./table-of-contents";

function safeParseJson<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function ArticleLayout({
  post,
  settings,
  primaryCategory,
  relatedPosts,
  popularPosts = [],
  browseCategories = [],
  siteUrl,
}: {
  post: PostRecord;
  settings: SiteSettingsRecord;
  primaryCategory?: CategoryRecord | null;
  relatedPosts: PostRecord[];
  popularPosts?: PopularPostItem[];
  browseCategories?: CategoryWithPostCount[];
  siteUrl: string;
}) {
  const toc = safeParseJson<TocItem[]>(post.tocJson, []);
  const faqs = safeParseJson<FaqItem[]>(post.faqJson, []);
  const products = safeParseJson<SchemaProductItem[]>(post.productsJson, []);

  const affiliateSettings = {
    affiliateMode: settings.affiliateMode,
    amazonTagUs: settings.amazonTagUs,
    amazonTagUk: settings.amazonTagUk,
    amazonTagCa: settings.amazonTagCa,
  } as const;

  const runtimeHtml = applyAffiliateModeToHtml(post.contentHtml, affiliateSettings);

  const resolvedProducts = products.map((prod) => ({
    ...prod,
    resolvedUrl: prod.asin
      ? buildAmazonUrl(prod.asin, affiliateSettings)
      : prod.affiliateUrl || "https://www.amazon.com",
  }));

  const topPick = resolvedProducts[0];
  const isRoundup = post.postType === "roundup" && resolvedProducts.length > 1;
  const baseUrl = siteUrl.replace(/\/+$/, "");
  const postFullUrl = buildPostUrl(
    { routePrefix: post.routePrefix, slug: post.slug },
    baseUrl
  );

  const breadcrumbs: BreadcrumbItem[] = [
    { name: "Home", url: baseUrl },
    ...(primaryCategory
      ? [{ name: primaryCategory.name, url: `${baseUrl}/category/${primaryCategory.slug}` }]
      : []),
    { name: post.title, url: postFullUrl },
  ];

  const jsonLd = buildPostJsonLdGraph(
    {
      title: post.title,
      slug: post.slug,
      postType: post.postType,
      routePrefix: post.routePrefix,
      excerpt: post.excerpt,
      seoDescription: post.seoDescription,
      featuredImageUrl: post.featuredImageUrl,
      youtubeVideoId: post.youtubeVideoId,
      publishedAt: post.publishedAt,
      updatedAt: post.updatedAt,
      rating: post.rating,
      authorName: post.authorName || settings.authorName,
      products: resolvedProducts.map((p) => ({
        ...p,
        affiliateUrl: p.resolvedUrl,
      })),
      faqs,
    },
    {
      siteName: settings.siteName || SITE_DEFAULTS.siteName,
      siteUrl: baseUrl,
      logoUrl: settings.logoUrl,
      youtubeChannelUrl: settings.youtubeChannelUrl,
      authorName: settings.authorName,
    },
    breadcrumbs
  );

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />

      <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        {/* 1. Breadcrumbs */}
        <nav aria-label="Breadcrumb" className="mb-3 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
          <Link href="/" className="hover:text-primary">
            Home
          </Link>
          {primaryCategory && (
            <>
              <ChevronRight className="h-3.5 w-3.5" />
              <Link href={`/category/${primaryCategory.slug}`} className="hover:text-primary">
                {primaryCategory.name}
              </Link>
            </>
          )}
          <ChevronRight className="h-3.5 w-3.5" />
          <span className="truncate font-medium text-foreground">{post.title}</span>
        </nav>

        {/* 2. Mandatory FTC + Amazon Disclosure Bar */}
        <AffiliateDisclosure text={settings.disclosureText} className="mb-6" />

        {/* 3. Article Header */}
        <header className="max-w-4xl">
          <div className="mb-3 flex flex-wrap items-center gap-2">
            {primaryCategory && (
              <Link href={`/category/${primaryCategory.slug}`}>
                <Badge variant="secondary">{primaryCategory.name}</Badge>
              </Link>
            )}
            {post.rating && (
              <span className="inline-flex items-center gap-1 rounded-md bg-accent px-2.5 py-0.5 font-mono text-xs font-semibold text-accent-foreground tabular-nums">
                <Award className="h-3.5 w-3.5 text-primary" />
                SweepPick Editorial Score: {post.rating.toFixed(1)} / 5.0 (not an Amazon rating)
              </span>
            )}
          </div>

          <h1 className="font-serif text-3xl font-bold leading-tight tracking-tight text-foreground sm:text-4xl lg:text-[2.65rem]">
            {post.title}
          </h1>

          {post.excerpt && (
            <p className="mt-4 text-lg leading-relaxed text-muted-foreground">{post.excerpt}</p>
          )}

          <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2 border-y border-border py-3 text-xs text-muted-foreground">
            <span>
              By{" "}
              <Link href="/about" className="font-semibold text-foreground hover:text-primary">
                {post.authorName || settings.authorName}
              </Link>
            </span>
            <span>Updated {formatShortDate(post.updatedAt)}</span>
            <span className="inline-flex items-center gap-1">
              <Clock className="h-3.5 w-3.5" />
              {post.readingTimeMin} min read ({post.wordCount.toLocaleString()} words)
            </span>
          </div>
        </header>

        {/* 4. Featured Hero Image */}
        {post.featuredImageUrl && (
          <figure className="my-7 max-w-4xl overflow-hidden rounded-xl border border-border bg-secondary">
            <div className="aspect-[16/9] w-full">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={post.featuredImageUrl}
                alt={post.featuredImageAlt || post.title}
                fetchPriority="high"
                decoding="async"
                className="h-full w-full object-cover"
              />
            </div>
          </figure>
        )}

        {/* 5. Hands-On YouTube Video Facade */}
        {post.youtubeVideoId && (
          <div className="max-w-4xl">
            <LiteYouTubeCard videoId={post.youtubeVideoId} title={post.title} />
          </div>
        )}

        {/* 6. Above-the-Fold Quick Verdict & Top Picks */}
        {(post.verdictSummary || resolvedProducts.length > 0) && (
          <section
            aria-label="Quick verdict and top picks"
            className="my-8 max-w-4xl rounded-xl border border-border border-l-4 border-l-primary bg-card p-6 shadow-xs"
          >
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-primary">
              <Award className="h-4 w-4" />
              <span>The Quick Verdict</span>
            </div>

            {post.verdictSummary && (
              <p className="mt-2 text-base leading-relaxed text-foreground">
                {post.verdictSummary}
              </p>
            )}

            {resolvedProducts.length > 0 && (
              <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {resolvedProducts.slice(0, 3).map((prod, idx) => (
                  <div
                    key={`${prod.asin}-${idx}`}
                    className="flex flex-col justify-between rounded-lg border border-border bg-background p-4"
                  >
                    <div>
                      {prod.imageUrl && (
                        <div className="mb-3 aspect-[16/10] overflow-hidden rounded-md border border-border bg-secondary">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={prod.imageUrl}
                            alt={prod.imageAlt || prod.name}
                            loading="lazy"
                            decoding="async"
                            className="h-full w-full object-cover"
                          />
                        </div>
                      )}
                      <span className="inline-block rounded bg-accent px-2 py-0.5 text-[11px] font-bold text-accent-foreground">
                        {prod.badge || (idx === 0 ? "Best Overall" : `Pick #${idx + 1}`)}
                      </span>
                      <h2 className="mt-2 font-serif text-lg font-bold leading-snug text-foreground">
                        {prod.name}
                      </h2>
                      {(prod.editorialScore ?? prod.rating) && (
                        <p className="mt-1 font-mono text-xs text-muted-foreground tabular-nums">
                          SweepPick Score: {(prod.editorialScore ?? prod.rating)?.toFixed(1)} / 5.0
                        </p>
                      )}
                      <SpecChips prod={prod} />
                      {prod.bestFor && (
                        <p className="mt-2 text-xs text-muted-foreground">
                          <span className="font-semibold text-foreground">Best for:</span>{" "}
                          {prod.bestFor}
                        </p>
                      )}
                    </div>
                    <div className="mt-4">
                      <AmazonButton
                        href={prod.resolvedUrl}
                        asin={prod.asin}
                        postId={post.id}
                        placement="verdict"
                        className="w-full"
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {isRoundup && (
          <>
            <section aria-label="Quick comparison of all picks" className="my-8 max-w-4xl">
              <h2 className="mb-4 font-serif text-2xl font-bold text-foreground">
                Quick Comparison: All {resolvedProducts.length} Picks
              </h2>
              <div className="overflow-x-auto rounded-xl border border-border">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="bg-secondary text-left">
                      <th className="p-3 font-semibold">Pick</th>
                      <th className="p-3 font-semibold">Badge</th>
                      <th className="p-3 font-semibold">Best for</th>
                      <th className="p-3 font-semibold"><span className="sr-only">Links</span></th>
                    </tr>
                  </thead>
                  <tbody>
                    {resolvedProducts.map((prod, idx) => (
                      <tr key={`${prod.asin}-${idx}`} className="border-t border-border align-middle">
                        <td className="p-3">
                          <div className="flex items-center gap-3">
                            {prod.imageUrl && (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img src={prod.imageUrl} alt={prod.imageAlt || prod.name} loading="lazy" decoding="async" className="h-12 w-[72px] shrink-0 rounded-md border border-border object-cover" />
                            )}
                            <span className="font-semibold text-foreground">
                              {idx + 1}. {prod.name}
                            </span>
                          </div>
                        </td>
                        <td className="p-3">
                          <span className="inline-block rounded bg-accent px-2 py-0.5 text-[11px] font-bold text-accent-foreground">
                            {prod.badge || `Pick #${idx + 1}`}
                          </span>
                        </td>
                        <td className="p-3 text-muted-foreground">{prod.bestFor || "—"}</td>
                        <td className="p-3">
                          <div className="flex flex-col items-start gap-2">
                            <a href={`#pick-${idx + 1}`} className="text-xs font-semibold text-primary hover:underline">
                              Details ↓
                            </a>
                            <AmazonButton href={prod.resolvedUrl} asin={prod.asin} postId={post.id} placement="table" label="View on Amazon" compact />
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            <section aria-label="How we chose these picks" className="my-8 max-w-4xl rounded-xl border border-border bg-card p-6">
              <h2 className="font-serif text-xl font-bold text-foreground">How We Chose These Picks</h2>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                Research-based, not hands-on testing: we compare manufacturer specifications
                against owner-reported patterns, and flag where the two disagree.
              </p>
              <ul className="mt-3 grid gap-2 text-sm sm:grid-cols-2">
                {[
                  "Navigation & mapping (LiDAR vs camera)",
                  "Obstacle avoidance in cluttered rooms",
                  "Suction & brush design for your floor types",
                  "Dock functions: self-empty, mop wash & dry",
                  "Battery, dustbin and maintenance effort",
                  "Owner complaint patterns, not just praise",
                ].map((criterion) => (
                  <li key={criterion} className="flex items-start gap-2">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                    <span>{criterion}</span>
                  </li>
                ))}
              </ul>
              <Link href="/guides/how-we-evaluate" className="mt-4 inline-block text-sm font-semibold text-primary hover:underline">
                Read our full evaluation methodology →
              </Link>
            </section>
          </>
        )}

        {/* 7. 2-Column Editorial Grid */}
        <div className="mt-8 grid gap-10 lg:grid-cols-[minmax(0,1fr)_280px]">
          <div className="min-w-0">
            <InlineArticleBody html={runtimeHtml} postId={post.id} />

            {isRoundup && (
              <section aria-label="Our picks in detail" className="my-10 max-w-[72ch]">
                <h2 className="mb-4 font-serif text-2xl font-bold text-foreground">
                  Our Picks in Detail
                </h2>
                <div className="space-y-6">
                  {resolvedProducts.map((prod, idx) => (
                    <article
                      key={`${prod.asin}-${idx}`}
                      id={`pick-${idx + 1}`}
                      className="scroll-mt-24 rounded-xl border border-border bg-card p-5"
                    >
                      <span className="inline-block rounded bg-accent px-2 py-0.5 text-[11px] font-bold text-accent-foreground">
                        {prod.badge || `Pick #${idx + 1}`}
                      </span>
                      <h3 className="mt-2 font-serif text-xl font-bold leading-snug text-foreground">
                        {idx + 1}. {prod.name}
                      </h3>
                      {prod.imageUrl ? (
                        <figure className="relative mt-4 overflow-hidden rounded-lg border border-border bg-secondary">
                          <div className="aspect-[16/9] w-full">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img src={prod.imageUrl} alt={prod.imageAlt || prod.name} loading="lazy" decoding="async" className="h-full w-full object-cover" />
                          </div>
                          <AmazonButton
                            href={prod.resolvedUrl}
                            asin={prod.asin}
                            postId={post.id}
                            placement="inline"
                            className="absolute bottom-3 right-3 shadow-lg"
                          />
                        </figure>
                      ) : (
                        <AmazonButton href={prod.resolvedUrl} asin={prod.asin} postId={post.id} placement="inline" className="mt-4" />
                      )}
                      <SpecChips prod={prod} />
                      {prod.bestFor && (
                        <p className="mt-4 text-sm text-muted-foreground">
                          <span className="font-semibold text-foreground">Best for:</span> {prod.bestFor}
                        </p>
                      )}
                      {(prod.keyFeatures?.length ?? 0) > 0 && (
                        <>
                          <h4 className="mt-4 font-sans text-sm font-bold uppercase tracking-wide text-foreground">Key Features</h4>
                          <ul className="mt-2 space-y-1.5 text-sm">
                            {(prod.keyFeatures || []).map((feature, i) => (
                              <li key={i} className="flex items-start gap-2">
                                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                                <span>{feature}</span>
                              </li>
                            ))}
                          </ul>
                        </>
                      )}
                      <ProsConsGrid prod={prod} />
                      {prod.whyRecommend && (
                        <p className="mt-4 text-sm leading-relaxed text-muted-foreground">
                          <span className="font-semibold text-foreground">Why we recommend it: </span>
                          {prod.whyRecommend}
                        </p>
                      )}
                    </article>
                  ))}
                </div>
              </section>
            )}

            {/* 8. Structured Comparison Table (empty spec columns hidden) */}
            {resolvedProducts.length > 1 && (
              <section aria-label="Product comparison table" className="my-10 max-w-[72ch]">
                <h2 className="mb-4 font-serif text-2xl font-bold text-foreground">
                  At-a-Glance Comparison
                </h2>
                <ComparisonTable products={resolvedProducts} postId={post.id} />
              </section>
            )}

            {/* 9. Structured Pros & Cons (every pick that has them) */}
            {!isRoundup &&
              resolvedProducts.some(
                (p) => (p.pros?.length ?? 0) > 0 || (p.cons?.length ?? 0) > 0
              ) && (
              <section aria-label="Pros and cons" className="my-10 max-w-[72ch]">
                <h2 className="mb-4 font-serif text-2xl font-bold text-foreground">
                  {resolvedProducts.length === 1
                    ? `${resolvedProducts[0].name}: Pros & Cons`
                    : "Pros & Cons by Pick"}
                </h2>
                <div className="space-y-6">
                  {resolvedProducts
                    .filter((p) => (p.pros?.length ?? 0) > 0 || (p.cons?.length ?? 0) > 0)
                    .map((prod, idx) => (
                      <div key={`${prod.asin}-${idx}`}>
                        {resolvedProducts.length > 1 && (
                          <h3 className="mb-2.5 font-serif text-lg font-bold text-foreground">
                            {prod.name}
                            {prod.badge ? (
                              <span className="ml-2 align-middle font-sans text-xs font-semibold text-primary">
                                {prod.badge}
                              </span>
                            ) : null}
                          </h3>
                        )}
                        {prod.imageUrl && (
                          <figure className="mb-4 max-w-md overflow-hidden rounded-lg border border-border bg-secondary">
                            <div className="aspect-[16/10] w-full">
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img
                                src={prod.imageUrl}
                                alt={prod.imageAlt || prod.name}
                                loading="lazy"
                                decoding="async"
                                className="h-full w-full object-cover"
                              />
                            </div>
                          </figure>
                        )}
                        <div className="abw-pros-cons">
                          {(prod.pros?.length ?? 0) > 0 && (
                            <div className="abw-pros-card">
                              <h4 className="mb-2.5 flex items-center gap-2 font-sans text-sm font-bold uppercase tracking-wide text-green-800 dark:text-green-300">
                                <CheckCircle2 className="h-4 w-4" />
                                <span>What We Like</span>
                              </h4>
                              <ul className="space-y-2 text-sm">
                                {(prod.pros || []).map((pro, i) => (
                                  <li key={i} className="flex items-start gap-2">
                                    <span className="mt-1 font-bold text-green-700 dark:text-green-400">+</span>
                                    <span>{pro}</span>
                                  </li>
                                ))}
                              </ul>
                            </div>
                          )}
                          {(prod.cons?.length ?? 0) > 0 && (
                            <div className="abw-cons-card">
                              <h4 className="mb-2.5 flex items-center gap-2 font-sans text-sm font-bold uppercase tracking-wide text-red-800 dark:text-red-300">
                                <XCircle className="h-4 w-4" />
                                <span>Trade-Offs</span>
                              </h4>
                              <ul className="space-y-2 text-sm">
                                {(prod.cons || []).map((con, i) => (
                                  <li key={i} className="flex items-start gap-2">
                                    <span className="mt-1 font-bold text-red-700 dark:text-red-400">−</span>
                                    <span>{con}</span>
                                  </li>
                                ))}
                              </ul>
                            </div>
                          )}
                        </div>
                      </div>
                    ))}
                </div>
              </section>
            )}

            {/* 10. FAQ Section */}
            {faqs.length > 0 && (
              <section aria-label="Frequently asked questions" className="my-10 max-w-[72ch]">
                <h2 className="mb-4 font-serif text-2xl font-bold text-foreground">
                  Frequently Asked Questions
                </h2>
                <div className="space-y-3">
                  {faqs.map((faq, idx) => (
                    <details
                      key={idx}
                      open={idx === 0}
                      className="rounded-lg border border-border bg-card p-4"
                    >
                      <summary className="cursor-pointer font-semibold text-foreground">
                        {faq.question}
                      </summary>
                      <p className="mt-2.5 text-sm leading-relaxed text-muted-foreground">
                        {faq.answer}
                      </p>
                    </details>
                  ))}
                </div>
              </section>
            )}

            {isRoundup && topPick && (
              <section aria-label="Final verdict" className="my-10 max-w-[72ch] rounded-xl border border-border border-l-4 border-l-primary bg-card p-6">
                <p className="text-xs font-bold uppercase tracking-wider text-primary">
                  Final Verdict · Our #1 Pick
                </p>
                <div className="mt-3 grid gap-5 sm:grid-cols-[220px_minmax(0,1fr)]">
                  {topPick.imageUrl && (
                    <figure className="overflow-hidden rounded-lg border border-border bg-secondary">
                      <div className="aspect-[16/10] w-full">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={topPick.imageUrl} alt={topPick.imageAlt || topPick.name} loading="lazy" decoding="async" className="h-full w-full object-cover" />
                      </div>
                    </figure>
                  )}
                  <div>
                    <h2 className="font-serif text-xl font-bold text-foreground">{topPick.name}</h2>
                    {topPick.bestFor && (
                      <p className="mt-1 text-sm text-muted-foreground">
                        <span className="font-semibold text-foreground">Best for:</span> {topPick.bestFor}
                      </p>
                    )}
                    {(topPick.whyRecommend || post.verdictSummary) && (
                      <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                        {topPick.whyRecommend || post.verdictSummary}
                      </p>
                    )}
                    <AmazonButton href={topPick.resolvedUrl} asin={topPick.asin} postId={post.id} placement="final" className="mt-4" />
                  </div>
                </div>
              </section>
            )}

            {/* 11. Author Bio Box */}
            <section
              aria-label="About the author"
              className="my-10 max-w-[72ch] rounded-xl border border-border bg-card p-6"
            >
              <p className="text-xs font-bold uppercase tracking-wider text-primary">
                Reviewed By
              </p>
              <h3 className="mt-1 font-serif text-xl font-bold text-foreground">
                {post.authorName || settings.authorName}
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                {settings.authorBio ||
                  "SweepPick researches robot vacuums and smart cleaning gear spec-first — navigation, obstacle avoidance, suction, dock functions, and maintenance — so you can choose for your floors, pets, and home size without marketing hype."}
              </p>
              <div className="mt-3 flex flex-wrap items-center gap-4 text-xs font-semibold">
                <Link href="/how-we-research" className="text-primary hover:underline">
                  Read How We Research →
                </Link>
                {settings.youtubeChannelUrl && (
                  <a
                    href={settings.youtubeChannelUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-primary hover:underline"
                  >
                    Watch on YouTube ↗
                  </a>
                )}
              </div>
            </section>
          </div>

          {/* Sidebar: TOC, Popular Posts, Browse Categories, Best Overall.
              Desktop right column; stacks below content on mobile. */}
          <aside className="min-w-0">
            <div className="space-y-6 lg:sticky lg:top-24 lg:max-h-[calc(100vh-7rem)] lg:overflow-y-auto lg:pr-1">
              <TableOfContents items={toc} />

              {popularPosts.length > 0 && (
                <section aria-label="Popular posts" className="rounded-xl border border-border bg-card p-5">
                  <h2 className="border-b-2 border-foreground pb-2 text-xs font-bold uppercase tracking-wider text-foreground">
                    Popular Posts
                  </h2>
                  <ol className="mt-4 space-y-4">
                    {popularPosts.slice(0, 5).map(({ post: pop, categoryName }, idx) => {
                      const href = buildPostPath({ routePrefix: pop.routePrefix, slug: pop.slug });
                      const serial = String(idx + 1).padStart(2, "0");
                      if (idx === 0) {
                        return (
                          <li key={pop.id}>
                            <Link href={href} className="group block">
                              <span className="relative block aspect-[16/9] overflow-hidden rounded-lg border border-border bg-secondary">
                                {pop.featuredImageUrl ? (
                                  // eslint-disable-next-line @next/next/no-img-element
                                  <img src={pop.featuredImageUrl} alt={pop.featuredImageAlt || pop.title} loading="lazy" decoding="async" className="h-full w-full object-cover" />
                                ) : null}
                                <span className="absolute left-2.5 top-2.5 rounded-md bg-primary px-2 py-0.5 text-xs font-extrabold text-primary-foreground">
                                  {serial}
                                </span>
                              </span>
                              {categoryName && (
                                <span className="mt-3 block text-[11px] font-bold uppercase tracking-wider text-primary">
                                  {categoryName}
                                </span>
                              )}
                              <span className="mt-1 block font-serif text-base font-bold leading-snug text-foreground group-hover:text-primary">
                                {pop.title}
                              </span>
                              <span className="mt-1 flex items-center gap-1 text-xs text-muted-foreground">
                                <Clock className="h-3 w-3" /> {pop.readingTimeMin} min read
                              </span>
                            </Link>
                          </li>
                        );
                      }
                      return (
                        <li key={pop.id}>
                          <Link href={href} className="group flex items-center gap-3">
                            <span className="text-sm font-extrabold text-primary">{serial}</span>
                            <span className="block h-11 w-14 shrink-0 overflow-hidden rounded-md border border-border bg-secondary">
                              {pop.featuredImageUrl ? (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img src={pop.featuredImageUrl} alt={pop.featuredImageAlt || pop.title} loading="lazy" decoding="async" className="h-full w-full object-cover" />
                              ) : null}
                            </span>
                            <span className="min-w-0">
                              <span className="block text-sm font-semibold leading-snug text-foreground group-hover:text-primary">
                                {pop.title}
                              </span>
                              <span className="mt-0.5 flex items-center gap-1 text-xs text-muted-foreground">
                                <Clock className="h-3 w-3" /> {pop.readingTimeMin} min read
                              </span>
                            </span>
                          </Link>
                        </li>
                      );
                    })}
                  </ol>
                </section>
              )}

              {browseCategories.length > 0 && (
                <section aria-label="Browse categories" className="rounded-xl border border-border bg-card p-5">
                  <h2 className="border-b-2 border-foreground pb-2 text-xs font-bold uppercase tracking-wider text-foreground">
                    Browse Categories
                  </h2>
                  <ul className="mt-4 space-y-2">
                    {browseCategories.map(({ category, postCount }) => (
                      <li key={category.id}>
                        <Link
                          href={`/category/${category.slug}`}
                          className="flex items-center justify-between gap-3 rounded-lg bg-secondary px-3 py-2 text-sm font-medium text-foreground transition-colors hover:text-primary"
                        >
                          <span>{category.name}</span>
                          <span className="rounded-full bg-accent px-2 py-0.5 text-xs font-semibold text-accent-foreground tabular-nums">
                            {postCount}
                          </span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </section>
              )}

              {topPick && (
                <div className="rounded-xl border border-border bg-card p-5">
                  <p className="text-xs font-bold uppercase tracking-wider text-primary">
                    {topPick.badge || "Our #1 Pick"}
                  </p>
                  <h3 className="mt-1.5 font-serif text-lg font-bold text-foreground">
                    {topPick.name}
                  </h3>
                  {topPick.imageUrl && (
                    <div className="mt-3 aspect-[16/10] overflow-hidden rounded-md border border-border bg-secondary">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={topPick.imageUrl}
                        alt={topPick.imageAlt || topPick.name}
                        loading="lazy"
                        decoding="async"
                        className="h-full w-full object-cover"
                      />
                    </div>
                  )}
                  {(topPick.editorialScore ?? topPick.rating) && (
                    <p className="mt-1 font-mono text-xs text-muted-foreground tabular-nums">
                      SweepPick Score: {(topPick.editorialScore ?? topPick.rating)?.toFixed(1)} / 5.0
                    </p>
                  )}
                  <VacuumSpecList prod={topPick} />
                  <AmazonButton
                    href={topPick.resolvedUrl}
                    asin={topPick.asin}
                    postId={post.id}
                    placement="final"
                    className="mt-4 w-full"
                  />
                </div>
              )}
            </div>
          </aside>
        </div>

        {/* 12. Related Guides */}
        {relatedPosts.length > 0 && (
          <section aria-label="Related guides" className="mt-14 border-t border-border pt-10">
            <h2 className="mb-6 font-serif text-2xl font-bold text-foreground">
              Related Vacuum Guides
            </h2>
            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {relatedPosts.slice(0, 3).map((rel) => (
                <PostCard key={rel.id} post={rel} />
              ))}
            </div>
          </section>
        )}
      </div>

      {topPick && (
        <StickyMobileCTA
          productName={topPick.name}
          amazonHref={topPick.resolvedUrl}
          asin={topPick.asin}
          postId={post.id}
        />
      )}
    </>
  );
}



/** Compact manufacturer-stated vacuum spec list (no prices, no Amazon ratings). */
function VacuumSpecList({ prod }: { prod: SchemaProductItem }) {
  const rows: Array<[string, string]> = [];
  if (prod.suctionPa) rows.push(["Suction", `${prod.suctionPa.toLocaleString()} Pa`]);
  if (prod.navigationType) rows.push(["Navigation", prod.navigationType]);
  if (prod.obstacleAvoidance) rows.push(["Obstacle avoidance", prod.obstacleAvoidance]);
  if (prod.mopType && prod.mopType !== "none") rows.push(["Mop", prod.mopType]);
  if (prod.dockFunctions?.length) rows.push(["Dock", prod.dockFunctions.join(", ")]);
  if (prod.batteryMinutes) rows.push(["Battery", `${prod.batteryMinutes} min`]);
  if (prod.dustbinMl) rows.push(["Dustbin", `${prod.dustbinMl} ml`]);
  if (prod.waterTankMl) rows.push(["Water tank", `${prod.waterTankMl} ml`]);
  if (prod.heightCm) rows.push(["Height", `${prod.heightCm} cm`]);
  if (prod.noiseDb) rows.push(["Noise", `${prod.noiseDb} dB`]);
  if (prod.petHairSuitability) rows.push(["Pet hair", prod.petHairSuitability]);
  if (prod.appVoiceSupport) rows.push(["App / voice", prod.appVoiceSupport]);
  if (rows.length === 0) return null;
  return (
    <dl className="mt-3 space-y-1 text-xs text-muted-foreground">
      {rows.map(([label, value]) => (
        <div key={label} className="flex justify-between gap-3">
          <dt className="font-medium">{label}</dt>
          <dd className="text-right text-foreground">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Spec chips (suction/navigation/dock/battery) for verdict + pick cards. */
function SpecChips({ prod }: { prod: SchemaProductItem }) {
  const chips: string[] = [];
  if (prod.suctionPa) chips.push(`${prod.suctionPa.toLocaleString()} Pa`);
  if (prod.navigationType) chips.push(prod.navigationType);
  if (prod.dockFunctions?.length) chips.push(prod.dockFunctions.join(", "));
  if (prod.batteryMinutes) chips.push(`${prod.batteryMinutes} min battery`);
  if (chips.length === 0) return null;
  return (
    <div className="mt-3 flex flex-wrap gap-1.5">
      {chips.map((chip) => (
        <span key={chip} className="rounded-full border border-border bg-secondary px-2.5 py-0.5 text-[11px] font-medium text-foreground">
          {chip}
        </span>
      ))}
    </div>
  );
}

/** Pros/cons two-column grid used inside per-pick cards. */
function ProsConsGrid({ prod }: { prod: SchemaProductItem }) {
  if ((prod.pros?.length ?? 0) === 0 && (prod.cons?.length ?? 0) === 0) return null;
  return (
    <div className="abw-pros-cons mt-4">
      {(prod.pros?.length ?? 0) > 0 && (
        <div className="abw-pros-card">
          <h4 className="mb-2.5 flex items-center gap-2 font-sans text-sm font-bold uppercase tracking-wide text-green-800 dark:text-green-300">
            <CheckCircle2 className="h-4 w-4" />
            <span>What We Like</span>
          </h4>
          <ul className="space-y-2 text-sm">
            {(prod.pros || []).map((pro, i) => (
              <li key={i} className="flex items-start gap-2">
                <span className="mt-1 font-bold text-green-700 dark:text-green-400">+</span>
                <span>{pro}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      {(prod.cons?.length ?? 0) > 0 && (
        <div className="abw-cons-card">
          <h4 className="mb-2.5 flex items-center gap-2 font-sans text-sm font-bold uppercase tracking-wide text-red-800 dark:text-red-300">
            <XCircle className="h-4 w-4" />
            <span>Trade-Offs</span>
          </h4>
          <ul className="space-y-2 text-sm">
            {(prod.cons || []).map((con, i) => (
              <li key={i} className="flex items-start gap-2">
                <span className="mt-1 font-bold text-red-700 dark:text-red-400">−</span>
                <span>{con}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}


type ResolvedProduct = SchemaProductItem & { resolvedUrl: string };

/**
 * At-a-Glance table: spec columns render only when at least one product has
 * a value, so non-vacuum roundups never show a wall of "—" or push the
 * Retailer button off-screen. Vacuum posts keep their spec columns.
 */
function ComparisonTable({
  products,
  postId,
}: {
  products: ResolvedProduct[];
  postId: number;
}) {
  const columns: Array<{
    label: string;
    value: (p: ResolvedProduct) => string | null;
    mono?: boolean;
  }> = [
    {
      label: "SweepPick Score",
      mono: true,
      value: (p: ResolvedProduct) =>
        (p.editorialScore ?? p.rating)
          ? `${(p.editorialScore ?? p.rating)?.toFixed(1)}/5`
          : null,
    },
    {
      label: "Suction",
      mono: true,
      value: (p: ResolvedProduct) => (p.suctionPa ? `${p.suctionPa.toLocaleString()} Pa` : null),
    },
    { label: "Navigation", value: (p: ResolvedProduct) => p.navigationType || null },
    {
      label: "Dock",
      value: (p: ResolvedProduct) => (p.dockFunctions?.length ? p.dockFunctions.join(", ") : null),
    },
    {
      label: "Battery",
      mono: true,
      value: (p: ResolvedProduct) => (p.batteryMinutes ? `${p.batteryMinutes} min` : null),
    },
  ].filter((col) => products.some((p) => col.value(p) !== null));

  return (
    <div className="abw-table-wrap" style={{ margin: 0 }}>
      <table className="abw-table">
        <thead>
          <tr>
            <th>Model</th>
            <th>Award</th>
            <th>Best for</th>
            {columns.map((col) => (
              <th key={col.label}>{col.label}</th>
            ))}
            <th>Retailer</th>
          </tr>
        </thead>
        <tbody>
          {products.map((prod) => (
            <tr key={prod.asin}>
              <td className="font-semibold">{prod.name}</td>
              <td>{prod.badge || "Recommended"}</td>
              <td>{prod.bestFor || "—"}</td>
              {columns.map((col) => (
                <td key={col.label} className={col.mono ? "font-mono tabular-nums" : undefined}>
                  {col.value(prod) ?? "—"}
                </td>
              ))}
              <td>
                <AmazonButton
                  href={prod.resolvedUrl}
                  asin={prod.asin}
                  postId={postId}
                  placement="table"
                  label="View on Amazon"
                  compact
                  className="whitespace-nowrap"
                />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
