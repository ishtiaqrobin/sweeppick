import { describe, it, expect } from "vitest";
import { processPostHtml, sanitizeHtml, fixAffiliateLinks } from "@/lib/post-processor";

describe("AUDIT: post-processor security & correctness", () => {
  it("AUDIT-1: strips javascript: URLs from links", () => {
    const out = sanitizeHtml('<a href="javascript:alert(1)">x</a>');
    expect(out).not.toContain("javascript:");
  });

  it("AUDIT-2: strips onerror from images", () => {
    const out = sanitizeHtml('<img src="x" onerror="alert(1)">');
    expect(out).not.toContain("onerror");
  });

  it("AUDIT-3: strips <script> tags", () => {
    const out = sanitizeHtml("<p>ok</p><script>alert(1)</script>");
    expect(out).not.toContain("<script");
  });

  it("AUDIT-4: keeps style attribute (needed for .abw mapping)", () => {
    const out = sanitizeHtml('<div style="text-align:center">x</div>');
    expect(out).toContain("style=");
  });

  it("AUDIT-5: enforces rel on amazon.com links", () => {
    const out = fixAffiliateLinks('<a href="https://www.amazon.com/dp/B0SWEEP001">buy</a>');
    expect(out).toContain('rel="nofollow sponsored noopener"');
    expect(out).toContain('target="_blank"');
  });

  it("AUDIT-6: enforces rel on amazon.co.uk links", () => {
    const out = fixAffiliateLinks('<a href="https://www.amazon.co.uk/dp/B0SWEEP001">buy</a>');
    expect(out).toContain('rel="nofollow sponsored noopener"');
  });

  it("AUDIT-7: enforces rel on amazon.ca links", () => {
    const out = fixAffiliateLinks('<a href="https://www.amazon.ca/dp/B0SWEEP001">buy</a>');
    expect(out).toContain('rel="nofollow sponsored noopener"');
  });

  it("AUDIT-8: does NOT touch non-amazon links", () => {
    const out = fixAffiliateLinks('<a href="https://example.com">x</a>');
    expect(out).not.toContain("sponsored");
  });

  it("AUDIT-9: strips inline background/color that break dark mode", () => {
    const out = processPostHtml(
      '<div style="background: white; color: #111; padding: 10px">x</div>'
    );
    expect(out.contentHtml).not.toContain("background: white");
    expect(out.contentHtml).not.toContain("color: #111");
    expect(out.contentHtml).toContain("padding");
  });

  it("AUDIT-10: extracts TOC from h2/h3", () => {
    const out = processPostHtml("<h2>First Section</h2><p>a</p><h3>Sub</h3><p>b</p>");
    expect(out.toc).toHaveLength(2);
    expect(out.toc[0].text).toBe("First Section");
    expect(out.toc[1].level).toBe(3);
  });

  it("AUDIT-11: deduplicates duplicate heading IDs", () => {
    const out = processPostHtml("<h2>Same</h2><h2>Same</h2>");
    const ids = out.toc.map((t) => t.id);
    expect(new Set(ids).size).toBe(2);
  });

  it("AUDIT-12: counts words and reading time", () => {
    const out = processPostHtml("<p>" + "word ".repeat(500) + "</p>");
    expect(out.wordCount).toBeGreaterThan(400);
    expect(out.readingTimeMin).toBeGreaterThanOrEqual(1);
  });

  it("AUDIT-13: handles empty input gracefully", () => {
    const out = processPostHtml("");
    expect(out.contentHtml).toBe("");
    expect(out.toc).toHaveLength(0);
    expect(out.wordCount).toBe(0);
  });

  it("AUDIT-14: preserves data-asin attribute", () => {
    const out = sanitizeHtml('<div data-asin="B0SWEEP001">x</div>');
    expect(out).toContain("data-asin");
  });

  it("AUDIT-15: strips iframe (YouTube must be handled separately)", () => {
    const out = sanitizeHtml('<iframe src="https://youtube.com/embed/x"></iframe>');
    expect(out).not.toContain("<iframe");
  });
});
