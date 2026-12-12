import { describe, it, expect } from "vitest";
import { z } from "zod";
import { internalPathSchema } from "@/lib/validators";

// Mirrors the redirect schema in src/app/api/admin/redirects/route.ts,
// which now uses the shared internalPathSchema (BUG-004 fix).
const redirectSchema = z.object({
  fromPath: internalPathSchema,
  toPath: internalPathSchema,
  statusCode: z.union([z.literal(301), z.literal(302)]).default(301),
});

describe("M2-AUDIT: redirect open-redirect protection", () => {
  it("rejects protocol-relative //evil.com", () => {
    const r = redirectSchema.safeParse({ fromPath: "/old", toPath: "//evil.com" });
    // "//evil.com" starts with "/" so it PASSES - this is an open redirect!
    console.log("protocol-relative accepted:", r.success);
    expect(r.success).toBe(false);
  });

  it("rejects /\\evil.com (backslash trick)", () => {
    const r = redirectSchema.safeParse({ fromPath: "/old", toPath: "/\\evil.com" });
    console.log("backslash accepted:", r.success);
    expect(r.success).toBe(false);
  });

  it("accepts normal internal path", () => {
    const r = redirectSchema.safeParse({ fromPath: "/old", toPath: "/new" });
    expect(r.success).toBe(true);
  });
});
