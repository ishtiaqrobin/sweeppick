import { drizzle, type DrizzleD1Database } from "drizzle-orm/d1";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import * as schema from "./schema";

export type AppDatabase = DrizzleD1Database<typeof schema>;

export interface AppCloudflareBindings {
  DB: D1Database;
  MEDIA_BUCKET: R2Bucket;
  NEXT_INC_CACHE_R2_BUCKET?: R2Bucket;
  SESSION_SECRET: string;
  API_KEY_SALT: string;
  INDEXNOW_KEY: string;
  CRON_SECRET: string;
  NEXT_PUBLIC_SITE_URL?: string;
  NEXT_PUBLIC_MEDIA_URL?: string;
  CREATORS_API_ENABLED?: string;
  CREATORS_CLIENT_ID?: string;
  CREATORS_CLIENT_SECRET?: string;
  /** Service-account JSON key for GA4/GSC dashboard stats (Worker secret). */
  GOOGLE_SERVICE_ACCOUNT_JSON?: string;
  GA4_PROPERTY_ID?: string;
  GSC_SITE_URL?: string;
}

export function createDb(d1: D1Database): AppDatabase {
  return drizzle(d1, { schema });
}

export async function getCloudflareEnv(): Promise<AppCloudflareBindings> {
  // `getCloudflareContext()` is synchronous inside the Workers runtime, but the
  // async variant is required when the module is evaluated during `next dev`
  // or during a static prerender pass. Using the async form everywhere keeps
  // behaviour identical in both environments.
  const ctx = await getCloudflareContext({ async: true });
  return ctx.env as unknown as AppCloudflareBindings;
}

/**
 * True when running inside the Cloudflare Workers runtime (or `wrangler dev`).
 *
 * During `next build`'s static prerender pass OpenNext still injects a D1
 * *stub* binding, so checking `env.DB` alone is not enough — the stub throws
 * `no such table` on every query. Detect the build phase explicitly instead.
 */
export function isBuildPhase(): boolean {
  return (
    process.env.NEXT_PHASE === "phase-production-build" ||
    process.env.npm_lifecycle_event === "build"
  );
}

export async function hasCloudflareDb(): Promise<boolean> {
  if (isBuildPhase()) return false;
  try {
    const env = await getCloudflareEnv();
    return Boolean(env?.DB);
  } catch {
    return false;
  }
}

export async function getDb(): Promise<AppDatabase> {
  const env = await getCloudflareEnv();
  if (!env.DB) {
    throw new Error("D1 binding 'DB' is not available in Cloudflare context.");
  }
  return createDb(env.DB);
}
