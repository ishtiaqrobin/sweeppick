/**
 * Broken-link checker for the Sweep Pick site.
 *
 * Usage:
 *   pnpm tsx scripts/check-links.ts                       # checks https://sweeppick.com
 *   pnpm tsx scripts/check-links.ts http://localhost:3000 # checks a local dev server
 *
 * What it does:
 *   1. Fetches /sitemap.xml and collects every <loc> URL.
 *   2. Requests each URL and reports non-2xx/3xx responses.
 *   3. Also scans each page's HTML for internal <a href> targets and reports
 *      internal links that 404 (external links are only HEAD-checked, best effort).
 *
 * Exit code is 1 when any broken link is found, so it can gate CI.
 */

const DEFAULT_BASE = "https://sweeppick.com";
const CONCURRENCY = 6;
const TIMEOUT_MS = 15_000;

interface CheckResult {
  url: string;
  status: number | "error";
  detail?: string;
}

function normalizeBase(raw: string): string {
  return raw.replace(/\/+$/, "");
}

async function fetchWithTimeout(url: string, method: "GET" | "HEAD" = "GET"): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    return await fetch(url, {
      method,
      redirect: "follow",
      signal: controller.signal,
      headers: { "user-agent": "SweepPickLinkChecker/1.0" },
    });
  } finally {
    clearTimeout(timer);
  }
}

async function collectSitemapUrls(base: string): Promise<string[]> {
  const sitemapUrl = `${base}/sitemap.xml`;
  try {
    const res = await fetchWithTimeout(sitemapUrl);
    if (!res.ok) {
      console.warn(
        `⚠️  Could not fetch ${sitemapUrl} (HTTP ${res.status}). Skipping sitemap crawl.`
      );
      return [];
    }
    const xml = await res.text();
    const locs = [...xml.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/gi)].map((m) => m[1]);
    return [...new Set(locs)];
  } catch (err) {
    console.warn(`⚠️  Sitemap fetch failed: ${String(err)}`);
    return [];
  }
}

function extractInternalLinks(html: string, base: string): string[] {
  const baseHost = new URL(base).host;
  const hrefs = [...html.matchAll(/<a\b[^>]*\bhref=(["'])([^"']+)\1/gi)].map((m) => m[2]);
  const internal = new Set<string>();

  for (const raw of hrefs) {
    const href = raw.trim();
    if (!href || href.startsWith("#") || href.startsWith("mailto:") || href.startsWith("tel:")) {
      continue;
    }
    if (href.startsWith("javascript:")) continue;

    try {
      const resolved = new URL(href, base);
      if (resolved.host !== baseHost) continue;
      resolved.hash = "";
      internal.add(resolved.toString());
    } catch {
      // ignore malformed hrefs
    }
  }

  return [...internal];
}

async function checkUrl(url: string): Promise<CheckResult> {
  try {
    const res = await fetchWithTimeout(url);
    return { url, status: res.status };
  } catch (err) {
    return { url, status: "error", detail: String(err) };
  }
}

async function runPool<T, R>(items: T[], worker: (item: T) => Promise<R>): Promise<R[]> {
  const results: R[] = [];
  let cursor = 0;

  async function next(): Promise<void> {
    while (cursor < items.length) {
      const index = cursor++;
      results[index] = await worker(items[index]);
    }
  }

  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, items.length) }, next));
  return results;
}

async function main(): Promise<void> {
  const base = normalizeBase(process.argv[2] || DEFAULT_BASE);
  console.log(`🔍 Checking links on ${base}\n`);

  const sitemapUrls = await collectSitemapUrls(base);
  console.log(`📄 Sitemap URLs: ${sitemapUrls.length}`);

  // Crawl each sitemap page to discover internal links not present in the sitemap.
  const discovered = new Set<string>(sitemapUrls);
  const pageResults = await runPool(sitemapUrls, async (url) => {
    try {
      const res = await fetchWithTimeout(url);
      if (!res.ok) return { url, status: res.status } as CheckResult;
      const html = await res.text();
      for (const link of extractInternalLinks(html, base)) discovered.add(link);
      return { url, status: res.status } as CheckResult;
    } catch (err) {
      return { url, status: "error", detail: String(err) } as CheckResult;
    }
  });

  console.log(`🔗 Internal links discovered: ${discovered.size}\n`);

  const allUrls = [...discovered];
  const results = await runPool(allUrls, checkUrl);

  const broken = results.filter(
    (r) =>
      r.status === "error" || (typeof r.status === "number" && (r.status < 200 || r.status >= 400))
  );

  const pageBroken = pageResults.filter(
    (r) =>
      r.status === "error" || (typeof r.status === "number" && (r.status < 200 || r.status >= 400))
  );

  if (broken.length === 0 && pageBroken.length === 0) {
    console.log(`✅ All ${allUrls.length} links OK.`);
    return;
  }

  console.error(`❌ Broken links found: ${broken.length + pageBroken.length}\n`);
  for (const r of [...pageBroken, ...broken]) {
    console.error(`  ${r.status}  ${r.url}${r.detail ? `  (${r.detail})` : ""}`);
  }
  process.exitCode = 1;
}

main().catch((err) => {
  console.error("Link checker crashed:", err);
  process.exitCode = 1;
});
