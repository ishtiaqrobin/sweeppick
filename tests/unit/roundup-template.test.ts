import { describe, expect, it } from "vitest";
import {
  createPostInputSchema,
  productItemSchema,
  updatePostInputSchema,
} from "@/lib/validators";

describe("roundup product fields (keyFeatures / whyRecommend)", () => {
  it("accepts new fields alongside image/bestFor", () => {
    const parsed = productItemSchema.parse({
      asin: "B0CFQFMC4F",
      name: "REALINN L-Shaped 2-Tier",
      badge: "Best Overall",
      bestFor: "Under-sink cabinets with awkward plumbing",
      imageUrl: "https://media.sweeppick.com/posts/2026/12/x.webp",
      imageAlt: "White organizer (illustrative image)",
      keyFeatures: ["L-shaped top tier clears pipes", "Open grid drains"],
      whyRecommend: "Solves pipe clearance first.",
      pros: ["Easy assembly"],
      cons: ["Slide feel mixed"],
    });
    expect(parsed.keyFeatures).toHaveLength(2);
    expect(parsed.whyRecommend).toContain("pipe clearance");
  });

  it("defaults keyFeatures to [] for old payloads", () => {
    const parsed = productItemSchema.parse({ asin: "B0CFQFMC4F", name: "X" });
    expect(parsed.keyFeatures).toEqual([]);
    expect(parsed.whyRecommend).toBeUndefined();
  });

  it("rejects oversized whyRecommend and too many keyFeatures", () => {
    expect(
      productItemSchema.safeParse({
        asin: "B0CFQFMC4F",
        name: "X",
        whyRecommend: "x".repeat(1001),
      }).success
    ).toBe(false);
    expect(
      productItemSchema.safeParse({
        asin: "B0CFQFMC4F",
        name: "X",
        keyFeatures: Array.from({ length: 13 }, (_, i) => `f${i}`),
      }).success
    ).toBe(false);
  });

  it("writer API create/update payloads carry product fields", () => {
    const payload = {
      title: "Best Budget Robot Vacuums of 2026",
      postType: "roundup" as const,
      contentHtml: "<p>Intro</p>",
      products: [
        {
          asin: "B0CFQFMC4F",
          name: "Pick One",
          keyFeatures: ["LiDAR mapping"],
          whyRecommend: "Best value dock.",
        },
      ],
    };
    expect(createPostInputSchema.parse(payload).products[0].keyFeatures).toEqual([
      "LiDAR mapping",
    ]);
    const patch = updatePostInputSchema.parse({ products: payload.products });
    expect(patch.products?.[0].whyRecommend).toBe("Best value dock.");
    // Partial PATCH omitting products must not wipe them via defaults.
    expect(updatePostInputSchema.parse({ title: "New title here" }).products).toBeUndefined();
  });
});
