import { describe, expect, it } from "vitest";
import { buildPostMetadata, withBrandSuffix } from "@/lib/seo";
import { buildPostJsonLdGraph } from "@/lib/schema-jsonld";

describe("SEO metadata & JSON-LD @graph", () => {
  it("always includes routePrefix in canonical URL", () => {
    const meta = buildPostMetadata(
      {
        title: "Best Robot Vacuums for Pet Hair",
        slug: "robot-vacuums-for-pet-hair",
        routePrefix: "best",
        excerpt: "Spec-verified comparison of 12 robot vacuums for pet hair.",
        updatedAt: 1_765_000_000,
      },
      { siteName: "Sweep Pick", siteUrl: "https://sweeppick.com" }
    );

    expect(meta.alternates?.canonical).toBe(
      "https://sweeppick.com/best/robot-vacuums-for-pet-hair"
    );
  });

  it("does not duplicate the brand suffix when the SEO title already has it", () => {
    const meta = buildPostMetadata(
      {
        title: "Best Budget Robot Vacuums",
        slug: "budget-robot-vacuums",
        routePrefix: "best",
        seoTitle: "Best Budget Robot Vacuum Picks of 2026 | Sweep Pick",
        updatedAt: 1_765_000_000,
      },
      { siteName: "Sweep Pick", siteUrl: "https://sweeppick.com" }
    );
    expect(meta.title).toEqual({
      absolute: "Best Budget Robot Vacuum Picks of 2026 | Sweep Pick",
    });
  });

  it("appends the brand suffix once when missing or messily spaced", () => {
    expect(withBrandSuffix("Best Robot Vacuums for Pet Hair", "Sweep Pick")).toBe(
      "Best Robot Vacuums for Pet Hair | Sweep Pick"
    );
    expect(withBrandSuffix("Best Robot Vacuums  |  sweep pick ", "Sweep Pick")).toBe(
      "Best Robot Vacuums | Sweep Pick"
    );
  });

  it("builds Product + Review + VideoObject + FAQPage @graph for review posts", () => {
    const jsonLd = buildPostJsonLdGraph(
      {
        title: "Example Robot Vacuum X1 Review",
        slug: "example-vacuum-x1",
        postType: "review",
        routePrefix: "reviews",
        youtubeVideoId: "abc123XYZ",
        updatedAt: 1_765_000_000,
        rating: 4.8,
        products: [
          {
            asin: "B0SWEEP001",
            name: "Example Robot Vacuum X1",
            brand: "ExampleBrand",
            rating: 4.8,
            pros: ["LiDAR mapping"],
            cons: ["No mop washing in dock"],
          },
        ],
        faqs: [{ question: "Does it map multiple floors?", answer: "Yes, it stores multi-floor maps." }],
      },
      {
        siteName: "Sweep Pick",
        siteUrl: "https://sweeppick.com",
        youtubeChannelUrl: "https://www.youtube.com/@sweeppick",
      },
      [
        { name: "Home", url: "https://sweeppick.com" },
        { name: "Reviews", url: "https://sweeppick.com/category/robot-vacuums" },
      ]
    );

    const graph = jsonLd["@graph"] as Array<Record<string, unknown>>;
    const types = graph.map((node) => node["@type"]);

    expect(types).toContain("Organization");
    expect(types).toContain("WebSite");
    expect(types).toContain("Person");
    expect(types).toContain("BreadcrumbList");
    expect(types).toContain("Article");
    expect(types).toContain("Product");
    expect(types).toContain("FAQPage");
    expect(types).toContain("VideoObject");
  });
});

