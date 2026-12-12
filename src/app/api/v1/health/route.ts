import { NextResponse } from "next/server";
import { requireV1BearerAuth } from "@/lib/api-auth";
import { getOrCreateSiteSettings } from "@/db/queries/settings";

export async function GET(request: Request) {
  const auth = await requireV1BearerAuth(request);
  if (!auth.ok) return auth.response;

  const settings = await getOrCreateSiteSettings(auth.db);
  return NextResponse.json({
    ok: true,
    site: settings.siteName,
    version: "1.0.0",
    time: Math.floor(Date.now() / 1000),
  });
}

