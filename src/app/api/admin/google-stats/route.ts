import { NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/api-auth";
import { getGoogleStats, GOOGLE_SETUP_STEPS } from "@/lib/google-stats";

/**
 * GA4 + Search Console stats (last 28 days), admin-only.
 * Cached in site_meta ~6h; ?refresh=1 forces a fresh API pull.
 * When the service-account secret is missing/invalid, returns
 * connected:false with setup steps — never fabricated numbers.
 */
export async function GET(request: Request) {
  const auth = await requireAdminApi(request);
  if (!auth.ok) return auth.response;

  const forceRefresh = new URL(request.url).searchParams.get("refresh") === "1";
  try {
    const stats = await getGoogleStats(auth.db, auth.env, { forceRefresh });
    return NextResponse.json({
      ...stats,
      setupSteps: stats.connected ? undefined : GOOGLE_SETUP_STEPS,
    });
  } catch (error) {
    return NextResponse.json({
      connected: false,
      error: error instanceof Error ? error.message : "Google stats request failed.",
      fetchedAt: null,
      ga: null,
      gsc: null,
      setupSteps: GOOGLE_SETUP_STEPS,
    });
  }
}
