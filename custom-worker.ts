// Generated at build time by @opennextjs/cloudflare.
// The module only exists after `opennextjs-cloudflare build`, so it is declared
// as an ambient module in `src/types/open-next.d.ts` to keep `tsc --noEmit` clean
// both before and after a build.
import openNextHandler from "@open-next/worker";

export interface CloudflareWorkerEnv {
  DB: D1Database;
  MEDIA_BUCKET: R2Bucket;
  NEXT_INC_CACHE_R2_BUCKET: R2Bucket;
  ASSETS: Fetcher;
  SESSION_SECRET: string;
  API_KEY_SALT: string;
  INDEXNOW_KEY: string;
  CRON_SECRET: string;
  NEXT_PUBLIC_SITE_URL: string;
  NEXT_PUBLIC_MEDIA_URL: string;
  CREATORS_API_ENABLED?: string;
  CREATORS_CLIENT_ID?: string;
  CREATORS_CLIENT_SECRET?: string;
}

const worker = {
  // Bind the OpenNext handler so `this` is preserved when the runtime invokes
  // `fetch` as a detached function reference.
  fetch: (request: Request, env: CloudflareWorkerEnv, ctx: ExecutionContext) =>
    openNextHandler.fetch(request, env, ctx),

  async scheduled(
    controller: ScheduledController,
    env: CloudflareWorkerEnv,
    ctx: ExecutionContext
  ): Promise<void> {
    const baseUrl = (env.NEXT_PUBLIC_SITE_URL || "https://sweeppick.com").replace(/\/$/, "");
    const task = controller.cron === "0 3 * * *" ? "daily" : "publish-scheduled";

    ctx.waitUntil(
      fetch(`${baseUrl}/api/revalidate`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${env.CRON_SECRET}`,
        },
        body: JSON.stringify({ task }),
      }).catch((err) => {
        console.error("[cron] Scheduled task failed:", err);
      })
    );
  },
} satisfies ExportedHandler<CloudflareWorkerEnv>;

export default worker;
