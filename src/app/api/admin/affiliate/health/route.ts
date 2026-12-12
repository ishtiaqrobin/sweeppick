import { NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/api-auth";
import { getLinkHealthReport } from "@/lib/bulk-tag-replace";

export async function GET(request: Request) {
  const auth = await requireAdminApi(request);
  if (!auth.ok) return auth.response;

  const health = await getLinkHealthReport(auth.db);
  return NextResponse.json({
    total: health.totalAmazonLinks,
    withTag: health.withTag,
    withoutTag: health.withoutTag,
    brokenAsins: health.invalidAsinLinks,
  });
}

