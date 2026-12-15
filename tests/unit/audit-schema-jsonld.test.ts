import { describe, it, expect } from "vitest";
import {
  buildOrganizationSchema,
  buildWebsiteSchema,
  buildPersonSchema,
  buildBreadcrumbSchema,
  buildFaqSchema,
  buildVideoSchema,
  buildPostJsonLdGraph,
} from "@/lib/schema-jsonld";

const site = {
  siteName: "Sweep Pick",
  siteUrl: "https://sweeppick.com",
  youtubeChannelUrl: "https://youtube.com/@sweeppick",
  authorName: "Sweep Pick Editorial",
};

const basePost = {
  title: "Test Post",
  slug: "test-post",
  postType: "review" as const,
  routePrefix: "reviews" as const,
  updatedAt: 1700000000,
  publishedAt: 1690000000,
};

describe("AUDIT: JSON-LD schema correctness", () => {
  it("AUDIT-J1: Organization has @id and url", () => {
    const s = buildOrganizationSchema(site);
    expect(s["@type"]).toBe("Organization");
    expect(s["@id"]).toBe("https://sweeppick.com/#organization");
    expect(s.url).toBe("https://sweeppick.com");
  });

  it("AUDIT-J2: Organization includes sameAs YouTube", () => {
    const s = buildOrganizationSchema(site);
    expect(s.sameAs).toEqual(["https://youtube.com/@sweeppick"]);
  });

  it("AUDIT-J3: WebSite has SearchAction", () => {
    const s = buildWebsiteSchema(site);
    expect(s["@type"]).toBe("WebSite");
    expect((s.potentialAction as Record<string, unknown>)["@type"]).toBe("SearchAction");
  });

  it("AUDIT-J4: Person has sameAs", () => {
    const s = buildPersonSchema("John", site);
    expect(s["@type"]).toBe("Person");
    expect(s.sameAs).toEqual(["https://youtube.com/@sweeppick"]);
  });

  it("AUDIT-J5: Breadcrumb positions start at 1", () => {
    const s = buildBreadcrumbSchema([
      { name: "Home", url: "https://sweeppick.com" },
      { name: "Best", url: "https://sweeppick.com/best" },
    ]);
    const items = s.itemListElement as Array<Record<string, unknown>>;
    expect(items[0].position).toBe(1);
    expect(items[1].position).toBe(2);
  });

  it("AUDIT-J6: FAQ returns null for empty array", () => {
    expect(buildFaqSchema([])).toBeNull();
  });

  it("AUDIT-J7: FAQ filters empty questions", () => {
    const s = buildFaqSchema([
      { question: "Q1", answer: "A1" },
      { question: "", answer: "A2" },
      { question: "Q3", answer: "" },
    ]);
    const entities = s?.mainEntity as Array<Record<string, unknown>>;
    expect(entities).toHaveLength(1);
  });

  it("AUDIT-J8: Graph contains Article node with required fields", () => {
    const g = buildPostJsonLdGraph(basePost, site);
    const graph = g["@graph"] as Array<Record<string, unknown>>;
    const article = graph.find((n) => n["@type"] === "Article");
    expect(article).toBeDefined();
    expect(article?.headline).toBe("Test Post");
    expect(article?.dateModified).toBeDefined();
    expect(article?.datePublished).toBeDefined();
  });

  it("AUDIT-J9: Review post includes Product node with nested Review", () => {
    const g = buildPostJsonLdGraph(
      {
        ...basePost,
        rating: 4.5,
        products: [{ asin: "B0SWEEP001", name: "Example Robot Vacuum", rating: 4.8 }],
      },
      site
    );
    const graph = g["@graph"] as Array<Record<string, unknown>>;
    const product = graph.find((n) => n["@type"] === "Product");
    expect(product).toBeDefined();
    // Review is nested inside Product (correct Schema.org pattern)
    const nestedReview = product?.review as Record<string, unknown>;
    expect(nestedReview).toBeDefined();
    expect(nestedReview["@type"]).toBe("Review");
    expect((nestedReview.reviewRating as Record<string, unknown>).ratingValue).toBe(4.8);
  });

  it("AUDIT-J10: Roundup includes ItemList", () => {
    const g = buildPostJsonLdGraph(
      {
        ...basePost,
        postType: "roundup",
        routePrefix: "best",
        products: [
          { asin: "B0SWEEP001", name: "A" },
          { asin: "B08XYZ1234", name: "B" },
        ],
      },
      site
    );
    const graph = g["@graph"] as Array<Record<string, unknown>>;
    const list = graph.find((n) => n["@type"] === "ItemList");
    expect(list).toBeDefined();
    expect(list?.numberOfItems).toBe(2);
  });

  it("AUDIT-J11: HowTo post includes HowTo node", () => {
    const g = buildPostJsonLdGraph(
      {
        ...basePost,
        postType: "howto",
        routePrefix: "how-to",
        howToSteps: [
          { name: "Step 1", text: "Do this" },
          { name: "Step 2", text: "Do that" },
        ],
      },
      site
    );
    const graph = g["@graph"] as Array<Record<string, unknown>>;
    const howto = graph.find((n) => n["@type"] === "HowTo");
    expect(howto).toBeDefined();
    expect((howto?.step as unknown[]).length).toBe(2);
  });

  it("AUDIT-J12: Video schema has embedUrl", () => {
    const s = buildVideoSchema(
      { ...basePost, youtubeVideoId: "dQw4w9WgXcQ" },
      "https://sweeppick.com/reviews/test-post"
    );
    expect(s?.["@type"]).toBe("VideoObject");
    expect(s?.embedUrl).toContain("dQw4w9WgXcQ");
  });

  it("AUDIT-J13: Video schema returns null without videoId", () => {
    const s = buildVideoSchema(basePost, "https://sweeppick.com/reviews/test-post");
    expect(s).toBeNull();
  });

  it("AUDIT-J14: Graph has @context schema.org", () => {
    const g = buildPostJsonLdGraph(basePost, site);
    expect(g["@context"]).toBe("https://schema.org");
  });

  it("AUDIT-J15: Graph is JSON-serializable", () => {
    const g = buildPostJsonLdGraph(
      { ...basePost, products: [{ asin: "B0SWEEP001", name: "X", rating: 4.5 }] },
      site
    );
    expect(() => JSON.stringify(g)).not.toThrow();
  });

  it("AUDIT-J16: FAQ included when faqs present", () => {
    const g = buildPostJsonLdGraph({ ...basePost, faqs: [{ question: "Q?", answer: "A." }] }, site);
    const graph = g["@graph"] as Array<Record<string, unknown>>;
    expect(graph.find((n) => n["@type"] === "FAQPage")).toBeDefined();
  });

  it("AUDIT-J17: Breadcrumb included when provided", () => {
    const g = buildPostJsonLdGraph(basePost, site, [{ name: "Home", url: "https://sweeppick.com" }]);
    const graph = g["@graph"] as Array<Record<string, unknown>>;
    expect(graph.find((n) => n["@type"] === "BreadcrumbList")).toBeDefined();
  });
});
