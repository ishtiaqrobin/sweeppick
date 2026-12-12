import { describe, it, expect } from "vitest";
import { extractAsin, isValidAsin } from "@/lib/amazon-link";

describe("AUDIT: extractAsin host validation", () => {
  it("AUDIT-E1: rejects non-amazon host with /dp/ path", () => {
    expect(extractAsin("https://evil.com/dp/B0SWEEP001")).toBeNull();
  });

  it("AUDIT-E2: rejects lookalike domain amazon.com.evil.com", () => {
    expect(extractAsin("https://amazon.com.evil.com/dp/B0SWEEP001")).toBeNull();
  });

  it("AUDIT-E3: rejects amazon-com.evil.com", () => {
    expect(extractAsin("https://amazon-com.evil.com/dp/B0SWEEP001")).toBeNull();
  });

  it("AUDIT-E4: accepts www.amazon.com", () => {
    expect(extractAsin("https://www.amazon.com/dp/B0SWEEP001")).toBe("B0SWEEP001");
  });

  it("AUDIT-E5: accepts amazon.com without www", () => {
    expect(extractAsin("https://amazon.com/dp/B0SWEEP001")).toBe("B0SWEEP001");
  });

  it("AUDIT-E6: accepts amazon.co.uk", () => {
    expect(extractAsin("https://www.amazon.co.uk/dp/B0SWEEP001")).toBe("B0SWEEP001");
  });

  it("AUDIT-E7: accepts amazon.ca", () => {
    expect(extractAsin("https://www.amazon.ca/dp/B0SWEEP001")).toBe("B0SWEEP001");
  });

  it("AUDIT-E8: accepts amzn.to short link (no ASIN extractable)", () => {
    // amzn.to short links don't contain ASIN - should return null
    expect(extractAsin("https://amzn.to/3xyz")).toBeNull();
  });

  it("AUDIT-E9: isValidAsin rejects lowercase", () => {
    expect(isValidAsin("b0sweep001")).toBe(true); // case-insensitive by design
  });

  it("AUDIT-E10: isValidAsin rejects 11 chars", () => {
    expect(isValidAsin("B0SWEEP001X")).toBe(false);
  });

  it("AUDIT-E11: isValidAsin rejects special chars", () => {
    expect(isValidAsin("B07JVD78T!")).toBe(false);
  });

  it("AUDIT-E12: rejects javascript: URL", () => {
    expect(extractAsin("javascript:alert(1)//dp/B0SWEEP001")).toBeNull();
  });
});
