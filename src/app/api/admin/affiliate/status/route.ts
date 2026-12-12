import { NextResponse } from "next/server";
import { getOrCreateSiteSettings } from "@/db/queries/settings";
import { requireAdminApi } from "@/lib/api-auth";
import { getRecentTagChangeLogs } from "@/lib/bulk-tag-replace";

export async function GET(request: Request) {
  const auth = await requireAdminApi(request);
  if (!auth.ok) return auth.response;

  const [settings, history] = await Promise.all([
    getOrCreateSiteSettings(auth.db),
    getRecentTagChangeLogs(auth.db, 15),
  ]);

  return NextResponse.json({
    mode: settings.affiliateMode,
    tags: {
      us: settings.amazonTagUs,
      uk: settings.amazonTagUk,
      ca: settings.amazonTagCa,
    },
    lastChange: history[0] ?? null,
    history,
  });
}

