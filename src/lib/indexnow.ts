import { log } from "./logger";

export interface IndexNowConfig {
  siteUrl: string;
  indexNowKey: string;
}

export async function pingIndexNow(
  urls: string[],
  config: IndexNowConfig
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
    return { ok: res.ok, status: res.status };
  } catch (err) {
    log("warn", "IndexNow ping failed", { error: String(err) });
    return { ok: false };
  }
}

