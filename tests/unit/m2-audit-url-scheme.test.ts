import { describe, it, expect } from "vitest";
import { createPostInputSchema } from "@/lib/validators";

describe("M2-AUDIT: URL scheme validation (NEW BUG-003)", () => {
  const base = {
    title: "Valid Title Here",
    postType: "review" as const,
    contentHtml: "<p>content here</p>",
  };

  it("rejects javascript: in featuredImageUrl", () => {
    const r = createPostInputSchema.safeParse({
      ...base,
      featuredImageUrl: "javascript:alert(1)",
    });
    expect(r.success).toBe(false);
  });

  it("rejects data: in featuredImageUrl", () => {
    const r = createPostInputSchema.safeParse({
      ...base,
      featuredImageUrl: "data:text/html,<script>alert(1)</script>",
    });
    expect(r.success).toBe(false);
  });

  it("rejects file: in featuredImageUrl", () => {
    const r = createPostInputSchema.safeParse({
      ...base,
      featuredImageUrl: "file:///etc/passwd",
    });
    expect(r.success).toBe(false);
  });

  it("rejects javascript: in canonicalUrl", () => {
    const r = createPostInputSchema.safeParse({
      ...base,
      canonicalUrl: "javascript:alert(1)",
    });
    expect(r.success).toBe(false);
  });

  it("rejects javascript: in product affiliateUrl", () => {
    const r = createPostInputSchema.safeParse({
      ...base,
      products: [
        {
          asin: "B0SWEEP001",
          name: "X",
          affiliateUrl: "javascript:alert(1)",
        },
      ],
    });
    expect(r.success).toBe(false);
  });

  it("rejects javascript: in product imageUrl", () => {
    const r = createPostInputSchema.safeParse({
      ...base,
      products: [
        {
          asin: "B0SWEEP001",
          name: "X",
          imageUrl: "javascript:alert(1)",
        },
      ],
    });
    expect(r.success).toBe(false);
  });

  it("accepts https featuredImageUrl", () => {
    const r = createPostInputSchema.safeParse({
      ...base,
      featuredImageUrl: "https://media.sweeppick.com/x.webp",
    });
    expect(r.success).toBe(true);
  });

  it("accepts http featuredImageUrl", () => {
    const r = createPostInputSchema.safeParse({
      ...base,
      featuredImageUrl: "http://example.com/x.webp",
    });
    expect(r.success).toBe(true);
  });
});
