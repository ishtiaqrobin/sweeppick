import { describe, expect, it } from "vitest";
import { normalizePostSlug, resolveUniqueSlug, slugify } from "@/lib/slug";

describe("slug normalization & reserved path protection", () => {
  it("strips diacritics and punctuation cleanly", () => {
    expect(slugify("RoboVac Café Édition (2026)!")).toBe(
      "robovac-cafe-edition-2026"
    );
  });

  it("prevents redundant double route prefixes like /best/best-* and /how-to/how-to-*", () => {
    expect(normalizePostSlug("Best Robot Vacuums for Pet Hair", "roundup")).toBe(
      "robot-vacuums-for-pet-hair"
    );
    expect(normalizePostSlug("How to Map Your Home for a Robot Vacuum", "howto")).toBe(
      "map-your-home-for-a-robot-vacuum"
    );
    expect(normalizePostSlug("Example Vacuum X1 Review", "review")).toBe(
      "example-vacuum-x1"
    );
  });

  it("protects reserved slugs and appends numeric suffixes on collisions", () => {
    expect(normalizePostSlug("admin", "info")).toBe("admin-post");
    expect(
      resolveUniqueSlug("robot-vacuums", ["robot-vacuums", "robot-vacuums-2"])
    ).toBe("robot-vacuums-3");
  });
});

