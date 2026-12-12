import { describe, it, expect } from "vitest";
import {
  extractAsin,
  isValidAsin,
  rewriteAmazonHref,
  applyAffiliateModeToHtml,
} from "@/lib/amazon-link";

describe("M2-AUDIT: extractAsin host validation (BUG-002 fix verification)", () => {
  it("rejects evil.com/dp/ASIN", () => {
    expect(extractAsin("https://evil.com/dp/B0SWEEP001")).toBeNull();
  });

  it("rejects amazon.com.evil.com", () => {
    expect(extractAsin("https://amazon.com.evil.com/dp/B0SWEEP001")).toBeNull();
  });

  it("rejects amazon-com.evil.com", () => {
    expect(extractAsin("https://amazon-com.evil.com/dp/B0SWEEP001")).toBeNull();
  });

  it("rejects javascript: URL", () => {
    expect(extractAsin("javascript:alert(1)//dp/B0SWEEP001")).toBeNull();
  });

  it("rejects example.com/product/ASIN", () => {
    expect(extractAsin("https://example.com/product/B0SWEEP001")).toBeNull();
  });

  it("accepts www.amazon.com", () => {
    expect(extractAsin("https://www.amazon.com/dp/B0SWEEP001")).toBe("B0SWEEP001");
  });

  it("accepts amazon.com", () => {
    expect(extractAsin("https://amazon.com/dp/B0SWEEP001")).toBe("B0SWEEP001");
  });

  it("accepts amazon.co.uk", () => {
    expect(extractAsin("https://www.amazon.co.uk/dp/B0SWEEP001")).toBe("B0SWEEP001");
  });

  it("accepts amazon.ca", () => {
    expect(extractAsin("https://www.amazon.ca/dp/B0SWEEP001")).toBe("B0SWEEP001");
  });

  it("accepts bare ASIN", () => {
    expect(extractAsin("B0SWEEP001")).toBe("B0SWEEP001");
  });

  it("rejects 9-char ASIN", () => {
    expect(isValidAsin("B07JVD78T")).toBe(false);
  });

  it("rejects 11-char ASIN", () => {
    expect(isValidAsin("B0SWEEP001X")).toBe(false);
  });
});

describe("M2-AUDIT: rewriteAmazonHref host safety", () => {
  const active = { affiliateMode: "active" as const, amazonTagUs: "example-20" };

  it("does not rewrite evil.com lookalike", () => {
    const out = rewriteAmazonHref("https://amazon.com.evil.com/dp/B0SWEEP001", active);
    expect(out).not.toContain("example-20");
  });

  it("rewrites real amazon link", () => {
    const out = rewriteAmazonHref("https://www.amazon.com/dp/B0SWEEP001", active);
    expect(out).toContain("example-20");
  });
});

describe("M2-AUDIT: applyAffiliateModeToHtml lookalike safety", () => {
  const disabled = { affiliateMode: "disabled" as const, amazonTagUs: "example-20" };

  it("does not strip tag from lookalike domain", () => {
    const html = '<a href="https://amazon.com.evil.com/dp/B0SWEEP001?tag=example-20">x</a>';
    const out = applyAffiliateModeToHtml(html, disabled);
    expect(out).toContain("tag=example-20");
  });

  it("strips tag from real amazon link", () => {
    const html = '<a href="https://www.amazon.com/dp/B0SWEEP001?tag=example-20">x</a>';
    const out = applyAffiliateModeToHtml(html, disabled);
    expect(out).not.toContain("tag=");
  });
});
