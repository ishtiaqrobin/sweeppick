import { describe, it, expect } from "vitest";
import { z } from "zod";
import { httpUrlSchema } from "@/lib/validators";

// Mirrors settingsPatchSchema in src/app/api/admin/settings/route.ts,
// which now uses the shared httpUrlSchema (BUG-003 fix).
const settingsPatchSchema = z.object({
  logoUrl: httpUrlSchema.optional().nullable().or(z.literal("")),
  youtubeChannelUrl: httpUrlSchema.optional().nullable().or(z.literal("")),
  authorAvatarUrl: httpUrlSchema.optional().nullable().or(z.literal("")),
});

describe("M2-AUDIT: settings URL scheme (BUG-003 variant)", () => {
  it("rejects javascript: in logoUrl", () => {
    const r = settingsPatchSchema.safeParse({ logoUrl: "javascript:alert(1)" });
    expect(r.success).toBe(false);
  });

  it("rejects data: in youtubeChannelUrl", () => {
    const r = settingsPatchSchema.safeParse({ youtubeChannelUrl: "data:text/html,x" });
    expect(r.success).toBe(false);
  });

  it("rejects javascript: in authorAvatarUrl", () => {
    const r = settingsPatchSchema.safeParse({ authorAvatarUrl: "javascript:alert(1)" });
    expect(r.success).toBe(false);
  });
});
