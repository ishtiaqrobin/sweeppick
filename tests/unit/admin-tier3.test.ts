import { describe, expect, it } from "vitest";
import { analyzeReadability } from "@/lib/readability";
import {
  backupFileSchema,
  planMerge,
  previewBackup,
} from "@/lib/backup-restore";
import {
  base64UrlEncode,
  buildJwtClaims,
  parseGaTopPages,
  parseGaTotals,
  parseGscTotals,
  parseServiceAccount,
} from "@/lib/google-stats";
import {
  addMonths,
  buildMonthGrid,
  calendarPlacementUnix,
  dayKey,
  rescheduleUnix,
} from "@/lib/calendar";
import { resolveNextPublishedAt } from "@/db/queries/posts";

describe("readability hints", () => {
  const goodParagraph =
    "<p>The brush lifts pet hair from carpet in one pass. " +
    "It also glides over hardwood without scratching the finish. " +
    "Owners empty the bin once a week at most.</p>";
  const good =
    "<h2>Why it works</h2>" +
    goodParagraph.repeat(4) +
    "<h2>What to check</h2>" +
    goodParagraph.repeat(4);

  it("passes clean, well-structured copy", () => {
    const { hints, stats } = analyzeReadability(good);
    expect(stats.wordCount).toBeGreaterThan(50);
    expect(hints.every((h) => h.pass)).toBe(true);
  });

  it("flags long sentences, passive voice, same starts and missing H2", () => {
    const longSentence =
      "The vacuum was designed by engineers who were instructed by managers " +
      "that the product was expected to be used by households where the floors " +
      "were covered by rugs that were cleaned by robots every single day.";
    const html = `<p>${longSentence} The bin was emptied by the owner. The dock was placed by the wall.</p>`;
    const { hints } = analyzeReadability(html);
    const byId = Object.fromEntries(hints.map((h) => [h.id, h.pass]));
    expect(byId["sentence-length"]).toBe(false);
    expect(byId["passive-voice"]).toBe(false);
    expect(byId["consecutive-sentences"]).toBe(false);
    expect(byId["subheading-distribution"]).toBe(false);
  });

  it("flags paragraphs over 150 words and sections over 300 words", () => {
    const filler = `<p>${"simple clear words here ".repeat(90)}</p>`;
    const { hints, stats } = analyzeReadability(`<h2>Section</h2>${filler}`);
    expect(stats.longParagraphCount).toBe(1);
    expect(stats.maxSectionWords).toBeGreaterThan(300);
    const byId = Object.fromEntries(hints.map((h) => [h.id, h.pass]));
    expect(byId["paragraph-length"]).toBe(false);
    expect(byId["subheading-distribution"]).toBe(false);
  });

  it("asks for more copy when nearly empty", () => {
    const { hints } = analyzeReadability("<p>Short.</p>");
    expect(hints.every((h) => !h.pass)).toBe(true);
    expect(hints[0].hint).toContain("50 words");
  });
});

describe("backup restore validation + merge plan", () => {
  const backup = {
    exportedAt: "2026-12-13T00:00:00.000Z",
    version: "1.0.0",
    data: {
      siteSettings: [
        {
          siteName: "Sweep Pick",
          amazonTagUs: "sweeppick-20",
          amazonTagUk: "",
          amazonTagCa: "",
          indexnowKey: "should-never-restore",
        },
      ],
      categories: [
        { id: 5, name: "Guides", slug: "guides", sortOrder: 12 },
        { id: 6, name: "Budget", slug: "budget", parentId: 5 },
      ],
      posts: [
        {
          id: 9,
          title: "How We Evaluate",
          slug: "how-we-evaluate",
          postType: "buying_guide",
          routePrefix: "guides",
          contentHtml: "<p>Hello</p>",
          status: "published",
          publishedAt: 1700000000,
        },
      ],
      postCategories: [
        { postId: 9, categoryId: 5 },
        { postId: 9, categoryId: 5 },
        { postId: 999, categoryId: 5 },
      ],
      manualProducts: [{ asin: "B0ABCDEFGH", title: "Robot Vacuum X" }],
      media: [
        {
          r2Key: "posts/x.webp",
          url: "https://media.sweeppick.com/posts/x.webp",
          filename: "x.webp",
          mimeType: "image/webp",
          sizeBytes: 1234,
        },
      ],
      redirects: [{ fromPath: "/old", toPath: "/new", statusCode: 301 }],
      tagChangeLog: [{ id: 1 }],
    },
  };

  it("validates the export shape and previews counts", () => {
    const parsed = backupFileSchema.parse(backup);
    const preview = previewBackup(parsed);
    expect(preview.posts).toBe(1);
    expect(preview.categories).toBe(2);
    expect(preview.products).toBe(1);
    expect(preview.mediaRefs).toBe(1);
    expect(preview.amazonTags?.us).toBe("sweeppick-20");
  });

  it("rejects malformed backups", () => {
    expect(backupFileSchema.safeParse({ data: { posts: [{ id: "x" }] } }).success).toBe(false);
    expect(backupFileSchema.safeParse({ nope: true }).success).toBe(false);
  });

  it("plans merge with natural keys, deduped links, secrets stripped", () => {
    const plan = planMerge(backupFileSchema.parse(backup));
    expect(plan.categorySlugByOldId.get(5)).toBe("guides");
    expect(plan.postKeyByOldId.get(9)).toBe("guides/how-we-evaluate");
    expect(plan.links).toEqual([
      { postKey: "guides/how-we-evaluate", categorySlug: "guides" },
    ]);
    expect(plan.settingsPatch?.amazonTagUs).toBe("sweeppick-20");
    expect(plan.settingsPatch).not.toHaveProperty("indexnowKey");
  });
});

describe("google stats helpers", () => {
  it("parses service account JSON and rejects junk", () => {
    expect(parseServiceAccount(undefined)).toBeNull();
    expect(parseServiceAccount("not json")).toBeNull();
    expect(parseServiceAccount(JSON.stringify({ client_email: "a@b" }))).toBeNull();
    const sa = parseServiceAccount(
      JSON.stringify({
        client_email: "svc@project.iam.gserviceaccount.com",
        private_key: "-----BEGIN PRIVATE KEY-----\nabc\n-----END PRIVATE KEY-----\n",
      })
    );
    expect(sa?.client_email).toContain("gserviceaccount.com");
  });

  it("base64url-encodes without padding or unsafe chars", () => {
    expect(base64UrlEncode("hello?")).toBe("aGVsbG8_");
    expect(base64UrlEncode(new Uint8Array([251, 255]))).toBe("-_8");
  });

  it("builds JWT claims with readonly scopes and 1h expiry", () => {
    const claims = buildJwtClaims("svc@x", "https://oauth2.googleapis.com/token", 1000);
    expect(claims.iss).toBe("svc@x");
    expect(claims.exp).toBe(4600);
    expect(String(claims.scope)).toContain("analytics.readonly");
    expect(String(claims.scope)).toContain("webmasters.readonly");
  });

  it("parses GA and GSC API rows, defaulting to real zeros", () => {
    expect(
      parseGaTotals([{ metricValues: [{ value: "12" }, { value: "10" }, { value: "30" }] }])
    ).toEqual({ sessions: 12, users: 10, pageviews: 30 });
    expect(parseGaTotals(undefined)).toEqual({ sessions: 0, users: 0, pageviews: 0 });
    expect(
      parseGaTopPages([
        { dimensionValues: [{ value: "/best/x" }], metricValues: [{ value: "7" }] },
      ])
    ).toEqual([{ path: "/best/x", pageviews: 7 }]);
    expect(parseGscTotals([{ clicks: 3, impressions: 90, ctr: 0.033, position: 14.2 }])).toEqual(
      { clicks: 3, impressions: 90, ctr: 0.033, position: 14.2 }
    );
    expect(parseGscTotals([])).toEqual({ clicks: 0, impressions: 0, ctr: 0, position: 0 });
  });
});

describe("calendar helpers", () => {
  it("builds a 42-cell Sunday-start grid for the month", () => {
    const grid = buildMonthGrid(new Date(2026, 11, 1), new Date(2026, 11, 13));
    expect(grid).toHaveLength(42);
    expect(grid[0].date.getDay()).toBe(0);
    expect(grid.filter((d) => d.inMonth)).toHaveLength(31);
    expect(grid.find((d) => d.isToday)?.key).toBe("2026-12-13");
  });

  it("adds months across year boundaries", () => {
    expect(dayKey(addMonths(new Date(2026, 11, 1), 1))).toBe("2027-01-01");
    expect(dayKey(addMonths(new Date(2026, 0, 1), -1))).toBe("2025-12-01");
  });

  it("reschedules keeping time-of-day, drafts default to 09:00", () => {
    const original = Math.floor(new Date(2026, 11, 10, 18, 30).getTime() / 1000);
    const moved = new Date(rescheduleUnix("2026-12-20", original) * 1000);
    expect(dayKey(moved)).toBe("2026-12-20");
    expect(moved.getHours()).toBe(18);
    expect(moved.getMinutes()).toBe(30);

    const draft = new Date(rescheduleUnix("2026-12-20", null) * 1000);
    expect(draft.getHours()).toBe(9);
  });

  it("places dateless published posts by createdAt, then updatedAt", () => {
    expect(
      calendarPlacementUnix({ publishedAt: 100, createdAt: 50, updatedAt: 60 })
    ).toBe(100);
    // Legacy post 1 shape: published with empty publish date.
    expect(
      calendarPlacementUnix({ publishedAt: null, createdAt: 50, updatedAt: 60 })
    ).toBe(50);
    expect(
      calendarPlacementUnix({ publishedAt: null, createdAt: null, updatedAt: 60 })
    ).toBe(60);
    expect(calendarPlacementUnix({ publishedAt: null })).toBeNull();
  });

  it("publishing with a blank date stamps now instead of staying dateless", () => {
    const now = 1_700_000_000;
    // Editor sends explicit null for a blank date field.
    expect(resolveNextPublishedAt(null, null, "published", now)).toBe(now);
    expect(resolveNextPublishedAt(undefined, null, "published", now)).toBe(now);
    expect(resolveNextPublishedAt(null, null, "scheduled", now)).toBe(now + 3600);
    expect(resolveNextPublishedAt(null, null, "draft", now)).toBeNull();
    // Existing/explicit dates are preserved.
    expect(resolveNextPublishedAt(undefined, 123, "published", now)).toBe(123);
    expect(resolveNextPublishedAt(456, 123, "published", now)).toBe(456);
  });
});
