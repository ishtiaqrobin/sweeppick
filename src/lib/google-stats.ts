import { sql } from "drizzle-orm";
import type { AppDatabase } from "@/db";

/**
 * Google Analytics 4 + Search Console dashboard stats via a Google service
 * account (no packages: OAuth JWT is minted with WebCrypto RS256).
 *
 * Required Worker secret: GOOGLE_SERVICE_ACCOUNT_JSON — the full JSON key
 * file contents of a service account. Its email must be added as Viewer on
 * the GA4 property and as a user on the Search Console property.
 * Optional: GA4_PROPERTY_ID (defaults to the SweepPick property),
 * GSC_SITE_URL (defaults to the domain property).
 *
 * Results are cached in site_meta for ~6h to save API quota. Numbers are
 * only ever real API values — when not connected or on error the caller
 * shows the setup state, never invented figures.
 */

export const DEFAULT_GA4_PROPERTY_ID = "569429790";
export const DEFAULT_GSC_SITE_URL = "sc-domain:sweeppick.com";
const CACHE_KEY = "google_stats_28d";
const CACHE_TTL_SEC = 6 * 60 * 60;

export interface GoogleStats {
  connected: boolean;
  /** Why not connected / last error (safe to show in admin, no secrets). */
  error?: string;
  fetchedAt: number | null;
  ga: {
    sessions: number;
    users: number;
    pageviews: number;
    topPages: Array<{ path: string; pageviews: number }>;
  } | null;
  gsc: {
    clicks: number;
    impressions: number;
    ctr: number;
    position: number;
    topQueries: Array<{ query: string; clicks: number; impressions: number }>;
  } | null;
}

export const GOOGLE_SETUP_STEPS = [
  "Google Cloud Console → create/select a project → enable “Google Analytics Data API” and “Google Search Console API”.",
  "IAM & Admin → Service Accounts → create one → Keys → Add key → JSON (downloads a key file).",
  "GA4 Admin → Property access management → add the service-account email as Viewer.",
  "Search Console → Settings → Users and permissions → add the service-account email (Restricted is enough).",
  "Cloudflare → Workers → sweeppick → Settings → Variables and Secrets → add secret GOOGLE_SERVICE_ACCOUNT_JSON with the full JSON key file contents, then redeploy/restart.",
] as const;

interface ServiceAccount {
  client_email: string;
  private_key: string;
  token_uri?: string;
}

export function parseServiceAccount(raw: string | undefined): ServiceAccount | null {
  if (!raw || !raw.trim()) return null;
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (
      typeof parsed.client_email !== "string" ||
      typeof parsed.private_key !== "string" ||
      !parsed.private_key.includes("PRIVATE KEY")
    ) {
      return null;
    }
    return {
      client_email: parsed.client_email,
      private_key: parsed.private_key,
      token_uri: typeof parsed.token_uri === "string" ? parsed.token_uri : undefined,
    };
  } catch {
    return null;
  }
}

export function base64UrlEncode(data: ArrayBuffer | Uint8Array | string): string {
  const bytes =
    typeof data === "string"
      ? new TextEncoder().encode(data)
      : data instanceof Uint8Array
        ? data
        : new Uint8Array(data);
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export const GOOGLE_STATS_SCOPE =
  "https://www.googleapis.com/auth/analytics.readonly https://www.googleapis.com/auth/webmasters.readonly";

export function buildJwtClaims(
  clientEmail: string,
  tokenUri: string,
  nowSec: number,
  scope: string = GOOGLE_STATS_SCOPE
): Record<string, unknown> {
  return {
    iss: clientEmail,
    scope,
    aud: tokenUri,
    iat: nowSec,
    exp: nowSec + 3600,
  };
}

function pemToArrayBuffer(pem: string): ArrayBuffer {
  const base64 = pem
    .replace(/-----BEGIN PRIVATE KEY-----/g, "")
    .replace(/-----END PRIVATE KEY-----/g, "")
    .replace(/\s+/g, "");
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes.buffer;
}

async function mintAccessToken(sa: ServiceAccount, scope?: string): Promise<string> {
  const tokenUri = sa.token_uri || "https://oauth2.googleapis.com/token";
  const nowSec = Math.floor(Date.now() / 1000);
  const header = base64UrlEncode(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claims = base64UrlEncode(
    JSON.stringify(buildJwtClaims(sa.client_email, tokenUri, nowSec, scope))
  );
  const signingInput = `${header}.${claims}`;

  const key = await crypto.subtle.importKey(
    "pkcs8",
    pemToArrayBuffer(sa.private_key),
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const signature = await crypto.subtle.sign(
    "RSASSA-PKCS1-v1_5",
    key,
    new TextEncoder().encode(signingInput)
  );
  const jwt = `${signingInput}.${base64UrlEncode(signature)}`;

  const res = await fetch(tokenUri, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion: jwt,
    }),
  });
  if (!res.ok) {
    throw new Error(`Google token exchange failed (${res.status}).`);
  }
  const data = (await res.json()) as { access_token?: string };
  if (!data.access_token) throw new Error("Google token exchange returned no token.");
  return data.access_token;
}

interface GaRow {
  dimensionValues?: Array<{ value?: string }>;
  metricValues?: Array<{ value?: string }>;
}

export function parseGaTotals(rows: GaRow[] | undefined): {
  sessions: number;
  users: number;
  pageviews: number;
} {
  const metrics = rows?.[0]?.metricValues ?? [];
  const num = (i: number) => Number(metrics[i]?.value ?? 0) || 0;
  return { sessions: num(0), users: num(1), pageviews: num(2) };
}

export function parseGaTopPages(
  rows: GaRow[] | undefined
): Array<{ path: string; pageviews: number }> {
  return (rows ?? []).map((row) => ({
    path: row.dimensionValues?.[0]?.value ?? "/",
    pageviews: Number(row.metricValues?.[0]?.value ?? 0) || 0,
  }));
}

interface GscRow {
  keys?: string[];
  clicks?: number;
  impressions?: number;
  ctr?: number;
  position?: number;
}

export function parseGscTotals(rows: GscRow[] | undefined): {
  clicks: number;
  impressions: number;
  ctr: number;
  position: number;
} {
  const row = rows?.[0];
  return {
    clicks: row?.clicks ?? 0,
    impressions: row?.impressions ?? 0,
    ctr: row?.ctr ?? 0,
    position: row?.position ?? 0,
  };
}

async function fetchGa(accessToken: string, propertyId: string): Promise<GoogleStats["ga"]> {
  const url = `https://analyticsdata.googleapis.com/v1beta/properties/${encodeURIComponent(propertyId)}:runReport`;
  const headers = {
    Authorization: `Bearer ${accessToken}`,
    "Content-Type": "application/json",
  };
  const [totalsRes, pagesRes] = await Promise.all([
    fetch(url, {
      method: "POST",
      headers,
      body: JSON.stringify({
        dateRanges: [{ startDate: "28daysAgo", endDate: "today" }],
        metrics: [{ name: "sessions" }, { name: "totalUsers" }, { name: "screenPageViews" }],
      }),
    }),
    fetch(url, {
      method: "POST",
      headers,
      body: JSON.stringify({
        dateRanges: [{ startDate: "28daysAgo", endDate: "today" }],
        dimensions: [{ name: "pagePath" }],
        metrics: [{ name: "screenPageViews" }],
        orderBys: [{ metric: { metricName: "screenPageViews" }, desc: true }],
        limit: 5,
      }),
    }),
  ]);
  if (!totalsRes.ok || !pagesRes.ok) {
    throw new Error(
      `GA4 Data API failed (${totalsRes.status}/${pagesRes.status}) — check the service account has Viewer access to property ${propertyId}.`
    );
  }
  const totals = (await totalsRes.json()) as { rows?: GaRow[] };
  const pages = (await pagesRes.json()) as { rows?: GaRow[] };
  return { ...parseGaTotals(totals.rows), topPages: parseGaTopPages(pages.rows) };
}

async function fetchGsc(accessToken: string, siteUrl: string): Promise<GoogleStats["gsc"]> {
  const url = `https://www.googleapis.com/webmasters/v3/sites/${encodeURIComponent(siteUrl)}/searchAnalytics/query`;
  const headers = {
    Authorization: `Bearer ${accessToken}`,
    "Content-Type": "application/json",
  };
  const end = new Date();
  const start = new Date(end.getTime() - 28 * 24 * 60 * 60 * 1000);
  const fmt = (d: Date) => d.toISOString().slice(0, 10);
  const [totalsRes, queriesRes] = await Promise.all([
    fetch(url, {
      method: "POST",
      headers,
      body: JSON.stringify({ startDate: fmt(start), endDate: fmt(end) }),
    }),
    fetch(url, {
      method: "POST",
      headers,
      body: JSON.stringify({
        startDate: fmt(start),
        endDate: fmt(end),
        dimensions: ["query"],
        rowLimit: 5,
      }),
    }),
  ]);
  if (!totalsRes.ok || !queriesRes.ok) {
    throw new Error(
      `Search Console API failed (${totalsRes.status}/${queriesRes.status}) — check the service account is a user on ${siteUrl}.`
    );
  }
  const totals = (await totalsRes.json()) as { rows?: GscRow[] };
  const queries = (await queriesRes.json()) as { rows?: GscRow[] };
  return {
    ...parseGscTotals(totals.rows),
    topQueries: (queries.rows ?? []).map((row) => ({
      query: row.keys?.[0] ?? "",
      clicks: row.clicks ?? 0,
      impressions: row.impressions ?? 0,
    })),
  };
}

async function readCache(db: AppDatabase): Promise<GoogleStats | null> {
  try {
    const rows = await db.all<{ value: string | null; updated_at: number }>(sql`
      SELECT value, updated_at FROM site_meta WHERE key = ${CACHE_KEY} LIMIT 1
    `);
    const row = rows[0];
    if (!row?.value) return null;
    if (Math.floor(Date.now() / 1000) - row.updated_at > CACHE_TTL_SEC) return null;
    return JSON.parse(row.value) as GoogleStats;
  } catch {
    return null;
  }
}

async function writeCache(db: AppDatabase, stats: GoogleStats): Promise<void> {
  try {
    await db.run(sql`
      INSERT INTO site_meta (key, value, updated_at)
      VALUES (${CACHE_KEY}, ${JSON.stringify(stats)}, ${Math.floor(Date.now() / 1000)})
      ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at
    `);
  } catch {
    // site_meta missing pre-migration — stats still render, just uncached.
  }
}

export interface GoogleStatsEnv {
  GOOGLE_SERVICE_ACCOUNT_JSON?: string;
  GA4_PROPERTY_ID?: string;
  GSC_SITE_URL?: string;
}

export async function getGoogleStats(
  db: AppDatabase,
  env: GoogleStatsEnv,
  options: { forceRefresh?: boolean } = {}
): Promise<GoogleStats> {
  const sa = parseServiceAccount(env.GOOGLE_SERVICE_ACCOUNT_JSON);
  if (!sa) {
    return {
      connected: false,
      error: env.GOOGLE_SERVICE_ACCOUNT_JSON
        ? "GOOGLE_SERVICE_ACCOUNT_JSON secret is set but is not a valid service-account JSON key."
        : "GOOGLE_SERVICE_ACCOUNT_JSON secret is not set.",
      fetchedAt: null,
      ga: null,
      gsc: null,
    };
  }

  if (!options.forceRefresh) {
    const cached = await readCache(db);
    if (cached) return cached;
  }

  const propertyId = env.GA4_PROPERTY_ID || DEFAULT_GA4_PROPERTY_ID;
  const siteUrl = env.GSC_SITE_URL || DEFAULT_GSC_SITE_URL;
  const accessToken = await mintAccessToken(sa);
  const [gaResult, gscResult] = await Promise.allSettled([
    fetchGa(accessToken, propertyId),
    fetchGsc(accessToken, siteUrl),
  ]);

  const errors: string[] = [];
  if (gaResult.status === "rejected") errors.push(String(gaResult.reason?.message ?? gaResult.reason));
  if (gscResult.status === "rejected") errors.push(String(gscResult.reason?.message ?? gscResult.reason));

  const stats: GoogleStats = {
    connected: gaResult.status === "fulfilled" || gscResult.status === "fulfilled",
    error: errors.length > 0 ? errors.join(" ") : undefined,
    fetchedAt: Math.floor(Date.now() / 1000),
    ga: gaResult.status === "fulfilled" ? gaResult.value : null,
    gsc: gscResult.status === "fulfilled" ? gscResult.value : null,
  };
  if (stats.connected) await writeCache(db, stats);
  return stats;
}


/**
 * TEMPORARY one-time workaround (2026-12-14): Google's UI rejects newly
 * created service accounts in Search Console ("email not found" bug), so
 * the service account verifies domain ownership itself via the Site
 * Verification API (DNS TXT) and registers the property via sites.add.
 * Remove this block + /api/admin/google-verify once GSC data flows.
 */
const VERIFY_SCOPE =
  "https://www.googleapis.com/auth/siteverification https://www.googleapis.com/auth/webmasters";

export async function googleVerifyStep(
  env: GoogleStatsEnv,
  action: "token" | "insert"
): Promise<Record<string, unknown>> {
  const sa = parseServiceAccount(env.GOOGLE_SERVICE_ACCOUNT_JSON);
  if (!sa) throw new Error("GOOGLE_SERVICE_ACCOUNT_JSON secret missing/invalid.");
  const siteUrl = env.GSC_SITE_URL || DEFAULT_GSC_SITE_URL;
  const domain = siteUrl.replace(/^sc-domain:/, "");
  const accessToken = await mintAccessToken(sa, VERIFY_SCOPE);
  const headers = {
    Authorization: `Bearer ${accessToken}`,
    "Content-Type": "application/json",
  };
  const site = { type: "INET_DOMAIN", identifier: domain };

  if (action === "token") {
    const res = await fetch("https://www.googleapis.com/siteVerification/v1/token", {
      method: "POST",
      headers,
      body: JSON.stringify({ verificationMethod: "DNS_TXT", site }),
    });
    const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    return { step: "token", status: res.status, domain, token: data.token ?? null, error: data.error ?? null };
  }

  const insertRes = await fetch(
    "https://www.googleapis.com/siteVerification/v1/webResource?verificationMethod=DNS_TXT",
    { method: "POST", headers, body: JSON.stringify({ site }) }
  );
  const insertData = (await insertRes.json().catch(() => ({}))) as Record<string, unknown>;

  const addRes = await fetch(
    `https://www.googleapis.com/webmasters/v3/sites/${encodeURIComponent(siteUrl)}`,
    { method: "PUT", headers }
  );
  const addText = await addRes.text().catch(() => "");
  return {
    step: "insert",
    domain,
    insertStatus: insertRes.status,
    insert: insertData,
    sitesAddStatus: addRes.status,
    sitesAddBody: addText.slice(0, 500),
  };
}
