import { describe, expect, it } from "vitest";
import {
  applyAffiliateModeToHtml,
  buildAmazonUrl,
  buildAmazonUrlForCountry,
  extractAsin,
} from "@/lib/amazon-link";

describe("amazon-link (Affiliate Safety Center Kill Switch)", () => {
  it("extracts 10-char ASIN from Amazon URLs and raw ASINs", () => {
    expect(extractAsin("https://www.amazon.com/dp/B0SWEEP001?tag=example-20")).toBe(
      "B0SWEEP001"
    );
    expect(
      extractAsin("https://www.amazon.com/Example-Vacuum/gp/product/b0sweep001/ref=as_li")
    ).toBe("B0SWEEP001");
    expect(extractAsin("B0SWEEP001")).toBe("B0SWEEP001");
    expect(extractAsin("https://www.amazon.com/s?k=vacuum")).toBeNull();
  });

  it("includes or strips ?tag= based on affiliateMode", () => {
    expect(
      buildAmazonUrl("B0SWEEP001", { affiliateMode: "active", amazonTagUs: "example-20" })
    ).toBe("https://www.amazon.com/dp/B0SWEEP001?tag=example-20");

    expect(
      buildAmazonUrl("B0SWEEP001", { affiliateMode: "disabled", amazonTagUs: "example-20" })
    ).toBe("https://www.amazon.com/dp/B0SWEEP001");

    expect(
      buildAmazonUrlForCountry(
        "B0SWEEP001",
        { affiliateMode: "active", amazonTagUs: "example-20", amazonTagUk: "example-21" },
        "uk"
      )
    ).toBe("https://www.amazon.co.uk/dp/B0SWEEP001?tag=example-21");
  });

  it("strips tags from ALL inline body HTML links when Kill Switch is disabled and restores when active", () => {
    const sampleHtml = `
      <p>Buy the <a href="https://www.amazon.com/dp/B0SWEEP001?tag=example-20&amp;th=1" rel="nofollow sponsored noopener">Example Robot Vacuum</a>
      or <a href="https://www.amazon.co.uk/dp/B08XYZ1234?tag%3Doldtag-21">UK version</a>.</p>
    `;

    const disabledHtml = applyAffiliateModeToHtml(sampleHtml, {
      affiliateMode: "disabled",
      amazonTagUs: "example-20",
      amazonTagUk: "example-21",
    });

    expect(disabledHtml).not.toContain("tag=");
    expect(disabledHtml).not.toContain("tag%3D");
    expect(disabledHtml).toContain("https://www.amazon.com/dp/B0SWEEP001?th=1");
    expect(disabledHtml).toContain("https://www.amazon.co.uk/dp/B08XYZ1234");

    const reEnabledHtml = applyAffiliateModeToHtml(disabledHtml, {
      affiliateMode: "active",
      amazonTagUs: "example-20",
      amazonTagUk: "example-21",
    });

    expect(reEnabledHtml).toContain("tag=example-20");
    expect(reEnabledHtml).toContain("tag=example-21");
  });
});

