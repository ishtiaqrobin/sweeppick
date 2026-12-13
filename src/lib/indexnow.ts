import { sql } from "drizzle-orm";
import type { AppDatabase } from "@/db";
import { log } from "./logger";

export interface IndexNowConfig {
  siteUrl: string;
  indexNowKey: string;
}

/** Record last ping for the Settings page; guarded so a missing site_meta table (pre-migration) never breaks publishing. */
async function recordPing(
  db: AppDatabase | undefined,
  urls: string[],
  ok: boolean,
  status?: number
): Promise<void> {
  if (!db) return;
  try {
    const value = JSON.stringify({
      url: urls[0] ?? null,
      count: urls.length,
      ok,
      status: status ?? null,
      at: Math.floor(Date.now() / 1000),
    });
    await db.run(sql`
      INSERT INTO site_meta (key, value, updated_at)
      VALUES ('indexnow_last', ${value}, ${Math.floor(Date.now() / 1000)})
      ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at
    `);
  } catch {
    // site_meta may not exist before migration 0001 — status display only.
  }
}

export async function pingIndexNow(
  urls: string[],
  config: IndexNowConfig,
  db?: AppDatabase
): Promise<{ ok: boolean; status?: number }> {
  if (!config.indexNowKey || urls.length === 0) {
    return { ok: false };
  }

  let host: string;
  try {
    host = new URL(config.siteUrl).host;
  } catch {
    return { ok: false };
  }

  // Skip pinging localhost during local development
  if (host.startsWith("localhost") || host.startsWith("127.0.0.1")) {
    return { ok: true, status: 200 };
  }

  const baseUrl = config.siteUrl.replace(/\/+$/, "");
  const payload = {
    host,
    key: config.indexNowKey,
    keyLocation: `${baseUrl}/${config.indexNowKey}.txt`,
    urlList: urls,
  };

  try {
    const res = await fetch("https://api.indexnow.org/indexnow", {
      method: "POST",
      headers: {
        "Content-Type": "application/json; charset=utf-8",
      },
      body: JSON.stringify(payload),
    });

    log("info", "IndexNow ping completed", { status: res.status, count: urls.length });
    await recordPing(db, urls, res.ok, res.status);
    return { ok: res.ok, status: res.status };
  } catch (err) {
    log("warn", "IndexNow ping failed", { error: String(err) });
    await recordPing(db, urls, false);
    return { ok: false };
  }
}

