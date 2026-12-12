import { NextResponse } from "next/server";
import { getCloudflareEnv } from "@/db";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const requestedKey = searchParams.get("key")?.trim() || "";

  const env = await getCloudflareEnv();
  const configuredKey = env.INDEXNOW_KEY?.trim() || "";

  if (!configuredKey || requestedKey !== configuredKey) {
    return new NextResponse("Not Found", { status: 404 });
  }

  return new NextResponse(configuredKey, {
    status: 200,
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "public, max-age=86400",
    },
  });
}

