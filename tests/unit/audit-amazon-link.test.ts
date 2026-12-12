import { describe, it, expect } from "vitest";
import {
  buildAmazonUrl,
  buildAmazonUrlForCountry,
  rewriteAmazonHref,
  extractAsin,
} from "@/lib/amazon-link";

const activeSettings = {
  affiliateMode: "active" as const,
  amazonTagUs: "example-20",
  amazonTagUk: "example-21",
  amazonTagCa: "example-22",
};

const disabledSettings = { ...activeSettings, affiliateMode: "disabled" as const };

describe("AUDIT: amazon-link edge cases", () => {
  it("AUDIT-L1: disabled mode strips tag", () => {
    expect(buildAmazonUrl("B0SWEEP001", disabledSettings)).toBe(
      "https://www.amazon.com/dp/B0SWEEP001"
    );
  });

  it("AUDIT-L2: active mode adds tag", () => {
    expect(buildAmazonUrl("B0SWEEP001", activeSettings)).toBe(
      "https://www.amazon.com/dp/B0SWEEP001?tag=example-20"
    );
  });

  it("AUDIT-L3: empty tag falls back to no-tag URL", () => {
    const s = { ...activeSettings, amazonTagUs: "" };
    expect(buildAmazonUrl("B0SWEEP001", s)).toBe("https://www.amazon.com/dp/B0SWEEP001");
  });

  it("AUDIT-L4: lowercase asin is uppercased", () => {
    expect(buildAmazonUrl("b0sweep001", activeSettings)).toContain("B0SWEEP001");
  });

  it("AUDIT-L5: tag with special chars is URL-encoded", () => {
    const s = { ...activeSettings, amazonTagUs: "tag&evil=1" };
    const url = buildAmazonUrl("B0SWEEP001", s);
    expect(url).toContain("tag%26evil%3D1");
    expect(url).not.toContain("&evil=1");
  });

  it("AUDIT-L6: UK country uses UK tag", () => {
    expect(buildAmazonUrlForCountry("B0SWEEP001", activeSettings, "uk")).toBe(
      "https://www.amazon.co.uk/dp/B0SWEEP001?tag=example-21"
    );
  });

  it("AUDIT-L7: CA country uses CA tag", () => {
    expect(buildAmazonUrlForCountry("B0SWEEP001", activeSettings, "ca")).toBe(
      "https://www.amazon.ca/dp/B0SWEEP001?tag=example-22"
    );
  });

  it("AUDIT-L8: UK falls back to US tag if UK tag missing", () => {
    const s = { ...activeSettings, amazonTagUk: "" };
    expect(buildAmazonUrlForCountry("B0SWEEP001", s, "uk")).toContain("tag=example-20");
  });

  it("AUDIT-L9: extractAsin from /dp/ URL", () => {
    expect(extractAsin("https://www.amazon.com/dp/B0SWEEP001?th=1")).toBe("B0SWEEP001");
  });

  it("AUDIT-L10: extractAsin from /gp/product/ URL", () => {
    expect(extractAsin("https://www.amazon.com/gp/product/B0SWEEP001")).toBe("B0SWEEP001");
  });

  it("AUDIT-L11: extractAsin returns null for non-amazon URL", () => {
    expect(extractAsin("https://example.com/product/B0SWEEP001")).toBeNull();
  });

  it("AUDIT-L12: extractAsin rejects 9-char ASIN", () => {
    expect(extractAsin("https://www.amazon.com/dp/B07JVD78T")).toBeNull();
  });

  it("AUDIT-L13: rewriteAmazonHref preserves non-amazon links", () => {
    const out = rewriteAmazonHref("https://example.com/x", activeSettings);
    expect(out).toBe("https://example.com/x");
  });

  it("AUDIT-L14: rewriteAmazonHref replaces existing tag", () => {
    const out = rewriteAmazonHref(
      "https://www.amazon.com/dp/B0SWEEP001?tag=oldtag-20",
      activeSettings
    );
    expect(out).toContain("tag=example-20");
    expect(out).not.toContain("oldtag-20");
  });

  it("AUDIT-L15: rewriteAmazonHref in disabled mode strips tag", () => {
    const out = rewriteAmazonHref(
      "https://www.amazon.com/dp/B0SWEEP001?tag=oldtag-20",
      disabledSettings
    );
    expect(out).not.toContain("tag=");
  });

  it("AUDIT-L16: rewriteAmazonHref handles &amp; encoded URLs", () => {
    const out = rewriteAmazonHref(
      "https://www.amazon.com/dp/B0SWEEP001?th=1&amp;tag=oldtag-20",
      activeSettings
    );
    expect(out).toContain("tag=example-20");
  });

  it("AUDIT-L17: rewriteAmazonHref handles %3D encoded tag", () => {
    const out = rewriteAmazonHref(
      "https://www.amazon.com/dp/B0SWEEP001?tag%3Doldtag-20",
      activeSettings
    );
    expect(out).toContain("example-20");
  });
});
