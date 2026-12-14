import { NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/api-auth";
import { googleVerifyStep } from "@/lib/google-stats";

/**
 * TEMPORARY one-time Search Console service-account verification workaround
 * (Google UI "email not found" bug for new service accounts, 2026-12-14).
 * Admin-only. POST {action:"token"|"insert"}. Remove after GSC data flows.
 */
export async function GET(request: Request) {
  return handle(request, new URL(request.url).searchParams.get("action"));
}

export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as { action?: string };
  return handle(request, body.action ?? null);
}

async function handle(request: Request, action: string | null) {
  const auth = await requireAdminApi(request);
  if (!auth.ok) return auth.response;
  const body = { action };
  if (body.action !== "token" && body.action !== "insert") {
    return NextResponse.json({ error: "action must be token or insert" }, { status: 400 });
  }
  try {
    return NextResponse.json(await googleVerifyStep(auth.env, body.action));
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "verify step failed" },
      { status: 500 }
    );
  }
}
