import type { Metadata } from "next";
import { eq } from "drizzle-orm";
import { notFound } from "next/navigation";
import PublicLayout from "@/app/(public)/layout";
import { ArticleLayout } from "@/components/public/article-layout";
import { createDb, getCloudflareEnv } from "@/db";
import { getOrCreateSiteSettings } from "@/db/queries/settings";
import { posts } from "@/db/schema";
import { SITE_DEFAULTS } from "@/lib/constants";
import { verifyPreviewToken } from "@/lib/preview-token";

// Signed-token draft preview: renders exactly like the public page, always
// noindex, never cached. Token check is one HMAC — negligible CPU.
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Draft Preview",
  robots: { index: false, follow: false },
};

export default async function PreviewPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ token?: string }>;
}) {
  const { id } = await params;
  const { token } = await searchParams;
  const postId = Number(id);
  if (!Number.isInteger(postId) || postId <= 0) notFound();

  const env = await getCloudflareEnv();
  const valid = await verifyPreviewToken(token, postId, env.SESSION_SECRET ?? "");
  if (!valid) notFound();

  const db = createDb(env.DB);
  const post = await db.select().from(posts).where(eq(posts.id, postId)).get();
  if (!post) notFound();

  const settings = await getOrCreateSiteSettings(db);
  const siteUrl = env.NEXT_PUBLIC_SITE_URL || SITE_DEFAULTS.defaultUrl;

  return (
    <PublicLayout>
      <div className="bg-amber-100 px-4 py-2 text-center text-sm font-semibold text-amber-900 dark:bg-amber-900/40 dark:text-amber-100">
        Draft preview — status: {post.status.toUpperCase()} · not indexed · link
        expires in 7 days
      </div>
      <ArticleLayout
        post={post}
        settings={settings}
        primaryCategory={null}
        relatedPosts={[]}
        siteUrl={siteUrl}
      />
    </PublicLayout>
  );
}
