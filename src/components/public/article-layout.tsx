import Link from "next/link";
import {
  Award,
  CheckCircle2,
  ChevronRight,
  Clock,
  Lightbulb,
  ListChecks,
  Trophy,
  Wrench,
  XCircle,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import type { CategoryRecord, PostRecord, SiteSettingsRecord } from "@/db/schema";
import { applyAffiliateModeToHtml, buildAmazonUrl } from "@/lib/amazon-link";
import type { FaqItem, TocItem } from "@/lib/post-processor";
import { normalizeTableWrappers } from "@/lib/post-processor";
import { buildPostPath, buildPostUrl } from "@/lib/routes";
import type { CategoryWithPostCount, PopularPostItem } from "@/db/queries/posts";
import {
  buildPostJsonLdGraph,
  type BreadcrumbItem,
  type SchemaProductItem,
} from "@/lib/schema-jsonld";
import { SITE_DEFAULTS } from "@/lib/constants";
import {
  categoryScorecard,
  comparisonVerdict,
  editorialScoreOf,
  headToHeadRows,
  productSpecRows,
  type HowToStep,
} from "@/lib/post-template";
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

  // Render-time table normalization. `processPostHtml` already wraps tables
  // at save time, but rows published before that change are still stored with
  // a bare `<table class="abw-table">`. Normalizing here (the function is
  // idempotent, so already-wrapped content is untouched) guarantees every
  // table — old or new — scrolls inside `.abw-table-wrap` on mobile.
  const runtimeHtml = normalizeTableWrappers(
    applyAffiliateModeToHtml(post.contentHtml, affiliateSettings)
  );

  const resolvedProducts = products.map((prod) => ({
    ...prod,
    resolvedUrl: prod.asin
      ? buildAmazonUrl(prod.asin, affiliateSettings)
      : prod.affiliateUrl || "https://www.amazon.com",
  }));

  const topPick = resolvedProducts[0];
  const isRoundup = post.postType === "roundup" && resolvedProducts.length > 1;
  const isReview = post.postType === "review" && resolvedProducts.length > 0;
  const isComparison = post.postType === "comparison" && resolvedProducts.length > 1;
  const isTroubleshooting = post.postType === "troubleshooting";
  const isInformational = ["troubleshooting", "howto", "buying_guide", "info", "qa"].includes(
    post.postType
  );
  const howToSteps = safeParseJson<HowToStep[]>(post.howToStepsJson, []).filter(
    (s) => s?.name?.trim() && s?.text?.trim()
  );
  const verdict =
    isComparison ? comparisonVerdict(resolvedProducts[0], resolvedProducts[1]) : null;
  const winner =
    verdict?.winnerIndex !== null && verdict?.winnerIndex !== undefined
      ? resolvedProducts[verdict.winnerIndex]
      : undefined;
  // Disclosure only when affiliate links are actually on the page.
  const hasAffiliateLinks =
    resolvedProducts.length > 0 || /amazon\.[a-z.]+/i.test(runtimeHtml);
  // Troubleshooting never gets a sales CTA, even with products attached.
  const stickyPick = isTroubleshooting ? undefined : winner || topPick;
  const sidebarPick = isTroubleshooting ? undefined : winner || topPick;
  const finalPick = isComparison ? winner : isRoundup || isReview ? topPick : undefined;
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
      howToSteps,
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

      <div className="mx-auto w-full min-w-0 max-w-6xl px-4 py-8 sm:px-6">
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
          <span className="min-w-0 truncate font-medium text-foreground">{post.title}</span>
        </nav>

        {/* 2. FTC + Amazon disclosure — only when affiliate links are present */}
        {hasAffiliateLinks && (
          <AffiliateDisclosure text={settings.disclosureText} className="mb-6" />
        )}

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
                Sweep Pick Editorial Score: {post.rating.toFixed(1)} / 5.0 (not an Amazon rating)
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

        {/* 6. Above-the-fold box, per post type */}
        {isComparison && verdict ? (
          <section aria-label="Comparison winner" className="my-8 max-w-4xl">
            <div className="rounded-xl border border-border border-l-4 border-l-primary bg-card p-6 shadow-xs">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-primary">
                <Trophy className="h-4 w-4" />
                <span>{winner ? `Our Winner: ${winner.name}` : "It Depends on Your Home"}</span>
              </div>
              <p className="mt-2 text-base leading-relaxed text-foreground">{verdict.reason}</p>
              {post.verdictSummary && (
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                  {post.verdictSummary}
                </p>
              )}
            </div>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              {resolvedProducts.slice(0, 2).map((prod, idx) => (
                <VerdictProductCard
                  key={`${prod.asin}-${idx}`}
                  prod={prod}
                  postId={post.id}
                  badgeFallback={idx === 0 ? "Contender A" : "Contender B"}
                  highlight={verdict.winnerIndex === idx}
                />
              ))}
            </div>
          </section>
        ) : isInformational ? (
          (post.verdictSummary || (!isTroubleshooting && resolvedProducts.length > 0)) && (
            <section
              aria-label={isTroubleshooting ? "Quick fix" : "Short answer"}
              className="my-8 max-w-4xl rounded-xl border border-border border-l-4 border-l-primary bg-card p-6 shadow-xs"
            >
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-primary">
                {isTroubleshooting ? <Wrench className="h-4 w-4" /> : <Lightbulb className="h-4 w-4" />}
                <span>{isTroubleshooting ? "Quick Fix" : "Short Answer"}</span>
              </div>
              {post.verdictSummary && (
                <p className="mt-2 text-base leading-relaxed text-foreground">
                  {post.verdictSummary}
                </p>
              )}
              {!isTroubleshooting && resolvedProducts.length > 0 && (
                <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {resolvedProducts.slice(0, 3).map((prod, idx) => (
                    <VerdictProductCard
                      key={`${prod.asin}-${idx}`}
                      prod={prod}
                      postId={post.id}
                      badgeFallback={idx === 0 ? "Best Overall" : `Pick #${idx + 1}`}
                    />
                  ))}
                </div>
              )}
            </section>
          )
        ) : (
          (post.verdictSummary || resolvedProducts.length > 0) && (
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
                  {(isReview ? resolvedProducts.slice(0, 1) : resolvedProducts.slice(0, 3)).map(
                    (prod, idx) => (
                      <VerdictProductCard
                        key={`${prod.asin}-${idx}`}
                        prod={prod}
                        postId={post.id}
                        badgeFallback={idx === 0 ? "Best Overall" : `Pick #${idx + 1}`}
                      />
                    )
                  )}
                </div>
              )}
            </section>
          )
        )}

        {isReview && topPick && (
          <KeyTakeawaysBox
            verdictSummary={post.verdictSummary}
            hero={topPick}
            alternatives={resolvedProducts.slice(1)}
          />
        )}

        {isRoundup && (
          <>
            <section aria-label="Quick comparison of all picks" className="my-8 min-w-0 max-w-4xl">
              <h2 className="mb-4 font-serif text-2xl font-bold text-foreground">
                Quick Comparison: All {resolvedProducts.length} Picks
              </h2>
              <div className="relative max-w-full overflow-x-auto rounded-xl border border-border">
                <table className="w-full min-w-[640px] text-sm">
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

            <div className="my-8 max-w-4xl">
              <TableOfContents items={toc} variant="mobile" />
            </div>
          </>
        )}

        {!isRoundup && toc.length > 0 && (
          <div className="my-8 max-w-4xl">
            <TableOfContents items={toc} variant="mobile" />
          </div>
        )}

        {/* 7. 2-Column Editorial Grid */}
        <div className="mt-8 grid min-w-0 gap-10 lg:grid-cols-[minmax(0,1fr)_280px]">
          <div className="min-w-0">
            <InlineArticleBody html={runtimeHtml} postId={post.id} />

            {isRoundup && (
              <section aria-label="Our picks in detail" className="my-10 max-w-[72ch]">
                <h2 className="mb-4 font-serif text-2xl font-bold text-foreground">
                  Our Picks in Detail
                </h2>
                <div className="space-y-6">
                  {resolvedProducts.map((prod, idx) => (
                    <PickCard
                      key={`${prod.asin}-${idx}`}
                      prod={prod}
                      postId={post.id}
                      id={`pick-${idx + 1}`}
                      badgeFallback={`Pick #${idx + 1}`}
                      heading={`${idx + 1}. ${prod.name}`}
                    />
                  ))}
                </div>
              </section>
            )}

            {/* Review: full specs, hero card, alternatives */}
            {isReview && topPick && (
              <>
                <SpecTable prod={topPick} />
                <section aria-label="Review details" className="my-10 max-w-[72ch]">
                  <PickCard
                    prod={topPick}
                    postId={post.id}
                    badgeFallback="Reviewed"
                    heading={topPick.name}
                  />
                </section>
                {resolvedProducts.length > 1 && (
                  <AlternativesSection products={resolvedProducts.slice(1)} postId={post.id} />
                )}
              </>
            )}

            {/* Comparison: head-to-head, scorecard, which to buy, both cards */}
            {isComparison && verdict && (
              <>
                <HeadToHeadSection a={resolvedProducts[0]} b={resolvedProducts[1]} />
                <ScorecardSection a={resolvedProducts[0]} b={resolvedProducts[1]} />
                <WhichToBuySection a={resolvedProducts[0]} b={resolvedProducts[1]} postId={post.id} />
                <section aria-label="Both models in detail" className="my-10 max-w-[72ch]">
                  <h2 className="mb-4 font-serif text-2xl font-bold text-foreground">
                    Both Models in Detail
                  </h2>
                  <div className="space-y-6">
                    {resolvedProducts.map((prod, idx) => (
                      <PickCard
                        key={`${prod.asin}-${idx}`}
                        prod={prod}
                        postId={post.id}
                        badgeFallback={idx === 0 ? "Contender A" : "Contender B"}
                        heading={prod.name}
                      />
                    ))}
                  </div>
                </section>
              </>
            )}

            {/* How-To / troubleshooting steps */}
            {howToSteps.length > 0 && (post.postType === "howto" || isTroubleshooting) && (
              <HowToStepsSection steps={howToSteps} troubleshooting={isTroubleshooting} />
            )}

            {/* 8. Structured Comparison Table (empty spec columns hidden) */}
            {resolvedProducts.length > 1 && !isReview && !isComparison && (
              <section aria-label="Product comparison table" className="my-10 max-w-[72ch]">
                <h2 className="mb-4 font-serif text-2xl font-bold text-foreground">
                  At-a-Glance Comparison
                </h2>
                <ComparisonTable products={resolvedProducts} postId={post.id} />
              </section>
            )}

            {/* 9. Structured Pros & Cons (every pick that has them) */}
            {!isRoundup &&
              !isReview &&
              !isComparison &&
              !isTroubleshooting &&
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

            {finalPick && (
              <section aria-label="Final verdict" className="my-10 max-w-[72ch] rounded-xl border border-border border-l-4 border-l-primary bg-card p-6">
                <p className="text-xs font-bold uppercase tracking-wider text-primary">
                  {isComparison ? "Final Verdict · Our Winner" : isReview ? "Final Verdict" : "Final Verdict · Our #1 Pick"}
                </p>
                <div className="mt-3 grid items-start gap-5 sm:grid-cols-[220px_minmax(0,1fr)]">
                  {finalPick.imageUrl && (
                    <figure className="self-start overflow-hidden rounded-lg border border-border">
                      <div className="aspect-[16/10] w-full">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={finalPick.imageUrl} alt={finalPick.imageAlt || finalPick.name} loading="lazy" decoding="async" className="h-full w-full object-cover" />
                      </div>
                    </figure>
                  )}
                  <div>
                    <h2 className="font-serif text-xl font-bold text-foreground">{finalPick.name}</h2>
                    {finalPick.bestFor && (
                      <p className="mt-1 text-sm text-muted-foreground">
                        <span className="font-semibold text-foreground">Best for:</span> {finalPick.bestFor}
                      </p>
                    )}
                    {(finalPick.whyRecommend || post.verdictSummary) && (
                      <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                        {finalPick.whyRecommend || post.verdictSummary}
                      </p>
                    )}
                    <AmazonButton href={finalPick.resolvedUrl} asin={finalPick.asin} postId={post.id} placement="final" className="mt-4" />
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
                  "Sweep Pick researches robot vacuums and smart cleaning gear spec-first — navigation, obstacle avoidance, suction, dock functions, and maintenance — so you can choose for your floors, pets, and home size without marketing hype."}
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
          <aside className="hidden min-w-0 lg:block">
            <div className="space-y-6 lg:sticky lg:top-24 lg:max-h-[calc(100vh-7rem)] lg:overflow-y-auto lg:pr-1">
              <TableOfContents items={toc} variant="desktop" />

              {popularPosts.length > 0 && (
                <section aria-label="Popular posts" className="rounded-xl border border-border bg-card p-5">
                  <h2 className="border-b-2 border-foreground pb-2 text-xs font-bold uppercase tracking-wider text-foreground">
                    Popular Posts
                  </h2>
                  <ol className="mt-4 space-y-5">
                    {popularPosts.slice(0, 5).map(({ post: pop, categoryName }, idx) => {
                      const href = buildPostPath({ routePrefix: pop.routePrefix, slug: pop.slug });
                      const serial = String(idx + 1).padStart(2, "0");
                      return (
                        <li key={pop.id}>
                          <Link href={href} className="group block">
                            <span className="relative block aspect-[16/10] overflow-hidden rounded-lg border border-border bg-secondary">
                              {pop.featuredImageUrl ? (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img src={pop.featuredImageUrl} alt={pop.featuredImageAlt || pop.title} loading="lazy" decoding="async" className="h-full w-full object-cover" />
                              ) : null}
                              <span className="absolute left-2.5 top-2.5 rounded-md bg-primary px-2 py-0.5 text-xs font-extrabold text-primary-foreground">
                                {serial}
                              </span>
                            </span>
                            {categoryName && (
                              <span className="mt-2.5 block text-[11px] font-bold uppercase tracking-wider text-primary">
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
                    })}
                  </ol>
                </section>
              )}

              {browseCategories.some((c) => c.postCount > 0) && (
                <section aria-label="Browse categories" className="rounded-xl border border-border bg-card p-5">
                  <h2 className="border-b-2 border-foreground pb-2 text-xs font-bold uppercase tracking-wider text-foreground">
                    Browse Categories
                  </h2>
                  <ul className="mt-4 space-y-2">
                    {browseCategories.filter((c) => c.postCount > 0).map(({ category, postCount }) => (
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

              {sidebarPick && (
                <div className="rounded-xl border border-border bg-card p-5">
                  <p className="text-xs font-bold uppercase tracking-wider text-primary">
                    {sidebarPick.badge || "Our #1 Pick"}
                  </p>
                  <h3 className="mt-1.5 font-serif text-lg font-bold text-foreground">
                    {sidebarPick.name}
                  </h3>
                  {sidebarPick.imageUrl && (
                    <div className="mt-3 aspect-[16/10] overflow-hidden rounded-md border border-border bg-secondary">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={sidebarPick.imageUrl}
                        alt={sidebarPick.imageAlt || sidebarPick.name}
                        loading="lazy"
                        decoding="async"
                        className="h-full w-full object-cover"
                      />
                    </div>
                  )}
                  {(sidebarPick.editorialScore ?? sidebarPick.rating) && (
                    <p className="mt-1 font-mono text-xs text-muted-foreground tabular-nums">
                      Sweep Pick Score: {(sidebarPick.editorialScore ?? sidebarPick.rating)?.toFixed(1)} / 5.0
                    </p>
                  )}
                  <VacuumSpecList prod={sidebarPick} />
                  <AmazonButton
                    href={sidebarPick.resolvedUrl}
                    asin={sidebarPick.asin}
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

      {stickyPick && (
        <StickyMobileCTA
          productName={stickyPick.name}
          amazonHref={stickyPick.resolvedUrl}
          asin={stickyPick.asin}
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
  if (prod.floorTypes?.length)
    rows.push(["Floor types", prod.floorTypes.map((f) => f.replace(/-/g, " ")).join(", ")]);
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
      label: "Sweep Pick Score",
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
      <table className="abw-table min-w-[640px]">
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

/** Small verdict-grid product card (roundup top 3 / review hero / comparison pair). */
function VerdictProductCard({
  prod,
  postId,
  badgeFallback,
  highlight = false,
}: {
  prod: ResolvedProduct;
  postId: number;
  badgeFallback: string;
  highlight?: boolean;
}) {
  const score = editorialScoreOf(prod);
  return (
    <div
      className={`flex min-w-0 flex-col justify-between rounded-lg border bg-background p-4 ${highlight ? "border-primary ring-1 ring-primary" : "border-border"
        }`}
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
          {prod.badge || badgeFallback}
        </span>
        <h2 className="mt-2 font-serif text-lg font-bold leading-snug text-foreground">
          {prod.name}
        </h2>
        {score !== null && (
          <p className="mt-1 font-mono text-xs text-muted-foreground tabular-nums">
            Sweep Pick Score: {score.toFixed(1)} / 5.0
          </p>
        )}
        <SpecChips prod={prod} />
        {prod.bestFor && (
          <p className="mt-2 text-xs text-muted-foreground">
            <span className="font-semibold text-foreground">Best for:</span> {prod.bestFor}
          </p>
        )}
      </div>
      <div className="mt-4">
        <AmazonButton
          href={prod.resolvedUrl}
          asin={prod.asin}
          postId={postId}
          placement="verdict"
          className="w-full whitespace-nowrap px-3 text-[13px] sm:px-5 sm:text-sm"
        />
      </div>
    </div>
  );
}

/**
 * Per-pick card shared by roundup / review / comparison: full-width 16:9
 * image with overlay View on Amazon bottom-right, Best for, Key Features,
 * What We Like | Trade-Offs, Why We Recommend.
 */
function PickCard({
  prod,
  postId,
  id,
  badgeFallback,
  heading,
}: {
  prod: ResolvedProduct;
  postId: number;
  id?: string;
  badgeFallback: string;
  heading: string;
}) {
  return (
    <article
      id={id}
      className="scroll-mt-24 rounded-xl border border-border bg-card p-5"
    >
      <span className="inline-block rounded bg-accent px-2 py-0.5 text-[11px] font-bold text-accent-foreground">
        {prod.badge || badgeFallback}
      </span>
      <h3 className="mt-2 font-serif text-xl font-bold leading-snug text-foreground">
        {heading}
      </h3>
      {prod.imageUrl ? (
        <figure className="relative mt-4 overflow-hidden rounded-lg border border-border bg-secondary">
          <div className="aspect-[16/9] w-full">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={prod.imageUrl}
              alt={prod.imageAlt || prod.name}
              loading="lazy"
              decoding="async"
              className="h-full w-full object-cover"
            />
          </div>
          <AmazonButton
            href={prod.resolvedUrl}
            asin={prod.asin}
            postId={postId}
            placement="inline"
            className="absolute bottom-3 right-3 min-h-[40px] px-3.5 py-2 text-xs shadow-lg sm:min-h-[46px] sm:px-5 sm:py-2.5 sm:text-sm"
          />
        </figure>
      ) : (
        <AmazonButton
          href={prod.resolvedUrl}
          asin={prod.asin}
          postId={postId}
          placement="inline"
          className="mt-4"
        />
      )}
      <SpecChips prod={prod} />
      {prod.bestFor && (
        <p className="mt-4 text-sm text-muted-foreground">
          <span className="font-semibold text-foreground">Best for:</span> {prod.bestFor}
        </p>
      )}
      {(prod.keyFeatures?.length ?? 0) > 0 && (
        <>
          <h4 className="mt-4 font-sans text-sm font-bold uppercase tracking-wide text-foreground">
            Key Features
          </h4>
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
  );
}

/** Review Key Takeaways: structured from verdictSummary / bestFor / first con. */
function KeyTakeawaysBox({
  verdictSummary,
  hero,
  alternatives,
}: {
  verdictSummary?: string | null;
  hero: ResolvedProduct;
  alternatives: ResolvedProduct[];
}) {
  const items: Array<[string, string]> = [];
  if (verdictSummary) items.push(["Verdict", verdictSummary]);
  if (hero.bestFor) items.push(["Best for", hero.bestFor]);
  if (hero.cons?.[0]) items.push(["Main trade-off", hero.cons[0]]);
  if (alternatives.length > 0)
    items.push(["Also consider", alternatives.map((p) => p.name).join(" · ")]);
  if (items.length === 0) return null;
  return (
    <section
      aria-label="Key takeaways"
      className="my-8 max-w-4xl rounded-xl border border-border bg-card p-6"
    >
      <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-primary">
        <ListChecks className="h-4 w-4" />
        <span>Key Takeaways</span>
      </div>
      <ul className="mt-3 space-y-2 text-sm">
        {items.map(([label, text]) => (
          <li key={label} className="flex items-start gap-2">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
            <span>
              <span className="font-semibold text-foreground">{label}:</span>{" "}
              <span className="text-muted-foreground">{text}</span>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Full spec table in the main column (mobile included); empty rows hidden. */
function SpecTable({ prod }: { prod: ResolvedProduct }) {
  const rows = productSpecRows(prod);
  if (rows.length === 0) return null;
  return (
    <section aria-label="Full specifications" className="my-10 max-w-[72ch]">
      <h2 className="mb-4 font-serif text-2xl font-bold text-foreground">
        {prod.name}: Full Specs
      </h2>
      <div className="relative max-w-full overflow-x-auto rounded-xl border border-border">
        <table className="w-full min-w-[480px] text-sm">
          <tbody>
            {rows.map(([label, value]) => (
              <tr key={label} className="border-t border-border first:border-t-0">
                <th className="w-44 bg-secondary p-3 text-left font-semibold text-foreground">
                  {label}
                </th>
                <td className="p-3 text-muted-foreground">{value}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-2 text-xs text-muted-foreground">
        Manufacturer-stated specifications; claimed suction and runtime do not always
        match real-world results.
      </p>
    </section>
  );
}

/** Review alternatives: smaller labelled cards, distinct from the hero. */
function AlternativesSection({
  products,
  postId,
}: {
  products: ResolvedProduct[];
  postId: number;
}) {
  return (
    <section aria-label="Alternatives to consider" className="my-10 max-w-[72ch]">
      <h2 className="mb-4 font-serif text-2xl font-bold text-foreground">
        Alternatives to Consider
      </h2>
      <div className="grid gap-4 sm:grid-cols-2">
        {products.map((prod, idx) => (
          <VerdictProductCard
            key={`${prod.asin}-${idx}`}
            prod={prod}
            postId={postId}
            badgeFallback={idx === 0 ? "Alternative" : `Alternative #${idx + 1}`}
          />
        ))}
      </div>
    </section>
  );
}

/** Comparison head-to-head table; better number highlighted, claimed specs labelled. */
function HeadToHeadSection({ a, b }: { a: ResolvedProduct; b: ResolvedProduct }) {
  const rows = headToHeadRows(a, b);
  if (rows.length === 0) return null;
  const products = [a, b];
  return (
    <section aria-label="Head-to-head specifications" className="my-10 max-w-[72ch]">
      <h2 className="mb-4 font-serif text-2xl font-bold text-foreground">
        Head-to-Head Specs
      </h2>
      <div className="relative max-w-full overflow-x-auto rounded-xl border border-border">
        <table className="w-full min-w-[640px] text-sm">
          <thead>
            <tr className="bg-secondary text-left">
              <th className="p-3 font-semibold">Specification</th>
              {products.map((prod) => (
                <th key={prod.asin} className="p-3 font-semibold">
                  {prod.name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.label} className="border-t border-border align-top">
                <th className="p-3 text-left font-semibold text-foreground">{row.label}</th>
                {row.values.map((value, idx) => (
                  <td
                    key={idx}
                    className={`p-3 ${row.betterIndex === idx
                        ? "bg-accent font-semibold text-accent-foreground"
                        : "text-muted-foreground"
                      }`}
                  >
                    {value ?? "—"}
                    {row.betterIndex === idx && <span className="sr-only"> (better)</span>}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-2 text-xs text-muted-foreground">
        Manufacturer-stated (claimed) specifications. Highlighted cells are the
        objectively better number; claimed suction is never highlighted because it
        does not predict cleaning performance.
      </p>
    </section>
  );
}

/** Category scorecard derived from structured fields; ties show no winner. */
function ScorecardSection({ a, b }: { a: ResolvedProduct; b: ResolvedProduct }) {
  const rows = categoryScorecard(a, b);
  if (rows.length === 0) return null;
  const products = [a, b];
  return (
    <section aria-label="Category scorecard" className="my-10 max-w-[72ch]">
      <h2 className="mb-4 font-serif text-2xl font-bold text-foreground">
        Category Scorecard
      </h2>
      <div className="space-y-3">
        {rows.map((row) => (
          <div key={row.category} className="rounded-lg border border-border bg-card p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-sans text-sm font-bold uppercase tracking-wide text-foreground">
                {row.category}
              </h3>
              <span className="rounded bg-accent px-2 py-0.5 text-[11px] font-bold text-accent-foreground">
                {row.winnerIndex !== null
                  ? `Winner: ${products[row.winnerIndex].name}`
                  : "Tie / not enough data"}
              </span>
            </div>
            <p className="mt-1.5 text-sm text-muted-foreground">{row.detail}</p>
          </div>
        ))}
      </div>
      <p className="mt-2 text-xs text-muted-foreground">
        Derived from manufacturer-stated specs, not hands-on testing.
      </p>
    </section>
  );
}

/** Which One Should You Buy, from each product's bestFor. */
function WhichToBuySection({
  a,
  b,
  postId,
}: {
  a: ResolvedProduct;
  b: ResolvedProduct;
  postId: number;
}) {
  const options = [a, b].filter((p) => p.bestFor);
  if (options.length === 0) return null;
  return (
    <section
      aria-label="Which one should you buy"
      className="my-10 max-w-[72ch] rounded-xl border border-border bg-card p-6"
    >
      <h2 className="font-serif text-2xl font-bold text-foreground">
        Which One Should You Buy?
      </h2>
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        {options.map((prod) => (
          <div key={prod.asin} className="rounded-lg border border-border bg-background p-4">
            <h3 className="font-serif text-lg font-bold text-foreground">
              Buy the {prod.name} if…
            </h3>
            <p className="mt-1 text-sm text-muted-foreground">
              You want the best fit for {prod.bestFor}.
            </p>
            <AmazonButton
              href={prod.resolvedUrl}
              asin={prod.asin}
              postId={postId}
              placement="verdict"
              className="mt-3 w-full whitespace-nowrap px-3 text-[13px] sm:px-5 sm:text-sm"
            />
          </div>
        ))}
      </div>
    </section>
  );
}

/** Numbered structured steps (how-to / troubleshooting fix steps). */
function HowToStepsSection({
  steps,
  troubleshooting,
}: {
  steps: HowToStep[];
  troubleshooting: boolean;
}) {
  return (
    <section aria-label="Step by step" className="my-10 max-w-[72ch]">
      <h2 className="mb-4 font-serif text-2xl font-bold text-foreground">
        {troubleshooting ? "Fix It Step by Step" : "Step by Step"}
      </h2>
      <ol className="space-y-4">
        {steps.map((step, idx) => (
          <li key={idx} className="flex gap-4 rounded-xl border border-border bg-card p-5">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary text-sm font-extrabold text-primary-foreground">
              {idx + 1}
            </span>
            <div className="min-w-0">
              <h3 className="font-serif text-lg font-bold text-foreground">{step.name}</h3>
              <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{step.text}</p>
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}
