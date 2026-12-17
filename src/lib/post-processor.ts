import DOMPurify from "purify-edge";
import { slugify } from "./slug";
import { calculateReadingTimeMin, countWords } from "./reading-time";

export interface TocItem {
  id: string;
  text: string;
  level: 2 | 3;
}

export interface FaqItem {
  question: string;
  answer: string;
}

export interface ProcessedPostResult {
  contentHtml: string;
  contentText: string;
  toc: TocItem[];
  wordCount: number;
  readingTimeMin: number;
}

const ALLOWED_TAGS = [
  "p",
  "h2",
  "h3",
  "h4",
  "ul",
  "ol",
  "li",
  "a",
  "img",
  "figure",
  "figcaption",
  "table",
  "thead",
  "tbody",
  "tr",
  "th",
  "td",
  "strong",
  "b",
  "em",
  "i",
  "s",
  "blockquote",
  "br",
  "hr",
  "div",
  "span",
  "code",
  "pre",
  "sup",
  "sub",
];

const ALLOWED_ATTR = [
  "href",
  "src",
  "alt",
  "title",
  "class",
  "id",
  "width",
  "height",
  "loading",
  "decoding",
  "rel",
  "target",
  "style",
  "data-asin",
  "data-placement",
];

/**
 * Strict CSS property allowlist for inline style attributes.
 * Blocks UI-redress (position/z-index/top/left), disclosure hiding (display/visibility/opacity/font-size/clip-path/transform/text-indent),
 * external tracking (url()/content/@import/background-image/cursor/filter/-webkit-mask), and legacy CSS XSS (expression/behavior/-moz-binding).
 */
const ALLOWED_STYLE_PROPS = new Set([
  "text-align",
  "margin",
  "margin-top",
  "margin-bottom",
  "margin-left",
  "margin-right",
  "padding",
  "padding-top",
  "padding-bottom",
  "padding-left",
  "padding-right",
  "max-width",
  "width",
  "height",
  "aspect-ratio",
  "border-radius",
  "font-weight",
  "font-style",
  "overflow-x",
]);

const FORBIDDEN_STYLE_VALUE_REGEX =
  /url\s*\(|expression\s*\(|javascript\s*:|vbscript\s*:|data\s*:|@import|behavior\s*:|-moz-binding|\\[0-9a-f]/i;

export function sanitizeStyleDeclarationList(rawStyle: string): string {
  if (!rawStyle || rawStyle.includes("@import")) {
    return "";
  }

  const safeDecls: string[] = [];
  for (const rawDecl of rawStyle.split(";")) {
    const trimmed = rawDecl.trim();
    if (!trimmed) continue;

    const colonIdx = trimmed.indexOf(":");
    if (colonIdx <= 0) continue;

    const prop = trimmed.slice(0, colonIdx).trim().toLowerCase();
    const val = trimmed.slice(colonIdx + 1).trim();

    if (!prop || !val || !ALLOWED_STYLE_PROPS.has(prop)) {
      continue;
    }

    if (FORBIDDEN_STYLE_VALUE_REGEX.test(val)) {
      continue;
    }

    safeDecls.push(`${prop}: ${val}`);
  }

  return safeDecls.join("; ");
}

function filterStyleAttributesInHtml(html: string): string {
  return html
    .replace(/\s*\bstyle=(["'])([^"']*)\1/gi, (_full, quote: string, styleVal: string) => {
      const cleaned = sanitizeStyleDeclarationList(styleVal);
      if (!cleaned) return "";
      return ` style=${quote}${cleaned}${quote}`;
    })
    .replace(/\s+>/g, ">");
}

export function stripHtmlToText(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/\s+/g, " ")
    .trim();
}

export function sanitizeHtml(dirtyHtml: string): string {
  if (!dirtyHtml) return "";

  const sanitized = DOMPurify.sanitize(dirtyHtml, {
    ALLOWED_TAGS,
    ALLOWED_ATTR,
    ALLOW_DATA_ATTR: false,
    FORBID_TAGS: [
      "script",
      "iframe",
      "object",
      "embed",
      "form",
      "input",
      "style",
      "svg",
      "math",
      "meta",
      "base",
      "link",
    ],
    FORBID_ATTR: ["onerror", "onload", "onclick", "onmouseover", "onfocus"],
  });

  const htmlStr = typeof sanitized === "string" ? sanitized : String(sanitized);
  return filterStyleAttributesInHtml(htmlStr);
}

function appendClass(attrs: string, classNameToAdd: string): string {
  if (/\bclass=(["'])([^"']*)\1/i.test(attrs)) {
    return attrs.replace(/\bclass=(["'])([^"']*)\1/i, (_m, q: string, existing: string) => {
      const classes = new Set(existing.split(/\s+/).filter(Boolean));
      for (const cls of classNameToAdd.split(/\s+/).filter(Boolean)) {
        classes.add(cls);
      }
      return `class=${q}${Array.from(classes).join(" ")}${q}`;
    });
  }
  return `${attrs} class="${classNameToAdd}"`;
}

/**
 * Maps legacy amazon-blog-writer inline styled tables and CTA buttons to
 * theme-aware .abw-* semantic classes before style sanitization strips colors/backgrounds.
 */
export function mapInlineStylesToSemanticClasses(html: string): string {
  let out = html;

  out = out.replace(/<table\b([^>]*)>/gi, (_m, attrs: string) => {
    return `<table${appendClass(attrs, "abw-table")}>`;
  });

  out = out.replace(/<a\b([^>]*)>/gi, (full, attrs: string) => {
    const isAmazon = /\bhref=(["'])[^"']*(?:amazon\.|amzn\.to)[^"']*\1/i.test(attrs);
    const hasButtonBg = /\bstyle=(["'])[^"']*background[^"']*\1/i.test(attrs);
    if (isAmazon && hasButtonBg) {
      const cleanedAttrs = attrs.replace(/\s*\bstyle=(["'])[^"']*\1/gi, "");
      return `<a${appendClass(cleanedAttrs, "abw-cta-btn")}>`;
    }
    return full;
  });

  return filterStyleAttributesInHtml(out);
}

export function fixAffiliateLinks(html: string): string {
  return html.replace(/<a\b([^>]*)>/gi, (full, attrs: string) => {
    const hrefMatch = attrs.match(/\bhref=(["'])([^"']+)\1/i);
    if (!hrefMatch) return full;

    const href = hrefMatch[2];
    const isAmazon = /(?:^|\/\/|(?:www\.))amazon\.(?:com|co\.uk|ca)\b|\/\/amzn\.to\b/i.test(
      href
    );
    if (!isAmazon) return full;

    let updated = attrs
      .replace(/\s*\brel=(["'])[^"']*\1/gi, "")
      .replace(/\s*\btarget=(["'])[^"']*\1/gi, "");

    updated = `${updated} target="_blank" rel="nofollow sponsored noopener"`;
    return `<a${updated}>`;
  });
}

export function extractAndInjectToc(html: string): { html: string; toc: TocItem[] } {
  const toc: TocItem[] = [];
  const usedIds = new Set<string>();

  const updatedHtml = html.replace(
    /<h([23])\b([^>]*)>([\s\S]*?)<\/h\1>/gi,
    (full, levelStr: string, attrs: string, innerHtml: string) => {
      const level = Number(levelStr) as 2 | 3;
      const plainText = stripHtmlToText(innerHtml);
      if (!plainText) return full;

      const existingIdMatch = attrs.match(/\bid=(["'])([^"']+)\1/i);
      let id = existingIdMatch?.[2] ? slugify(existingIdMatch[2]) : slugify(plainText);
      if (!id) id = `section-${toc.length + 1}`;

      let uniqueId = id;
      let suffix = 2;
      while (usedIds.has(uniqueId)) {
        uniqueId = `${id}-${suffix}`;
        suffix += 1;
      }
      usedIds.add(uniqueId);

      toc.push({ id: uniqueId, text: plainText, level });

      const cleanedAttrs = attrs.replace(/\s*\bid=(["'])[^"']*\1/gi, "");
      return `<h${level}${cleanedAttrs} id="${uniqueId}">${innerHtml}</h${level}>`;
    }
  );

  return { html: updatedHtml, toc };
}

/**
 * Wraps every `.abw-table` in an `.abw-table-wrap` scroll container.
 *
 * Writer-generated HTML emits a bare `<table class="abw-table">`. On mobile a
 * bare table has to become its own scroll container (`display: block`), which
 * destroys its column sizing and makes the scroll model differ from the
 * hand-built tables. Normalizing here means EVERY table — writer output or
 * React — uses one scrolling model: the wrapper scrolls, the table stays a
 * real `display: table`.
 *
 * Idempotent: existing wrappers are unwrapped first, so running this twice
 * (or on content that was already normalized) never nests wrappers.
 */
export function normalizeTableWrappers(html: string): string {
  // 1. Unwrap pre-existing wrapper divs so the pass below is idempotent.
  let out = html.replace(
    /<div\b[^>]*\bclass=(["'])[^"']*\babw-table-wrap\b[^"']*\1[^>]*>\s*(<table\b[\s\S]*?<\/table>)\s*<\/div>/gi,
    "$2"
  );

  // 2. Wrap each themed table exactly once.
  out = out.replace(
    /<table\b([^>]*)>([\s\S]*?)<\/table>/gi,
    (full, attrs: string, inner: string) => {
      const classMatch = attrs.match(/\bclass=(["'])([^"']*)\1/i);
      const classes = classMatch ? classMatch[2].split(/\s+/).filter(Boolean) : [];
      if (!classes.includes("abw-table")) return full; // not a themed table
      return `<div class="abw-table-wrap"><table${attrs}>${inner}</table></div>`;
    }
  );

  return out;
}

export function processPostHtml(rawHtml: string): ProcessedPostResult {
  const mappedPre = mapInlineStylesToSemanticClasses(rawHtml);
  const sanitized = sanitizeHtml(mappedPre);
  const wrapped = normalizeTableWrappers(sanitized);
  const affiliateFixed = fixAffiliateLinks(wrapped);
  const { html: finalHtml, toc } = extractAndInjectToc(affiliateFixed);
  const contentText = stripHtmlToText(finalHtml);
  const wordCount = countWords(contentText);
  const readingTimeMin = calculateReadingTimeMin(wordCount);

  return {
    contentHtml: finalHtml,
    contentText,
    toc,
    wordCount,
    readingTimeMin,
  };
}
