import type { SchemaProductItem } from "./schema-jsonld";

/**
 * Pure helpers for the non-roundup post templates (review / comparison /
 * troubleshooting / how-to). Everything here derives only from structured
 * fields already stored on the post — no invented verdicts: a comparison
 * "winner" exists only when editorial scores actually differ, and spec
 * highlights only where numbers are objectively comparable. Suction (Pa) is
 * deliberately never highlighted: claimed Pa does not predict pickup.
 */

export interface HowToStep {
  name: string;
  text: string;
}

/** Editor textarea format: one step per line, "Step title | step text". */
export function parseHowToStepsText(raw: string): HowToStep[] {
  return raw
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const sep = line.indexOf("|");
      if (sep === -1) {
        return { name: line.slice(0, 120), text: line };
      }
      const name = line.slice(0, sep).trim();
      const text = line.slice(sep + 1).trim();
      return { name: name || text.slice(0, 120), text: text || name };
    })
    .filter((s) => s.name && s.text);
}

export function formatHowToStepsText(steps: HowToStep[]): string {
  return steps.map((s) => `${s.name} | ${s.text}`).join("\n");
}

export function editorialScoreOf(prod: SchemaProductItem): number | null {
  const score = prod.editorialScore ?? prod.rating;
  return typeof score === "number" && score > 0 ? score : null;
}

export interface ComparisonVerdict {
  /** Index into the two compared products, or null when it honestly depends. */
  winnerIndex: 0 | 1 | null;
  reason: string;
}

/**
 * Overall winner from Sweep Pick editorial scores only. Tie or missing
 * scores => no winner ("depends"), never a template-declared winner.
 */
export function comparisonVerdict(
  a: SchemaProductItem,
  b: SchemaProductItem
): ComparisonVerdict {
  const scoreA = editorialScoreOf(a);
  const scoreB = editorialScoreOf(b);
  if (scoreA !== null && scoreB !== null && scoreA !== scoreB) {
    const winnerIndex = scoreA > scoreB ? 0 : 1;
    const winner = winnerIndex === 0 ? a : b;
    const loser = winnerIndex === 0 ? b : a;
    return {
      winnerIndex,
      reason: `${winner.name} scores ${Math.max(scoreA, scoreB).toFixed(1)}/5 on our editorial score vs ${Math.min(scoreA, scoreB).toFixed(1)}/5 for ${loser.name}.`,
    };
  }
  return {
    winnerIndex: null,
    reason:
      scoreA !== null && scoreB !== null
        ? `Both score ${scoreA.toFixed(1)}/5 on our editorial score — the right pick depends on your home.`
        : "Neither model has a clear editorial-score edge — the right pick depends on your home.",
  };
}

const FLOOR_TYPE_LABELS: Record<string, string> = {
  hardwood: "Hardwood",
  tile: "Tile",
  laminate: "Laminate",
  "low-pile-carpet": "Low-pile carpet",
  "high-pile-carpet": "High-pile carpet",
  mixed: "Mixed floors",
};

export function floorTypeLabel(value: string): string {
  return FLOOR_TYPE_LABELS[value] || value;
}

/** Full spec rows for one product; empty fields omitted. Includes floorTypes + specs record (B9). */
export function productSpecRows(prod: SchemaProductItem): Array<[string, string]> {
  const rows: Array<[string, string]> = [];
  if (prod.brand) rows.push(["Brand", prod.brand]);
  if (prod.model) rows.push(["Model", prod.model]);
  const score = editorialScoreOf(prod);
  if (score !== null) rows.push(["Sweep Pick Score", `${score.toFixed(1)} / 5.0`]);
  if (prod.suctionPa) rows.push(["Suction (claimed)", `${prod.suctionPa.toLocaleString()} Pa`]);
  if (prod.navigationType) rows.push(["Navigation", prod.navigationType]);
  if (prod.obstacleAvoidance) rows.push(["Obstacle avoidance", prod.obstacleAvoidance]);
  if (prod.mopType && prod.mopType !== "none") rows.push(["Mop", prod.mopType]);
  if (prod.dockFunctions?.length) rows.push(["Dock", prod.dockFunctions.join(", ")]);
  if (prod.batteryMinutes) rows.push(["Battery (claimed)", `${prod.batteryMinutes} min`]);
  if (prod.dustbinMl) rows.push(["Dustbin", `${prod.dustbinMl} ml`]);
  if (prod.waterTankMl) rows.push(["Water tank", `${prod.waterTankMl} ml`]);
  if (prod.heightCm) rows.push(["Height", `${prod.heightCm} cm`]);
  if (prod.noiseDb) rows.push(["Noise (claimed)", `${prod.noiseDb} dB`]);
  if (prod.floorTypes?.length)
    rows.push(["Floor types", prod.floorTypes.map(floorTypeLabel).join(", ")]);
  if (prod.petHairSuitability) rows.push(["Pet hair", prod.petHairSuitability]);
  if (prod.appVoiceSupport) rows.push(["App / voice", prod.appVoiceSupport]);
  if (prod.bestFor) rows.push(["Best for", prod.bestFor]);
  if (prod.specs) {
    for (const [label, value] of Object.entries(prod.specs)) {
      if (label.trim() && value?.trim()) rows.push([label, value]);
    }
  }
  return rows;
}

export interface HeadToHeadRow {
  label: string;
  values: [string | null, string | null];
  /** Side with the objectively better number, or null (tie / not comparable). */
  betterIndex: 0 | 1 | null;
}

function numericRow(
  label: string,
  a: number | null | undefined,
  b: number | null | undefined,
  format: (n: number) => string,
  higherWins: boolean
): HeadToHeadRow | null {
  if (!a && !b) return null;
  let betterIndex: 0 | 1 | null = null;
  if (a && b && a !== b) {
    betterIndex = (a > b) === higherWins ? 0 : 1;
  }
  return {
    label,
    values: [a ? format(a) : null, b ? format(b) : null],
    betterIndex,
  };
}

/**
 * Head-to-head spec rows. Highlight only objectively comparable numbers:
 * editorial score, battery, dustbin, water tank (higher wins), height and
 * noise (lower wins). Claimed suction is shown but never highlighted.
 */
export function headToHeadRows(
  a: SchemaProductItem,
  b: SchemaProductItem
): HeadToHeadRow[] {
  const text = (label: string, va?: string | null, vb?: string | null): HeadToHeadRow | null =>
    va || vb ? { label, values: [va || null, vb || null], betterIndex: null } : null;

  const rows: Array<HeadToHeadRow | null> = [
    numericRow("Sweep Pick Score", editorialScoreOf(a), editorialScoreOf(b), (n) => `${n.toFixed(1)}/5`, true),
    text("Navigation", a.navigationType, b.navigationType),
    text("Obstacle avoidance", a.obstacleAvoidance, b.obstacleAvoidance),
    text("Mop", a.mopType !== "none" ? a.mopType : null, b.mopType !== "none" ? b.mopType : null),
    text(
      "Dock",
      a.dockFunctions?.length ? a.dockFunctions.join(", ") : null,
      b.dockFunctions?.length ? b.dockFunctions.join(", ") : null
    ),
    numericRow("Battery (claimed)", a.batteryMinutes, b.batteryMinutes, (n) => `${n} min`, true),
    numericRow("Dustbin", a.dustbinMl, b.dustbinMl, (n) => `${n} ml`, true),
    numericRow("Water tank", a.waterTankMl, b.waterTankMl, (n) => `${n} ml`, true),
    numericRow("Height", a.heightCm, b.heightCm, (n) => `${n} cm`, false),
    numericRow("Noise (claimed)", a.noiseDb, b.noiseDb, (n) => `${n} dB`, false),
    numericRow("Suction (claimed)", a.suctionPa, b.suctionPa, (n) => `${n.toLocaleString()} Pa`, true),
    text(
      "Floor types",
      a.floorTypes?.length ? a.floorTypes.map(floorTypeLabel).join(", ") : null,
      b.floorTypes?.length ? b.floorTypes.map(floorTypeLabel).join(", ") : null
    ),
    text("Pet hair", a.petHairSuitability, b.petHairSuitability),
    text("App / voice", a.appVoiceSupport, b.appVoiceSupport),
    text("Best for", a.bestFor, b.bestFor),
  ];

  // Suction highlight is misleading (claimed Pa ≠ pickup) — strip it.
  return rows
    .filter((r): r is HeadToHeadRow => r !== null)
    .map((r) => (r.label.startsWith("Suction") ? { ...r, betterIndex: null } : r));
}

export interface ScorecardRow {
  category: string;
  winnerIndex: 0 | 1 | null;
  detail: string;
}

const NAVIGATION_RANK: Record<string, number> = {
  "lidar-camera": 4,
  lidar: 3,
  "vslam-camera": 2,
  gyroscope: 1,
  "random-bump": 0,
  none: 0,
};

const MOP_RANK: Record<string, number> = {
  roller: 4,
  "rotating-pads": 3,
  "vibrating-pad": 2,
  "drag-pad": 1,
  none: 0,
};

function rankedRow(
  category: string,
  a: SchemaProductItem,
  b: SchemaProductItem,
  rankOf: (p: SchemaProductItem) => number | null,
  describe: (p: SchemaProductItem) => string | null
): ScorecardRow | null {
  const rankA = rankOf(a);
  const rankB = rankOf(b);
  if (rankA === null && rankB === null) return null;
  const descA = describe(a) || "not stated";
  const descB = describe(b) || "not stated";
  let winnerIndex: 0 | 1 | null = null;
  if (rankA !== null && rankB !== null && rankA !== rankB) {
    winnerIndex = rankA > rankB ? 0 : 1;
  } else if (rankA !== null && rankB === null) {
    winnerIndex = 0;
  } else if (rankB !== null && rankA === null) {
    winnerIndex = 1;
  }
  return { category, winnerIndex, detail: `${a.name}: ${descA} · ${b.name}: ${descB}` };
}

/**
 * Category scorecard derived from structured fields only. A category is
 * skipped when neither product states the underlying spec; ties and
 * both-stated free-text fields (pet hair) show no winner.
 */
export function categoryScorecard(
  a: SchemaProductItem,
  b: SchemaProductItem
): ScorecardRow[] {
  const rows: Array<ScorecardRow | null> = [
    rankedRow(
      "Navigation",
      a, b,
      (p) => (p.navigationType ? (NAVIGATION_RANK[p.navigationType] ?? null) : null),
      (p) => p.navigationType || null
    ),
    rankedRow(
      "Dock automation",
      a, b,
      (p) =>
        p.dockFunctions?.length
          ? p.dockFunctions.filter((f) => f !== "charging-only").length
          : null,
      (p) => (p.dockFunctions?.length ? p.dockFunctions.join(", ") : null)
    ),
    rankedRow(
      "Mop system",
      a, b,
      (p) => (p.mopType ? (MOP_RANK[p.mopType] ?? null) : null),
      (p) => (p.mopType && p.mopType !== "none" ? p.mopType : null)
    ),
    rankedRow(
      "Obstacle avoidance",
      a, b,
      (p) => (p.obstacleAvoidance ? 1 : null),
      (p) => p.obstacleAvoidance || null
    ),
    rankedRow(
      "Battery (claimed)",
      a, b,
      (p) => p.batteryMinutes ?? null,
      (p) => (p.batteryMinutes ? `${p.batteryMinutes} min` : null)
    ),
    // Pet hair is free text on both sides in practice — presence only wins
    // when the other side states nothing; never rank two claims.
    rankedRow(
      "Pet hair",
      a, b,
      (p) => (p.petHairSuitability ? 1 : null),
      (p) => p.petHairSuitability || null
    ),
  ];
  return rows.filter((r): r is ScorecardRow => r !== null);
}
