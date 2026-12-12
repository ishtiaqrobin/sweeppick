import { defineCloudflareConfig } from "@opennextjs/cloudflare";
import r2IncrementalCache from "@opennextjs/cloudflare/overrides/incremental-cache/r2-incremental-cache";

// `defineCloudflareConfig()` returns a fixed object shape and silently drops
// unknown top-level keys, so `buildCommand` must be merged in afterwards.
//
// Why it is needed: OpenNext shells out to the package manager's `build`
// script by default. Since `package.json#build` is itself
// `opennextjs-cloudflare build`, that would recurse forever. Pinning the inner
// command to plain `next build` breaks the loop.
const cloudflareConfig = defineCloudflareConfig({
  incrementalCache: r2IncrementalCache,
});

const openNextConfig = {
  ...cloudflareConfig,
  buildCommand: "next build",
};

export default openNextConfig;
