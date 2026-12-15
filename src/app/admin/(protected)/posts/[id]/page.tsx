import { eq } from "drizzle-orm";
import { notFound } from "next/navigation";
import { PostEditorForm } from "@/components/admin/post-editor-form";
import { getDb } from "@/db";
import { listCategories } from "@/db/queries/categories";
import { categories, postCategories, posts } from "@/db/schema";
import type { FaqItem } from "@/lib/post-processor";
import type { SchemaProductItem } from "@/lib/schema-jsonld";
import { formatHowToStepsText, type HowToStep } from "@/lib/post-template";

export default async function AdminEditPostPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const postId = Number(id);
  if (!Number.isInteger(postId) || postId <= 0) {
    notFound();
  }

  const db = await getDb();
  const [post, allCategories, linkedCats] = await Promise.all([
    db.select().from(posts).where(eq(posts.id, postId)).get(),
    listCategories(db),
    db
      .select({ id: categories.id })
      .from(postCategories)
      .innerJoin(categories, eq(categories.id, postCategories.categoryId))
      .where(eq(postCategories.postId, postId)),
  ]);

  if (!post) {
    notFound();
  }

  let parsedProducts: SchemaProductItem[] = [];
  let parsedFaqs: FaqItem[] = [];
  let parsedSteps: HowToStep[] = [];
  try {
    if (post.productsJson) parsedProducts = JSON.parse(post.productsJson);
  } catch {
    parsedProducts = [];
  }
  try {
    if (post.faqJson) parsedFaqs = JSON.parse(post.faqJson);
  } catch {
    parsedFaqs = [];
  }
  try {
    if (post.howToStepsJson) parsedSteps = JSON.parse(post.howToStepsJson);
  } catch {
    parsedSteps = [];
  }

  return (
    <PostEditorForm
      availableCategories={allCategories}
      initialData={{
        id: post.id,
        title: post.title,
        slug: post.slug,
        postType: post.postType,
        status: post.status,
        publishedAt: post.publishedAt,
        excerpt: post.excerpt || "",
        contentHtml: post.contentHtml,
        categoryIds: linkedCats.map((c) => c.id),
        featuredImageUrl: post.featuredImageUrl || "",
        featuredImageAlt: post.featuredImageAlt || "",
        youtubeVideoId: post.youtubeVideoId || "",
        seoTitle: post.seoTitle || "",
        seoDescription: post.seoDescription || "",
        focusKeyword: post.focusKeyword || "",
        rating: post.rating ? String(post.rating) : "",
        verdictSummary: post.verdictSummary || "",
        canonicalUrl: post.canonicalUrl || "",
        noindex: Boolean(post.noindex),
        ogImageUrl: post.ogImageUrl || "",
        updatedAt: post.updatedAt,
        products: parsedProducts,
        faqs: parsedFaqs,
        howToStepsText: formatHowToStepsText(parsedSteps),
      }}
    />
  );
}

