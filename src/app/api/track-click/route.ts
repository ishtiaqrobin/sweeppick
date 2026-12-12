import { NextResponse } from "next/server";
import { createDb, getCloudflareEnv } from "@/db";
import { recordClickEvent } from "@/db/queries/products";
import { apiError } from "@/lib/api-auth";
import { buildRateKey, checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { trackClickInputSchema } from "@/lib/validators";

export async function POST(request: Request) {
  try {
    const env = await getCloudflareEnv();
    const db = createDb(env.DB);
    const ip = getClientIp(request);
    const rateKey = await buildRateKey("click", ip);
    const rate = await checkRateLimit(db, rateKey, 60, 60, 60);
    if (!rate.allowed) {
      return apiError("RATE_LIMITED", "Too many click events.", 429);
    }

    const rawText = await request.text();
    const parsedJson = rawText ? JSON.parse(rawText) : {};
    const validated = trackClickInputSchema.safeParse(parsedJson);
    if (!validated.success) {
      return new NextResponse(null, { status: 204 });
    }

    const country = request.headers.get("cf-ipcountry") || "other";
    await recordClickEvent(db, {
      postId: validated.data.postId ?? null,
      asin: validated.data.asin ?? null,
      country,
      placement: validated.data.placement,
    });

    return new NextResponse(null, { status: 204 });
  } catch {
    return new NextResponse(null, { status: 204 });
  }
}

