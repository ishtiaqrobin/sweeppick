import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { apiError, requireV1BearerAuth } from "@/lib/api-auth";
import { createProcessedPost } from "@/db/queries/posts";
import { SITE_DEFAULTS } from "@/lib/constants";
import { pingIndexNow } from "@/lib/indexnow";
import { buildPostPath, buildPostUrl } from "@/lib/routes";
import { createPostInputSchema } from "@/lib/validators";

function normalizeIncomingV1PostPayload(raw: Record<string, unknown>): Record<string, unknown> {
  const normalized = { ...raw };

  // Accept either `contentHtml` or `content` from writer scripts
  if (!normalized.contentHtml && typeof normalized.content === "string") {
    normalized.contentHtml = normalized.content;
  }

  // Accept JSON string or array for products / faqs
  if (!normalized.products && typeof normalized.productsJson === "string") {
    try {
      normalized.products = JSON.parse(normalized.productsJson);
    } catch {
      normalized.products = [];
    }
  }
  if (!normalized.faqs && typeof normalized.faqJson === "string") {
    try {
      normalized.faqs = JSON.parse(normalized.faqJson);
    } catch {
      normalized.faqs = [];
    }
  }
  if (!normalized.howToSteps && typeof normalized.howToStepsJson === "string") {
    try {
      normalized.howToSteps = JSON.parse(normalized.howToStepsJson);
    } catch {
      normalized.howToSteps = [];
    }
  }

  return normalized;
}

export async function POST(request: Request) {
  const auth = await requireV1BearerAuth(request);
  if (!auth.ok) return auth.response;

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return apiError("VALIDATION_ERROR", "Invalid JSON body.", 422);
  }

  if (!rawBody || typeof rawBody !== "object" || Array.isArray(rawBody)) {
    return apiError("VALIDATION_ERROR", "Payload must be a JSON object.", 422);
  }

  const normalized = normalizeIncomingV1PostPayload(rawBody as Record<string, unknown>);
  const parsed = createPostInputSchema.safeParse(normalized);
  if (!parsed.success) {
    return apiError(
      "VALIDATION_ERROR",
      "Post validation failed.",
      422,
      parsed.error.flatten()
    );
  }

  const post = await createProcessedPost(auth.db, {
    ...parsed.data,
    sourceSoftware: "sweeppick_writer",
  });

  const siteUrl = auth.env.NEXT_PUBLIC_SITE_URL || SITE_DEFAULTS.defaultUrl;
  const fullUrl = buildPostUrl(
    { routePrefix: post.routePrefix, slug: post.slug },
    siteUrl
  );

  if (post.status === "published") {
    const postPath = buildPostPath({ routePrefix: post.routePrefix, slug: post.slug });
    revalidatePath("/");
    revalidatePath(postPath);
    revalidatePath("/sitemap.xml");
    if (auth.env.INDEXNOW_KEY) {
      await pingIndexNow([fullUrl], {
        siteUrl,
        indexNowKey: auth.env.INDEXNOW_KEY,
      }, auth.db);
    }
  }

  return NextResponse.json(
    {
      id: post.id,
      slug: post.slug,
      routePrefix: post.routePrefix,
      status: post.status,
      url: fullUrl,
    },
    { status: 201 }
  );
}

