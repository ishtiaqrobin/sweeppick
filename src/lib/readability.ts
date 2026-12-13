/**
 * Readability hints (RankMath/Yoast-style, hints only — no score).
 * Pure function over the editor's content HTML; runs client-side while typing.
 * Thresholds are guidance for US affiliate readers, not ranking rules.
 */
export interface ReadabilityHint {
  id: string;
  label: string;
  pass: boolean;
  hint: string;
}

export interface ReadabilityStats {
  wordCount: number;
  sentenceCount: number;
  avgSentenceWords: number;
  longSentencePct: number;
  longParagraphCount: number;
  passivePct: number;
  consecutiveSameStart: number;
  longWordPct: number;
  maxSectionWords: number;
}

function decodeEntities(text: string): string {
  return text
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'");
}

function stripTags(html: string): string {
  return decodeEntities(
    html
      .replace(/<script[\s\S]*?<\/script>/gi, " ")
      .replace(/<style[\s\S]*?<\/style>/gi, " ")
      .replace(/<[^>]+>/g, " ")
  )
    .replace(/\s+/g, " ")
    .trim();
}

function wordsOf(text: string): string[] {
  return text.split(/\s+/).filter((w) => /[a-z0-9]/i.test(w));
}

/** Paragraph texts from <p> blocks; falls back to whole text as one block. */
function paragraphTexts(html: string): string[] {
  const blocks = [...html.matchAll(/<p[^>]*>([\s\S]*?)<\/p>/gi)]
    .map((m) => stripTags(m[1]))
    .filter(Boolean);
  if (blocks.length > 0) return blocks;
  const text = stripTags(html);
  return text ? [text] : [];
}

function sentencesOf(text: string): string[] {
  return text
    .split(/(?<=[.!?])\s+(?=[A-Z0-9"“'(])/)
    .map((s) => s.trim())
    .filter((s) => wordsOf(s).length >= 2);
}

const BE_VERBS =
  /\b(am|is|are|was|were|be|been|being|get|gets|got)\b\s+(?:\w+ly\s+)?(\w+(?:ed|en))\b/gi;
// Common -ed/-en words that are adjectives/nouns, not passive participles.
const NOT_PARTICIPLE = new Set([
  "red", "bed", "speed", "need", "indeed", "hundred", "kindred", "sacred",
  "open", "often", "even", "given", "driven",
]);

function passiveSentenceCount(sentences: string[]): number {
  let count = 0;
  for (const sentence of sentences) {
    BE_VERBS.lastIndex = 0;
    let match: RegExpExecArray | null;
    let passive = false;
    while ((match = BE_VERBS.exec(sentence)) !== null) {
      if (!NOT_PARTICIPLE.has(match[2].toLowerCase())) {
        passive = true;
        break;
      }
    }
    if (passive) count += 1;
  }
  return count;
}

function syllableEstimate(word: string): number {
  const w = word.toLowerCase().replace(/[^a-z]/g, "");
  if (w.length <= 3) return 1;
  const groups = w.replace(/e$/, "").match(/[aeiouy]+/g);
  return Math.max(1, groups ? groups.length : 1);
}

/** Words in the largest H2 section (intro before first H2 counts as a section). */
function maxSectionWords(html: string): number {
  const parts = html.split(/<h2[^>]*>[\s\S]*?<\/h2>/gi);
  let max = 0;
  for (const part of parts) {
    max = Math.max(max, wordsOf(stripTags(part)).length);
  }
  return max;
}

export function analyzeReadability(contentHtml: string): {
  stats: ReadabilityStats;
  hints: ReadabilityHint[];
} {
  const paragraphs = paragraphTexts(contentHtml);
  const text = stripTags(contentHtml);
  const words = wordsOf(text);
  const sentences = sentencesOf(paragraphs.join(" "));
  const sentenceWordCounts = sentences.map((s) => wordsOf(s).length);

  const avgSentenceWords =
    sentenceWordCounts.length > 0
      ? sentenceWordCounts.reduce((a, b) => a + b, 0) / sentenceWordCounts.length
      : 0;
  const longSentencePct =
    sentenceWordCounts.length > 0
      ? (sentenceWordCounts.filter((c) => c > 20).length / sentenceWordCounts.length) * 100
      : 0;
  const longParagraphCount = paragraphs.filter((p) => wordsOf(p).length > 150).length;
  const passivePct =
    sentences.length > 0 ? (passiveSentenceCount(sentences) / sentences.length) * 100 : 0;

  let consecutiveSameStart = 0;
  let run = 1;
  for (let i = 1; i < sentences.length; i++) {
    const prev = wordsOf(sentences[i - 1])[0]?.toLowerCase().replace(/[^a-z]/g, "");
    const curr = wordsOf(sentences[i])[0]?.toLowerCase().replace(/[^a-z]/g, "");
    run = curr && curr === prev ? run + 1 : 1;
    consecutiveSameStart = Math.max(consecutiveSameStart, run);
  }
  if (sentences.length > 0) consecutiveSameStart = Math.max(consecutiveSameStart, 1);

  const longWordPct =
    words.length > 0
      ? (words.filter((w) => syllableEstimate(w) >= 3).length / words.length) * 100
      : 0;
  const sectionWords = maxSectionWords(contentHtml);
  const hasH2 = /<h2[\s>]/i.test(contentHtml);

  const stats: ReadabilityStats = {
    wordCount: words.length,
    sentenceCount: sentences.length,
    avgSentenceWords: Math.round(avgSentenceWords * 10) / 10,
    longSentencePct: Math.round(longSentencePct),
    longParagraphCount,
    passivePct: Math.round(passivePct),
    consecutiveSameStart,
    longWordPct: Math.round(longWordPct),
    maxSectionWords: sectionWords,
  };

  const enough = words.length >= 50;
  const hint = (
    id: string,
    label: string,
    pass: boolean,
    fix: string
  ): ReadabilityHint => ({
    id,
    label,
    pass: enough && pass,
    hint: enough ? fix : "Write at least ~50 words for readability hints.",
  });

  const hints: ReadabilityHint[] = [
    hint(
      "sentence-length",
      `Sentence length (avg ${stats.avgSentenceWords} words, ${stats.longSentencePct}% over 20)`,
      avgSentenceWords <= 20 && longSentencePct <= 25,
      "Shorten long sentences — aim for an average under 20 words."
    ),
    hint(
      "paragraph-length",
      `Paragraph length (${longParagraphCount} over 150 words)`,
      longParagraphCount === 0,
      "Split paragraphs longer than ~150 words; short blocks scan better."
    ),
    hint(
      "passive-voice",
      `Passive voice (${stats.passivePct}% of sentences)`,
      passivePct <= 10,
      "Prefer active voice (“the brush lifts hair”, not “hair is lifted”)."
    ),
    hint(
      "consecutive-sentences",
      `Consecutive sentence starts (longest run ${consecutiveSameStart})`,
      consecutiveSameStart <= 2,
      "Vary how consecutive sentences begin (3+ with the same word reads flat)."
    ),
    hint(
      "long-words",
      `Long words (${stats.longWordPct}% with 3+ syllables)`,
      longWordPct <= 15,
      "Swap some long/complex words for plain ones where meaning allows."
    ),
    hint(
      "subheading-distribution",
      hasH2
        ? `Subheading distribution (largest section ${sectionWords} words)`
        : "Subheading distribution (no H2 yet)",
      hasH2 && sectionWords <= 300,
      "Add an H2 at least every ~300 words so readers can scan sections."
    ),
  ];

  return { stats, hints };
}
