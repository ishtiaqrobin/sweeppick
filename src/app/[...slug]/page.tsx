import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound, permanentRedirect, redirect } from "next/navigation";
import { createDb, getCloudflareEnv } from "@/db";
import { findRedirectByPath } from "@/db/queries/products";
import { logNotFound, normalizeNotFoundPath } from "@/lib/not-found-log";

// Only unknown paths reach this catch-all (known routes win). It exists so
// admin-managed 301s work for ANY old path (not just post prefixes) and so
// genuine 404s are logged for the Redirects page. One indexed lookup + at
// most one upsert, only on misses — public SSG/ISR pages are untouched.
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Page Not Found",
  robots: { index: false, follow: false },
};

export default async function CatchAllPage({
  params,
}: {
  params: Promise<{ slug: string[] }>;
}) {
  const { slug } = await params;
  const path = normalizeNotFoundPath(`/${(slug ?? []).join("/")}`);

  try {
    const env = await getCloudflareEnv();
    const db = createDb(env.DB);
    const redir = await findRedirectByPath(db, path);
    if (redir) {
      if (redir.statusCode === 301) permanentRedirect(redir.toPath);
      redirect(redir.toPath);
    }
    const ua = (await headers()).get("user-agent");
    await logNotFound(db, path, ua);
  } catch (err) {
    // permanentRedirect/redirect throw control-flow errors — rethrow those.
    if (err && typeof err === "object" && "digest" in err) throw err;
    // DB unavailable: fall through to the 404 UI.
  }

  notFound();
}
