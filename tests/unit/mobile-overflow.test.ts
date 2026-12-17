import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";

/**
 * Regression tests for the mobile horizontal-overflow bug.
 *
 * Root cause: Tailwind's `.sr-only` is `position: absolute`. Placed inside a
 * table cell, it took its containing block from the initial containing block
 * (the viewport) because no ancestor was positioned. That box lives OUTSIDE
 * the box tree, so `overflow-x: clip` on <html>/<body> could not clip it and
 * it widened the document: a 380px viewport reported scrollWidth 535px,
 * giving 155px of horizontal page scroll. Only posts containing a table were
 * affected, because only they render an `.sr-only` inside a scroll wrapper.
 *
 * These tests assert the CSS invariants that keep it fixed.
 */

const ROOT = path.resolve(import.meta.dirname, "../..");
const CSS = fs.readFileSync(path.join(ROOT, "src/app/globals.css"), "utf8");
const ARTICLE = fs.readFileSync(
  path.join(ROOT, "src/components/public/article-layout.tsx"),
  "utf8"
);

/** Returns the declaration block for the first top-level rule matching `selector`. */
function ruleBlock(selector: string): string {
  const pattern = new RegExp(
    `(^|\\n)\\s*${selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s*\\{([^}]*)\\}`,
    "m"
  );
  const match = CSS.match(pattern);
  return match ? match[2] : "";
}

describe("REGRESSION: mobile horizontal overflow from absolutely-positioned children", () => {
  it("R-1: <body> is a containing block (position: relative)", () => {
    // Without this, abspos elements with no positioned ancestor resolve
    // against the viewport and escape every `overflow` clip.
    const bodyBlocks = [...CSS.matchAll(/(^|\n)\s*body\s*\{([^}]*)\}/g)].map((m) => m[2]);
    const hasRelative = bodyBlocks.some((block) =>
      /position\s*:\s*relative/.test(block)
    );
    expect(hasRelative).toBe(true);
  });

  it("R-2: .abw-table-wrap is a containing block for its abspos children", () => {
    // An `overflow` box can only clip descendants whose containing block is
    // inside it — so a scroll wrapper must itself be positioned.
    const block = ruleBlock(".abw-table-wrap");
    expect(block).not.toBe("");
    expect(block).toMatch(/position\s*:\s*relative/);
    expect(block).toMatch(/overflow-x\s*:\s*auto/);
  });

  it("R-3: every horizontal scroll container in the article is positioned", () => {
    // Any element declared so it scrolls sideways must also establish a
    // containing block, or its abspos children leak out of the clip.
    const offenders = ARTICLE.split("\n")
      .map((line, i) => ({ line, no: i + 1 }))
      .filter((l) => /overflow-x-(auto|scroll)/.test(l.line))
      .filter((l) => !/\brelative\b/.test(l.line))
      .map((l) => `line ${l.no}: ${l.line.trim()}`);

    expect(offenders).toEqual([]);
  });

  it("R-4: tables inside .abw-table-wrap stay `display: table` on mobile", () => {
    // A `display: block` table cannot scroll its own rows and loses
    // `width: 100%` column sizing; the wrapper must do the scrolling.
    const mobile =
      CSS.match(/@media \(max-width: 767px\)\s*\{([\s\S]*?)\n\}/)?.[1] ?? "";
    expect(mobile).toMatch(/\.abw-table-wrap\s*>\s*\.abw-table\s*\{[^}]*display\s*:\s*table/);
    expect(mobile).toMatch(/\.abw-table-wrap\s*>\s*\.abw-table\s*\{[^}]*overflow-x\s*:\s*visible/);
  });

  it("R-5: unwrapped legacy tables still get their own overflow on mobile", () => {
    // Writer-generated post HTML emits `<table class="abw-table">` with no
    // wrapper, so the table must become the scroll container itself.
    const mobile =
      CSS.match(/@media \(max-width: 767px\)\s*\{([\s\S]*?)\n\}/)?.[1] ?? "";
    const tableRule = mobile.match(/\.abw-content\s+\.abw-table\s*\{([^}]*)\}/)?.[1] ?? "";
    expect(tableRule).toMatch(/display\s*:\s*block/);
    expect(tableRule).toMatch(/overflow-x\s*:\s*auto/);
  });

  it("R-6: page-level overflow stays clipped as a last-resort safeguard", () => {
    // Declared on the shared `html, body` rule, not on `html` alone.
    const shared = CSS.match(/html,\s*\n?\s*body\s*\{([^}]*)\}/)?.[1] ?? "";
    expect(shared).toMatch(/overflow-x\s*:\s*clip/);
  });
});
