import { describe, it, expect } from "vitest";
import {
  createPostInputSchema,
  trackClickInputSchema,
  affiliateToggleInputSchema,
} from "@/lib/validators";

describe("M2-AUDIT: validator edge cases", () => {
  it("rejects post with empty contentHtml", () => {
    const r = createPostInputSchema.safeParse({
      title: "Valid Title Here",
      postType: "review",
      contentHtml: "",
    });
    expect(r.success).toBe(false);
  });

  it("rejects post with short title", () => {
    const r = createPostInputSchema.safeParse({
      title: "abc",
      postType: "review",
      contentHtml: "<p>content here</p>",
    });
    expect(r.success).toBe(false);
  });

  it("rejects invalid postType", () => {
    const r = createPostInputSchema.safeParse({
      title: "Valid Title Here",
      postType: "invalid_type",
      contentHtml: "<p>content here</p>",
    });
    expect(r.success).toBe(false);
  });

  it("rejects invalid ASIN in products", () => {
    const r = createPostInputSchema.safeParse({
      title: "Valid Title Here",
      postType: "review",
      contentHtml: "<p>content here</p>",
      products: [{ asin: "SHORT", name: "X" }],
    });
    expect(r.success).toBe(false);
  });

  it("accepts valid post", () => {
    const r = createPostInputSchema.safeParse({
      title: "Best Robot Vacuums for Pet Hair",
      postType: "roundup",
      contentHtml: "<p>Real content here for testing.</p>",
    });
    expect(r.success).toBe(true);
  });

  it("rejects rating out of range", () => {
    const r = createPostInputSchema.safeParse({
      title: "Valid Title Here",
      postType: "review",
      contentHtml: "<p>content here</p>",
      rating: 9,
    });
    expect(r.success).toBe(false);
  });

  it("rejects javascript: in featuredImageUrl", () => {
    const r = createPostInputSchema.safeParse({
      title: "Valid Title Here",
      postType: "review",
      contentHtml: "<p>content here</p>",
      featuredImageUrl: "javascript:alert(1)",
    });
    expect(r.success).toBe(false);
  });

  it("trackClick rejects negative postId", () => {
    const r = trackClickInputSchema.safeParse({ postId: -1, asin: "B0SWEEP001" });
    expect(r.success).toBe(false);
  });

  it("trackClick accepts valid payload", () => {
    const r = trackClickInputSchema.safeParse({
      postId: 1,
      asin: "B0SWEEP001",
      placement: "verdict",
    });
    expect(r.success).toBe(true);
  });

  it("affiliateToggle requires confirm keyword", () => {
    const r = affiliateToggleInputSchema.safeParse({ mode: "disabled" });
    expect(r.success).toBe(false);
  });

  it("affiliateToggle accepts DISABLE", () => {
    const r = affiliateToggleInputSchema.safeParse({ mode: "disabled", confirm: "DISABLE" });
    expect(r.success).toBe(true);
  });
});
