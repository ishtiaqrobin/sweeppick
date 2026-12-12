import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/api-auth";

export async function POST(request: Request) {
  const auth = await requireAdminApi(request);
  if (!auth.ok) return auth.response;

  let body: { path?: string } = {};
  try {
    body = await request.json();
  } catch {
    // empty body revalidates entire layout
  }

  if (body.path && body.path.startsWith("/")) {
    revalidatePath(body.path);
  } else {
    revalidatePath("/", "layout");
    revalidatePath("/sitemap.xml");
    revalidatePath("/rss.xml");
  }

  return NextResponse.json({ ok: true });
}

