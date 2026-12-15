import { SiteFooter } from "@/components/public/site-footer";
import { SiteHeader } from "@/components/public/site-header";
import { getDb, hasCloudflareDb } from "@/db";
import { listCategoriesWithPostCounts } from "@/db/queries/posts";
import { getSiteSettings } from "@/db/queries/settings";
import { DEFAULT_CATEGORIES, SITE_DEFAULTS } from "@/lib/constants";

export default async function PublicLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  let siteName: string = SITE_DEFAULTS.siteName;
  let tagline: string = SITE_DEFAULTS.tagline;
  let disclosureText: string = SITE_DEFAULTS.defaultDisclosure;
  let youtubeChannelUrl: string | null = null;
  let dbHasCategories = false;
  let categories: Awaited<ReturnType<typeof listCategoriesWithPostCounts>>[number]["category"][] = [];

  // During `next build`'s static prerender pass there is no D1 binding, so skip
  // database access entirely instead of logging a wall of SQLITE_ERROR noise.
  if (await hasCloudflareDb()) {
    try {
      const db = await getDb();
      // Load independently so a failure in one query cannot blank out the other.
      const [settingsResult, categoriesResult] = await Promise.allSettled([
        getSiteSettings(db),
        listCategoriesWithPostCounts(db),
      ]);

      if (settingsResult.status === "fulfilled" && settingsResult.value) {
        const settings = settingsResult.value;
        siteName = settings.siteName || SITE_DEFAULTS.siteName;
        tagline = settings.tagline || SITE_DEFAULTS.tagline;
        disclosureText = settings.disclosureText || SITE_DEFAULTS.defaultDisclosure;
        youtubeChannelUrl = settings.youtubeChannelUrl;
      } else if (settingsResult.status === "rejected") {
        console.error("[public-layout] settings query failed:", settingsResult.reason);
      }

      if (categoriesResult.status === "fulfilled") {
        // Header nav + footer only link categories that have published posts;
        // empty categories are thin pages. Pre-seed fallback below still
        // shows the taxonomy when the DB has no categories at all.
        dbHasCategories = categoriesResult.value.length > 0;
        categories = categoriesResult.value
          .filter((c) => c.postCount > 0)
          .map((c) => c.category);
      } else {
        console.error("[public-layout] categories query failed:", categoriesResult.reason);
      }
    } catch (err) {
      // Fallback cleanly when DB is initializing, but surface the reason in logs.
      console.error("[public-layout] failed to load site settings/categories:", err);
    }
  }

  // Pre-seed fallback so nav/footer render the vacuum taxonomy before the
  // first D1 seed; seeded rows take over as soon as they exist.
  if (categories.length === 0 && !dbHasCategories) {
    categories = DEFAULT_CATEGORIES.map((cat, idx) => ({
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
  }

  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader siteName={siteName} categories={categories} />
      <main className="flex-1">{children}</main>
      <SiteFooter
        siteName={siteName}
        tagline={tagline}
        disclosureText={disclosureText}
        youtubeChannelUrl={youtubeChannelUrl}
        categories={categories}
      />
    </div>
  );
}

