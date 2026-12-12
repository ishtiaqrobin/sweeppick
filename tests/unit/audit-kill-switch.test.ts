import { describe, it, expect } from "vitest";
import { applyAffiliateModeToHtml } from "@/lib/amazon-link";

const active = { affiliateMode: "active" as const, amazonTagUs: "example-20" };
const disabled = { affiliateMode: "disabled" as const, amazonTagUs: "example-20" };

describe("AUDIT: applyAffiliateModeToHtml (Kill Switch)", () => {
  it("AUDIT-K1: disabled mode strips tag from inline links", () => {
    const html = '<p><a href="https://www.amazon.com/dp/B0SWEEP001?tag=example-20">Buy</a></p>';
    const out = applyAffiliateModeToHtml(html, disabled);
    expect(out).not.toContain("tag=");
    expect(out).toContain("B0SWEEP001");
  });

  it("AUDIT-K2: active mode keeps tag", () => {
    const html = '<p><a href="https://www.amazon.com/dp/B0SWEEP001?tag=example-20">Buy</a></p>';
    const out = applyAffiliateModeToHtml(html, active);
    expect(out).toContain("tag=example-20");
  });

  it("AUDIT-K3: does not touch non-amazon links", () => {
    const html = '<p><a href="https://example.com/x?tag=example-20">x</a></p>';
    const out = applyAffiliateModeToHtml(html, disabled);
    expect(out).toContain("tag=example-20");
  });

  it("AUDIT-K4: handles multiple links", () => {
    const html =
      '<a href="https://www.amazon.com/dp/B0SWEEP001?tag=example-20">a</a>' +
      '<a href="https://www.amazon.co.uk/dp/B08XYZ1234?tag=example-20">b</a>';
    const out = applyAffiliateModeToHtml(html, disabled);
    expect(out.match(/tag=/g)).toBeNull();
  });

  it("AUDIT-K5: preserves other query params", () => {
    const html = '<a href="https://www.amazon.com/dp/B0SWEEP001?th=1&psc=1&tag=example-20">x</a>';
    const out = applyAffiliateModeToHtml(html, disabled);
    expect(out).toContain("th=1");
    expect(out).toContain("psc=1");
    expect(out).not.toContain("tag=");
  });

  it("AUDIT-K6: handles empty html", () => {
    expect(applyAffiliateModeToHtml("", active)).toBe("");
  });

  it("AUDIT-K7: handles html with no links", () => {
    const html = "<p>No links here</p>";
    expect(applyAffiliateModeToHtml(html, active)).toBe(html);
  });

  it("AUDIT-K8: handles single-quoted href", () => {
    const html = "<a href='https://www.amazon.com/dp/B0SWEEP001?tag=example-20'>x</a>";
    const out = applyAffiliateModeToHtml(html, disabled);
    expect(out).not.toContain("tag=");
  });

  it("AUDIT-K9: does not match lookalike domain amazon.com.evil.com", () => {
    const html = '<a href="https://amazon.com.evil.com/dp/B0SWEEP001?tag=example-20">x</a>';
    const out = applyAffiliateModeToHtml(html, disabled);
    // Should NOT be modified because it's not a real amazon domain
    expect(out).toContain("tag=example-20");
  });
});
