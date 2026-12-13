import { describe, expect, it } from "vitest";
import { buildSeoChecklist } from "@/lib/seo-checklist";
import { signPreviewToken, verifyPreviewToken } from "@/lib/preview-token";
import { normalizeNotFoundPath, shouldLogNotFound } from "@/lib/not-found-log";
import { buildPostMetadata } from "@/lib/seo";

describe("SEO checklist", () => {
  const good = {
    title: "Best Robot Vacuum for Pet Hair",
    seoTitle: "Best Robot Vacuum for Pet Hair (2026)",
    seoDescription:
      "We compared robot vacuums for pet hair on carpet and hardwood: suction, brush design, obstacle avoidance and dock size, with one clear top pick.",
    slug: "best-robot-vacuum-for-pet-hair",
    focusKeyword: "robot vacuum for pet hair",
    contentHtml:
      "<p>A robot vacuum for pet hair needs a tangle-free brush.</p>" +
      '<h2>Best robot vacuum for pet hair picks</h2><p>See <a href="/guides/how-we-evaluate">our method</a> and <a href="https://example.com/manual">the manual</a>.</p>' +
      `<p>${"word ".repeat(650)}</p>`,
    featuredImageUrl: "https://media.sweeppick.com/x.webp",
    featuredImageAlt: "Robot vacuum on carpet",
    faqCount: 3,
    postType: "roundup",
  };

  it("passes all checks for a complete post", () => {
    const checks = buildSeoChecklist(good);
    expect(checks.every((c) => c.pass)).toBe(true);
  });

  it("flags missing keyword, links, FAQ and alt", () => {
    const checks = buildSeoChecklist({
      ...good,
      focusKeyword: "",
      contentHtml: "<p>Short.</p>",
      featuredImageAlt: "",
      faqCount: 0,
    });
    const byId = Object.fromEntries(checks.map((c) => [c.id, c.pass]));
    expect(byId["Keyword in title"]).toBe(false);
    expect(byId["internal-links"]).toBe(false);
    expect(byId["external-links"]).toBe(false);
    expect(byId["faq"]).toBe(false);
    expect(byId["featured-image"]).toBe(false);
    expect(byId["word-count"]).toBe(false);
  });

  it("omits FAQ check for howto posts", () => {
    const checks = buildSeoChecklist({ ...good, postType: "howto", faqCount: 0 });
    expect(checks.some((c) => c.id === "faq")).toBe(false);
  });
});

describe("preview token", () => {
  it("round-trips and rejects wrong post / expiry / tamper", async () => {
    const token = await signPreviewToken(7, "test-secret", 3600, 1_000_000);
    expect(await verifyPreviewToken(token, 7, "test-secret", 1_000_100)).toBe(true);
    expect(await verifyPreviewToken(token, 8, "test-secret", 1_000_100)).toBe(false);
    expect(await verifyPreviewToken(token, 7, "other-secret", 1_000_100)).toBe(false);
    expect(await verifyPreviewToken(token, 7, "test-secret", 1_000_000 + 3601)).toBe(false);
    expect(await verifyPreviewToken("garbage", 7, "test-secret")).toBe(false);
    expect(await verifyPreviewToken(null, 7, "test-secret")).toBe(false);
  });
});

describe("404 log filter", () => {
  it("logs human page misses only", () => {
    expect(shouldLogNotFound("/best/old-post", "Mozilla/5.0")).toBe(true);
    expect(shouldLogNotFound("/admin/posts", "Mozilla/5.0")).toBe(false);
    expect(shouldLogNotFound("/api/track", "Mozilla/5.0")).toBe(false);
    expect(shouldLogNotFound("/image.png", "Mozilla/5.0")).toBe(false);
    expect(shouldLogNotFound("/best/x", "Googlebot/2.1")).toBe(false);
    expect(shouldLogNotFound(`/${"a".repeat(301)}`, "Mozilla/5.0")).toBe(false);
  });
  it("normalizes paths", () => {
    expect(normalizeNotFoundPath("/Best/Old/?x=1#y")).toBe("/best/old");
  });
});

describe("post metadata noindex + OG image", () => {
  const base = {
    title: "Test Post",
    slug: "test-post",
    routePrefix: "best" as const,
    updatedAt: 1_700_000_000,
    featuredImageUrl: "https://media.sweeppick.com/featured.webp",
  };
  it("defaults indexable with featured OG image", () => {
    const meta = buildPostMetadata(base);
    expect(meta.robots).toEqual({ index: true, follow: true });
    expect(JSON.stringify(meta.openGraph)).toContain("featured.webp");
  });
  it("noindex + custom OG image win", () => {
    const meta = buildPostMetadata({
      ...base,
      noindex: 1,
      ogImageUrl: "https://media.sweeppick.com/og.webp",
    });
    expect(meta.robots).toEqual({ index: false, follow: true });
    expect(JSON.stringify(meta.openGraph)).toContain("og.webp");
    expect(JSON.stringify(meta.twitter)).toContain("og.webp");
  });
});

import { findBrokenInternalLinks } from "@/lib/admin-insights";

describe("broken internal links", () => {
  it("reports only unknown internal hrefs, deduped, ignoring fragments/queries/external", () => {
    const broken = findBrokenInternalLinks(
      [
        {
          id: 1,
          title: "Post A",
          contentHtml:
            '<a href="/best/known">ok</a> <a href="/best/gone">x</a> ' +
            '<a href="/best/gone#part">dup</a> <a href="https://amazon.com/dp/B0">ext</a> ' +
            '<a href="//evil.example/x">proto</a> <a href="/category/pet-hair/">cat</a>',
        },
      ],
      new Set(["/best/known", "/category/pet-hair"])
    );
    expect(broken).toHaveLength(1);
    expect(broken[0].href).toBe("/best/gone");
    expect(broken[0].postId).toBe(1);
  });
});
