import type { PostType, RoutePrefix } from "./constants";
import { SITE_DEFAULTS } from "./constants";
import { buildPostUrl } from "./routes";
import type { FaqItem } from "./post-processor";

export interface SchemaProductItem {
  asin: string;
  asinUk?: string | null;
  asinCa?: string | null;
  name: string;
  badge?: string | null;
  /** Sweep Pick editorial score — never an Amazon star rating. */
  rating?: number | null;
  editorialScore?: number | null;
  imageUrl?: string | null;
  imageAlt?: string | null;
  affiliateUrl?: string | null;
  pros?: string[];
  cons?: string[];
  brand?: string | null;
  model?: string | null;
  suctionPa?: number | null;
  navigationType?: string | null;
  obstacleAvoidance?: string | null;
  mopType?: string | null;
  dockFunctions?: string[];
  batteryMinutes?: number | null;
  dustbinMl?: number | null;
  waterTankMl?: number | null;
  heightCm?: number | null;
  noiseDb?: number | null;
  floorTypes?: string[];
  petHairSuitability?: string | null;
  appVoiceSupport?: string | null;
  bestFor?: string | null;
  keyFeatures?: string[];
  whyRecommend?: string | null;
  specs?: Record<string, string>;
}

export interface SchemaPostInput {
  title: string;
  slug: string;
  postType: PostType;
  routePrefix: RoutePrefix;
  excerpt?: string | null;
  seoDescription?: string | null;
  featuredImageUrl?: string | null;
  youtubeVideoId?: string | null;
  publishedAt?: number | null;
  updatedAt: number;
  rating?: number | null;
  authorName?: string | null;
  products?: SchemaProductItem[];
  faqs?: FaqItem[];
  howToSteps?: Array<{ name: string; text: string }>;
}

export interface SchemaSiteInput {
  siteName: string;
  siteUrl: string;
  logoUrl?: string | null;
  youtubeChannelUrl?: string | null;
  authorName?: string | null;
}

export interface BreadcrumbItem {
  name: string;
  url: string;
}

export function buildOrganizationSchema(site: SchemaSiteInput): Record<string, unknown> {
  const baseUrl = site.siteUrl.replace(/\/+$/, "");
  return {
    "@type": "Organization",
    "@id": `${baseUrl}/#organization`,
    name: site.siteName,
    url: baseUrl,
    ...(site.logoUrl ? { logo: { "@type": "ImageObject", url: site.logoUrl } } : {}),
    ...(site.youtubeChannelUrl ? { sameAs: [site.youtubeChannelUrl] } : {}),
  };
}

export function buildWebsiteSchema(site: SchemaSiteInput): Record<string, unknown> {
  const baseUrl = site.siteUrl.replace(/\/+$/, "");
  return {
    "@type": "WebSite",
    "@id": `${baseUrl}/#website`,
    url: baseUrl,
    name: site.siteName,
    publisher: { "@id": `${baseUrl}/#organization` },
    potentialAction: {
      "@type": "SearchAction",
      target: `${baseUrl}/search?q={search_term_string}`,
      "query-input": "required name=search_term_string",
    },
  };
}

export function buildPersonSchema(
  authorName: string,
  site: SchemaSiteInput
): Record<string, unknown> {
  const baseUrl = site.siteUrl.replace(/\/+$/, "");
  return {
    "@type": "Person",
    "@id": `${baseUrl}/about#author`,
    name: authorName,
    url: `${baseUrl}/about`,
    ...(site.youtubeChannelUrl ? { sameAs: [site.youtubeChannelUrl] } : {}),
  };
}

export function buildBreadcrumbSchema(items: BreadcrumbItem[]): Record<string, unknown> {
  return {
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, idx) => ({
      "@type": "ListItem",
      position: idx + 1,
      name: item.name,
      item: item.url,
    })),
  };
}

export function buildFaqSchema(faqs: FaqItem[]): Record<string, unknown> | null {
  const valid = faqs.filter((f) => f.question?.trim() && f.answer?.trim());
  if (valid.length === 0) return null;

  return {
    "@type": "FAQPage",
    mainEntity: valid.map((f) => ({
      "@type": "Question",
      name: f.question.trim(),
      acceptedAnswer: {
        "@type": "Answer",
        text: f.answer.trim(),
      },
    })),
  };
}

export function buildVideoSchema(
  post: SchemaPostInput,
  postUrl: string
): Record<string, unknown> | null {
  const videoId = post.youtubeVideoId?.trim();
  if (!videoId) return null;

  const uploadDate = new Date((post.publishedAt || post.updatedAt) * 1000).toISOString();
  return {
    "@type": "VideoObject",
    "@id": `${postUrl}#video`,
    name: post.title,
    description: post.seoDescription || post.excerpt || post.title,
    thumbnailUrl: [`https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`],
    uploadDate,
    embedUrl: `https://www.youtube-nocookie.com/embed/${videoId}`,
  };
}

export function buildPostJsonLdGraph(
  post: SchemaPostInput,
  site: SchemaSiteInput = {
    siteName: SITE_DEFAULTS.siteName,
    siteUrl: SITE_DEFAULTS.defaultUrl,
  },
  breadcrumbs: BreadcrumbItem[] = []
): Record<string, unknown> {
  const baseUrl = site.siteUrl.replace(/\/+$/, "");
  const postUrl = buildPostUrl(
    { routePrefix: post.routePrefix, slug: post.slug },
    baseUrl
  );
  const authorName = post.authorName || site.authorName || SITE_DEFAULTS.defaultAuthor;
  const publishedIso = new Date((post.publishedAt || post.updatedAt) * 1000).toISOString();
  const modifiedIso = new Date(post.updatedAt * 1000).toISOString();

  const graph: Array<Record<string, unknown>> = [
    buildOrganizationSchema(site),
    buildWebsiteSchema(site),
    buildPersonSchema(authorName, site),
  ];

  if (breadcrumbs.length > 0) {
    graph.push(buildBreadcrumbSchema(breadcrumbs));
  }

  // Article node
  graph.push({
    "@type": "Article",
    "@id": `${postUrl}#article`,
    headline: post.title,
    description: post.seoDescription || post.excerpt || post.title,
    mainEntityOfPage: postUrl,
    datePublished: publishedIso,
    dateModified: modifiedIso,
    author: { "@id": `${baseUrl}/about#author` },
    publisher: { "@id": `${baseUrl}/#organization` },
    ...(post.featuredImageUrl ? { image: [post.featuredImageUrl] } : {}),
  });

  // Single Product Review node
  if (post.postType === "review") {
    const primaryProduct = post.products?.[0];
    const ratingVal = primaryProduct?.editorialScore ?? primaryProduct?.rating ?? post.rating;
    const productName = primaryProduct?.name || post.title;

    const reviewNode: Record<string, unknown> = {
      "@type": "Review",
      "@id": `${postUrl}#review`,
      author: { "@id": `${baseUrl}/about#author` },
      datePublished: publishedIso,
      ...(ratingVal
        ? {
            reviewRating: {
              "@type": "Rating",
              ratingValue: Number(ratingVal.toFixed(1)),
              bestRating: 5,
              worstRating: 1,
            },
          }
        : {}),
      ...(primaryProduct?.pros && primaryProduct.pros.length > 0
        ? {
            positiveNotes: {
              "@type": "ItemList",
              itemListElement: primaryProduct.pros.map((p, i) => ({
                "@type": "ListItem",
                position: i + 1,
                name: p,
              })),
            },
          }
        : {}),
      ...(primaryProduct?.cons && primaryProduct.cons.length > 0
        ? {
            negativeNotes: {
              "@type": "ItemList",
              itemListElement: primaryProduct.cons.map((c, i) => ({
                "@type": "ListItem",
                position: i + 1,
                name: c,
              })),
            },
          }
        : {}),
    };

    graph.push({
      "@type": "Product",
      "@id": `${postUrl}#product`,
      name: productName,
      ...(primaryProduct?.asin ? { sku: primaryProduct.asin } : {}),
      ...(primaryProduct?.brand
        ? { brand: { "@type": "Brand", name: primaryProduct.brand } }
        : {}),
      ...(primaryProduct?.imageUrl || post.featuredImageUrl
        ? { image: [primaryProduct?.imageUrl || post.featuredImageUrl] }
        : {}),
      review: reviewNode,
    });
  }

  // Roundup / Comparison ItemList node
  if (
    (post.postType === "roundup" || post.postType === "comparison") &&
    post.products &&
    post.products.length > 0
  ) {
    graph.push({
      "@type": "ItemList",
      "@id": `${postUrl}#itemlist`,
      name: post.title,
      numberOfItems: post.products.length,
      itemListElement: post.products.map((prod, idx) => ({
        "@type": "ListItem",
        position: idx + 1,
        name: prod.name,
        ...(prod.affiliateUrl ? { url: prod.affiliateUrl } : {}),
      })),
    });
  }

  // HowTo node
  if (post.postType === "howto" && post.howToSteps && post.howToSteps.length > 0) {
    graph.push({
      "@type": "HowTo",
      "@id": `${postUrl}#howto`,
      name: post.title,
      description: post.seoDescription || post.excerpt || post.title,
      step: post.howToSteps.map((s, idx) => ({
        "@type": "HowToStep",
        position: idx + 1,
        name: s.name,
        text: s.text,
      })),
    });
  }

  // QAPage node for qa posts (first FAQ is the main question); FAQPage otherwise
  if (post.postType === "qa" && post.faqs && post.faqs.length > 0) {
    const main = post.faqs.find((f) => f.question?.trim() && f.answer?.trim());
    if (main) {
      graph.push({
        "@type": "QAPage",
        "@id": `${postUrl}#qapage`,
        mainEntity: {
          "@type": "Question",
          name: main.question.trim(),
          text: main.question.trim(),
          answerCount: 1,
          acceptedAnswer: {
            "@type": "Answer",
            text: main.answer.trim(),
            url: postUrl,
            author: { "@id": `${baseUrl}/about#author` },
          },
        },
      });
    }
  } else if (post.faqs && post.faqs.length > 0) {
    const faqNode = buildFaqSchema(post.faqs);
    if (faqNode) graph.push(faqNode);
  }

  // VideoObject node
  const videoNode = buildVideoSchema(post, postUrl);
  if (videoNode) graph.push(videoNode);

  return {
    "@context": "https://schema.org",
    "@graph": graph,
  };
}

