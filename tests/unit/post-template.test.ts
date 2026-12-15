import { describe, expect, it } from "vitest";
import {
  categoryScorecard,
  comparisonVerdict,
  formatHowToStepsText,
  headToHeadRows,
  parseHowToStepsText,
  productSpecRows,
} from "@/lib/post-template";
import { buildPostJsonLdGraph } from "@/lib/schema-jsonld";
import { createPostInputSchema, updatePostInputSchema } from "@/lib/validators";

const a = {
  asin: "B000000001",
  name: "Alpha",
  editorialScore: 4.6,
  navigationType: "lidar",
  mopType: "roller",
  dockFunctions: ["self-empty", "mop-wash"],
  batteryMinutes: 180,
  dustbinMl: 400,
  heightCm: 9.5,
  noiseDb: 62,
  suctionPa: 10000,
  floorTypes: ["hardwood", "low-pile-carpet"],
  specs: { "Brush type": "Anti-tangle" },
};
const b = {
  asin: "B000000002",
  name: "Beta",
  editorialScore: 4.2,
  navigationType: "vslam-camera",
  mopType: "drag-pad",
  dockFunctions: ["charging-only"],
  batteryMinutes: 120,
  dustbinMl: 600,
  heightCm: 8.5,
  noiseDb: 58,
  suctionPa: 20000,
};

describe("comparisonVerdict", () => {
  it("higher editorial score wins", () => {
    expect(comparisonVerdict(a, b).winnerIndex).toBe(0);
    expect(comparisonVerdict(b, a).winnerIndex).toBe(1);
  });
  it("tie or missing scores = depends, never fake winner", () => {
    expect(comparisonVerdict(a, { ...b, editorialScore: 4.6 }).winnerIndex).toBeNull();
    expect(
      comparisonVerdict({ asin: a.asin, name: "X" }, { asin: b.asin, name: "Y" }).winnerIndex
    ).toBeNull();
  });
});

describe("headToHeadRows", () => {
  it("highlights objectively better numbers, lower height/noise wins", () => {
    const rows = headToHeadRows(a, b);
    const byLabel = Object.fromEntries(rows.map((r) => [r.label, r]));
    expect(byLabel["Sweep Pick Score"].betterIndex).toBe(0);
    expect(byLabel["Battery (claimed)"].betterIndex).toBe(0);
    expect(byLabel["Dustbin"].betterIndex).toBe(1);
    expect(byLabel["Height"].betterIndex).toBe(1);
    expect(byLabel["Noise (claimed)"].betterIndex).toBe(1);
  });
  it("never highlights claimed suction", () => {
    const row = headToHeadRows(a, b).find((r) => r.label.startsWith("Suction"));
    expect(row?.betterIndex).toBeNull();
  });
  it("hides rows neither product states", () => {
    expect(headToHeadRows(a, b).some((r) => r.label === "Water tank")).toBe(false);
  });
});

describe("categoryScorecard", () => {
  it("derives category winners from structured fields", () => {
    const rows = categoryScorecard(a, b);
    const byCat = Object.fromEntries(rows.map((r) => [r.category, r]));
    expect(byCat["Navigation"].winnerIndex).toBe(0);
    expect(byCat["Dock automation"].winnerIndex).toBe(0);
    expect(byCat["Mop system"].winnerIndex).toBe(0);
    expect(byCat["Battery (claimed)"].winnerIndex).toBe(0);
  });
  it("skips categories with no data", () => {
    expect(categoryScorecard(a, b).some((r) => r.category === "Pet hair")).toBe(false);
  });
});

describe("productSpecRows", () => {
  it("includes floor types and specs record, omits empty", () => {
    const rows = Object.fromEntries(productSpecRows(a));
    expect(rows["Floor types"]).toBe("Hardwood, Low-pile carpet");
    expect(rows["Brush type"]).toBe("Anti-tangle");
    expect(rows["Water tank"]).toBeUndefined();
  });
});

describe("howToSteps text round-trip", () => {
  it("parses Title | text and bare lines", () => {
    const steps = parseHowToStepsText("Clean contacts | Wipe them dry.\nReseat the robot");
    expect(steps).toEqual([
      { name: "Clean contacts", text: "Wipe them dry." },
      { name: "Reseat the robot", text: "Reseat the robot" },
    ]);
    expect(parseHowToStepsText(formatHowToStepsText(steps))).toEqual(steps);
  });
});

describe("validators howToSteps", () => {
  const base = {
    title: "How to clean the dock",
    postType: "howto",
    contentHtml: "<p>Steps below for cleaning the dock properly.</p>",
  };
  it("create defaults to [], accepts steps", () => {
    expect(createPostInputSchema.parse(base).howToSteps).toEqual([]);
    const parsed = createPostInputSchema.parse({
      ...base,
      howToSteps: [{ name: "Wipe", text: "Wipe the contacts." }],
    });
    expect(parsed.howToSteps).toHaveLength(1);
  });
  it("update omitting howToSteps does not wipe (no default)", () => {
    const parsed = updatePostInputSchema.parse({ title: "New title here" });
    expect(parsed.howToSteps).toBeUndefined();
    expect(parsed.products).toBeUndefined();
    expect(parsed.faqs).toBeUndefined();
  });
});

describe("QAPage schema", () => {
  it("qa posts emit QAPage instead of FAQPage", () => {
    const graph = buildPostJsonLdGraph({
      title: "Do robot vacuums work on carpet?",
      slug: "robot-vacuums-carpet",
      postType: "qa",
      routePrefix: "guides",
      updatedAt: 1765000000,
      faqs: [{ question: "Do they work on carpet?", answer: "Yes, low pile best." }],
    })["@graph"] as Array<Record<string, unknown>>;
    expect(graph.some((n) => n["@type"] === "QAPage")).toBe(true);
    expect(graph.some((n) => n["@type"] === "FAQPage")).toBe(false);
  });
  it("howto posts emit HowTo steps", () => {
    const graph = buildPostJsonLdGraph({
      title: "How to clean the dock",
      slug: "clean-the-dock",
      postType: "howto",
      routePrefix: "how-to",
      updatedAt: 1765000000,
      howToSteps: [{ name: "Wipe", text: "Wipe the contacts." }],
    })["@graph"] as Array<Record<string, unknown>>;
    const node = graph.find((n) => n["@type"] === "HowTo");
    expect(node).toBeTruthy();
    expect((node?.step as unknown[]).length).toBe(1);
  });
});
