import { describe, expect, it } from "vitest";
import { filterExistingCategoryIds } from "@/db/queries/categories";
import { updatePostInputSchema } from "@/lib/validators";

/**
 * Regression: category chips were keyed by NAME, so duplicate names
 * (two "Guides" rows) toggled together, and name→slug resolution on
 * update always returned the first matching row — reassignment to the
 * other duplicate never persisted. The editor now submits categoryIds.
 */
describe("filterExistingCategoryIds", () => {
  it("keeps exact IDs, including the second of two same-name categories", () => {
    // ids 5 and 15 are both named "Guides"; picking 15 must stay 15.
    expect(filterExistingCategoryIds([15], [5, 15, 3])).toEqual([15]);
    expect(filterExistingCategoryIds([5, 15], [5, 15])).toEqual([5, 15]);
  });

  it("dedupes and drops unknown/stale IDs", () => {
    expect(filterExistingCategoryIds([3, 3, 999, 5], [3, 5])).toEqual([3, 5]);
  });

  it("empty array clears all links", () => {
    expect(filterExistingCategoryIds([], [1, 2])).toEqual([]);
  });
});

describe("updatePostInputSchema categoryIds", () => {
  it("accepts exact category IDs", () => {
    const parsed = updatePostInputSchema.parse({ categoryIds: [15] });
    expect(parsed.categoryIds).toEqual([15]);
  });

  it("omitted categoryIds stays undefined (PATCH must not wipe links)", () => {
    const parsed = updatePostInputSchema.parse({ title: "Hello world" });
    expect(parsed.categoryIds).toBeUndefined();
  });

  it("explicit empty array is preserved (clear all categories)", () => {
    const parsed = updatePostInputSchema.parse({ categoryIds: [] });
    expect(parsed.categoryIds).toEqual([]);
  });

  it("rejects non-positive IDs", () => {
    expect(updatePostInputSchema.safeParse({ categoryIds: [0] }).success).toBe(false);
  });
});
