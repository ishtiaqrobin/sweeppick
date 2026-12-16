import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronRight } from "lucide-react";
import { PostCard } from "@/components/public/post-card";
import { createDb, getCloudflareEnv } from "@/db";
import { getCategoryBySlug } from "@/db/queries/categories";
import { listPublicPostsByCategorySlug } from "@/db/queries/posts";
import { SITE_DEFAULTS } from "@/lib/constants";
import { buildCategoryUrl } from "@/lib/routes";
import { withBrandSuffix } from "@/lib/seo";

export const revalidate = 3600;

// ISR: no slugs are known at build time (content lives in D1); pages are
// generated on first request, cached in R2, and revalidated hourly or
// on-demand when an admin publishes/edits.
export function generateStaticParams(): Array<{ slug: string }> {
  return [];
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  try {
    const env = await getCloudflareEnv();
    const db = createDb(env.DB);
    const cat = await getCategoryBySlug(db, slug);
    if (!cat) return { title: "Category Not Found" };
    const siteUrl = env.NEXT_PUBLIC_SITE_URL || SITE_DEFAULTS.defaultUrl;
    const canonical = buildCategoryUrl(cat.slug, siteUrl);

    return {
      title: {
        absolute: withBrandSuffix(
          cat.seoTitle || `${cat.name} Reviews & Buying Guides`,
          SITE_DEFAULTS.siteName,
          65
        ),
      },
      description:
        cat.seoDescription ||
        cat.description ||
        `Independent spec-verified reviews, comparisons, and buying guides for ${cat.name}.`,
      alternates: { canonical },
    };
  } catch {
    return { title: SITE_DEFAULTS.siteName };
  }
}

export default async function CategoryHubPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const env = await getCloudflareEnv();
  const db = createDb(env.DB);
  const category = await getCategoryBySlug(db, slug);

  if (!category) {
    notFound();
  }

  const posts = await listPublicPostsByCategorySlug(db, category.slug, 36);
  const pillarRoundups = posts.filter((p) => p.routePrefix === "best");
  const supportingArticles = posts.filter((p) => p.routePrefix !== "best");

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <nav aria-label="Breadcrumb" className="mb-4 flex items-center gap-1.5 text-xs text-muted-foreground">
        <Link href="/" className="hover:text-primary">
          Home
        </Link>
        <ChevronRight className="h-3.5 w-3.5" />
        <span className="font-medium text-foreground">{category.name}</span>
      </nav>

      <header className="max-w-3xl border-b border-border pb-8">
        <p className="text-xs font-bold uppercase tracking-wider text-primary">
          Vacuum Category
        </p>
        <h1 className="mt-1 font-serif text-3xl font-bold text-foreground sm:text-4xl">
          {category.name}
        </h1>
        {category.description && (
          <p className="mt-3 text-base leading-relaxed text-muted-foreground">
            {category.description}
          </p>
        )}
      </header>

      {pillarRoundups.length > 0 && (
        <section className="mt-10">
          <h2 className="mb-5 font-serif text-2xl font-bold text-foreground">
            Best {category.name} Roundups
          </h2>
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {pillarRoundups.map((post) => (
              <PostCard key={post.id} post={post} />
            ))}
          </div>
        </section>
      )}

      <section className="mt-12">
        <h2 className="mb-5 font-serif text-2xl font-bold text-foreground">
          {pillarRoundups.length > 0 ? "Reviews, Comparisons & Guides" : "All Articles"}
        </h2>
        {supportingArticles.length > 0 ? (
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {supportingArticles.map((post) => (
              <PostCard key={post.id} post={post} />
            ))}
          </div>
        ) : pillarRoundups.length === 0 ? (
          <p className="rounded-lg border border-dashed border-border bg-card p-8 text-sm text-muted-foreground">
            New {category.name.toLowerCase()} guides are in research — check back soon.
          </p>
        ) : null}
      </section>
    </div>
  );
}

