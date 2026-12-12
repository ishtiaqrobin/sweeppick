import { describe, it, expect } from "vitest";
import { httpUrlSchema, internalPathSchema } from "@/lib/validators";

describe("M2-FIX: httpUrlSchema (BUG-003)", () => {
  it("accepts https URLs", () => {
    expect(httpUrlSchema.safeParse("https://media.sweeppick.com/x.webp").success).toBe(true);
  });

  it("accepts http URLs", () => {
    expect(httpUrlSchema.safeParse("http://example.com/x.webp").success).toBe(true);
  });

  it("rejects javascript: scheme", () => {
    expect(httpUrlSchema.safeParse("javascript:alert(1)").success).toBe(false);
  });

  it("rejects data: scheme", () => {
    expect(httpUrlSchema.safeParse("data:text/html,<script>alert(1)</script>").success).toBe(false);
  });

  it("rejects file: scheme", () => {
    expect(httpUrlSchema.safeParse("file:///etc/passwd").success).toBe(false);
  });

  it("rejects vbscript: scheme", () => {
    expect(httpUrlSchema.safeParse("vbscript:msgbox(1)").success).toBe(false);
  });

  it("rejects ftp: scheme", () => {
    expect(httpUrlSchema.safeParse("ftp://example.com/x").success).toBe(false);
  });

  it("rejects non-URL strings", () => {
    expect(httpUrlSchema.safeParse("not a url").success).toBe(false);
  });

  it("rejects uppercase JAVASCRIPT: scheme", () => {
    expect(httpUrlSchema.safeParse("JAVASCRIPT:alert(1)").success).toBe(false);
  });
});

describe("M2-FIX: internalPathSchema (BUG-004)", () => {
  it("accepts a normal internal path", () => {
    expect(internalPathSchema.safeParse("/reviews/example-vacuum-x1").success).toBe(true);
  });

  it("accepts a nested internal path", () => {
    expect(internalPathSchema.safeParse("/best/robot-vacuums-for-pet-hair").success).toBe(true);
  });

  it("rejects protocol-relative //evil.com", () => {
    expect(internalPathSchema.safeParse("//evil.com").success).toBe(false);
  });

  it("rejects backslash trick /\\evil.com", () => {
    expect(internalPathSchema.safeParse("/\\evil.com").success).toBe(false);
  });

  it("rejects absolute external URL", () => {
    expect(internalPathSchema.safeParse("https://evil.com").success).toBe(false);
  });

  it("rejects path without leading slash", () => {
    expect(internalPathSchema.safeParse("reviews/x").success).toBe(false);
  });

  it("rejects javascript: payload", () => {
    expect(internalPathSchema.safeParse("javascript:alert(1)").success).toBe(false);
  });
});
