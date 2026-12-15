import { defineCloudflareConfig } from "@opennextjs/cloudflare";
import r2IncrementalCache from "@opennextjs/cloudflare/overrides/incremental-cache/r2-incremental-cache";
import memoryQueue from "@opennextjs/cloudflare/overrides/queue/memory-queue";

// `defineCloudflareConfig()` returns a fixed object shape and silently drops
// unknown top-level keys, so `buildCommand` must be merged in afterwards.
//
// Why it is needed: OpenNext shells out to the package manager's `build`
// script by default. Since `package.json#build` is itself
// `opennextjs-cloudflare build`, that would recurse forever. Pinning the inner
// command to plain `next build` breaks the loop.
const cloudflareConfig = defineCloudflareConfig({
  incrementalCache: r2IncrementalCache,
  // Without a queue OpenNext defaults to a dummy queue that DROPS ISR
  // revalidation messages: pages prerendered at build time (homepage,
  // legal pages — rendered with no D1) then serve their empty build
  // snapshot forever (x-nextjs-cache: STALE). The memory queue performs
  // revalidation via a self-request; it needs the WORKER_SELF_REFERENCE
  // service binding in wrangler.jsonc. Time-based revalidate windows
  // (homepage 60s, articles 3600s) bound staleness; on-demand
  // revalidatePath stays best-effort until a tag cache is added.
  queue: memoryQueue,
});

const openNextConfig = {
  ...cloudflareConfig,
  buildCommand: "next build",
};

export default openNextConfig;
