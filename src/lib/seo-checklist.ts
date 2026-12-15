/**
 * Lightweight pre-publish SEO checklist (RankMath-lite, no score).
 * Pure function over editor form state — runs entirely client-side.
 */
export interface SeoChecklistInput {
  title: string;
  seoTitle: string;
  seoDescription: string;
  slug: string;
  focusKeyword: string;
  contentHtml: string;
  featuredImageUrl: string;
  featuredImageAlt: string;
  faqCount: number;
  postType: string;
}

export interface SeoCheck {
  id: string;
  label: string;
  pass: boolean;
  hint: string;
}

function stripHtml(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/\s+/g, " ")
    .trim();
}

function normalize(text: string): string {
  return text.toLowerCase().replace(/[-_]+/g, " ").replace(/\s+/g, " ").trim();
}

export function buildSeoChecklist(input: SeoChecklistInput): SeoCheck[] {
  const keyword = normalize(input.focusKeyword);
  const hasKeyword = keyword.length >= 3;
  const text = stripHtml(input.contentHtml);
  const words = text ? text.split(/\s+/).filter(Boolean) : [];
  const intro = normalize(words.slice(0, 100).join(" "));
  const h2s = [...input.contentHtml.matchAll(/<h2[^>]*>([\s\S]*?)<\/h2>/gi)].map((m) =>
    normalize(stripHtml(m[1]))
  );
  const hrefs = [...input.contentHtml.matchAll(/href\s*=\s*["']([^"']+)["']/gi)].map(
    (m) => m[1]
  );
  const internalLinks = hrefs.filter(
    (h) => h.startsWith("/") && !h.startsWith("//")
  ).length;
  const externalLinks = hrefs.filter((h) => /^https?:\/\//i.test(h)).length;
  const seoTitle = (input.seoTitle || input.title).trim();
  const needsFaq = ["roundup", "review", "buying_guide", "comparison"].includes(
    input.postType
  );
  const wordTarget = ["roundup", "buying_guide", "review"].includes(input.postType)
    ? 600
    : 300;

  const kw = (label: string, pass: boolean, hint: string): SeoCheck => ({
    id: label,
    label,
    pass: hasKeyword && pass,
    hint: hasKeyword ? hint : "Set a focus keyword first.",
  });

  return [
    kw(
      "Keyword in title",
      normalize(seoTitle).includes(keyword),
      "Add the focus keyword to the SEO title / H1."
    ),
    kw(
      "Keyword in slug",
      normalize(input.slug).includes(keyword),
      "Include the focus keyword in the URL slug."
    ),
    kw(
      "Keyword in intro",
      intro.includes(keyword),
      "Mention the focus keyword in the first ~100 words."
    ),
    kw(
      "Keyword in an H2",
      h2s.some((h) => h.includes(keyword)),
      "Use the focus keyword (or close variant) in one H2."
    ),
    {
      id: "seo-title-length",
      label: `SEO title length (${seoTitle.length}/60)`,
      pass: seoTitle.length >= 20 && seoTitle.length <= 60,
      hint: "Aim for 20–60 characters.",
    },
    {
      id: "meta-length",
      label: `Meta description (${input.seoDescription.trim().length}/155)`,
      pass:
        input.seoDescription.trim().length >= 80 &&
        input.seoDescription.trim().length <= 155,
      hint: "Aim for 80–155 characters with a clear benefit.",
    },
    {
      id: "featured-image",
      label: "Featured image + alt text",
      pass: Boolean(input.featuredImageUrl.trim() && input.featuredImageAlt.trim()),
      hint: "Add a featured image and descriptive alt text.",
    },
    {
      id: "internal-links",
      label: `Internal links (${internalLinks})`,
      pass: internalLinks >= 1,
      hint: "Link to at least one related Sweep Pick post/category.",
    },
    {
      id: "external-links",
      label: `External links (${externalLinks})`,
      pass: externalLinks >= 1,
      hint: "Cite at least one external source (manufacturer/manual).",
    },
    ...(needsFaq
      ? [
          {
            id: "faq",
            label: `FAQ present (${input.faqCount})`,
            pass: input.faqCount >= 1,
            hint: "Add at least one FAQ for FAQPage schema.",
          } satisfies SeoCheck,
        ]
      : []),
    {
      id: "word-count",
      label: `Word count (${words.length}/${wordTarget}+)`,
      pass: words.length >= wordTarget,
      hint: `Aim for at least ${wordTarget} words for this post type.`,
    },
  ];
}
