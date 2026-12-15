import { createDb, getCloudflareEnv } from "@/db";
import { listCategories } from "@/db/queries/categories";
import { listPublicPosts } from "@/db/queries/posts";
import { DEFAULT_CATEGORIES, SITE_DEFAULTS } from "@/lib/constants";
import { buildCategoryUrl, buildPostUrl } from "@/lib/routes";

// llms.txt: a plain-text map of the site for AI assistants and crawlers.
export const dynamic = "force-dynamic";

export async function GET(): Promise<Response> {
  let siteUrl: string = SITE_DEFAULTS.defaultUrl;
  let categoryLines: string[] = DEFAULT_CATEGORIES.map(
    (cat) => `- [${cat.name}](${buildCategoryUrl(cat.slug, siteUrl)}): ${cat.description}`
  );
  let postLines: string[] = [];

  try {
    const env = await getCloudflareEnv();
    siteUrl = env.NEXT_PUBLIC_SITE_URL || siteUrl;
    const db = createDb(env.DB);
    const [categories, posts] = await Promise.all([
      listCategories(db),
      listPublicPosts(db, { limit: 100 }),
    ]);
    if (categories.length > 0) {
      categoryLines = categories.map(
        (cat) =>
          `- [${cat.name}](${buildCategoryUrl(cat.slug, siteUrl)})${cat.description ? `: ${cat.description}` : ""}`
      );
    }
    postLines = posts.map(
      (post) =>
        `- [${post.title}](${buildPostUrl({ routePrefix: post.routePrefix, slug: post.slug }, siteUrl)})${post.excerpt ? `: ${post.excerpt}` : ""}`
    );
  } catch {
    // Static fallback below still describes the site accurately.
  }

  const base = siteUrl.replace(/\/+$/, "");
  const body = [
    `# ${SITE_DEFAULTS.siteName}`,
    "",
    `> ${SITE_DEFAULTS.tagline}. Independent, spec-verified robot vacuum and smart cleaning reviews, comparisons, guides, and troubleshooting for the US, Canada, and UK. Sweep Pick scores are editorial scores, not Amazon ratings; no prices or deals are shown.`,
    "",
    "## Key pages",
    `- [About](${base}/about)`,
    `- [How We Research](${base}/how-we-research)`,
    `- [Editorial Policy](${base}/editorial-policy)`,
    `- [Affiliate Disclosure](${base}/affiliate-disclosure)`,
    `- [Contact](${base}/contact)`,
    "",
    "## Categories",
    ...categoryLines,
    "",
    "## Articles",
    ...(postLines.length > 0 ? postLines : ["- No articles published yet."]),
    "",
  ].join("\n");

  return new Response(body, {
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
}
