import type { Metadata } from "next";
import { buildIntentPostMetadata, renderIntentPostPage } from "@/lib/public-post-page";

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
  return buildIntentPostMetadata("troubleshooting", slug);
}

export default async function TroubleshootingPostPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  return renderIntentPostPage("troubleshooting", slug);
}
