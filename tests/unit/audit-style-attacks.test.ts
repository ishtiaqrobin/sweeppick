import { describe, it, expect } from "vitest";
import { sanitizeHtml } from "@/lib/post-processor";

describe("AUDIT: additional attack vectors", () => {
  it("AUDIT-A1: style with position:fixed overlay (UI redress)", () => {
    const out = sanitizeHtml(
      '<div style="position:fixed;top:0;left:0;width:100vw;height:100vh;z-index:9999;background:red">CLICK ME</div>'
    );
    console.log("A1:", out);
    expect(out).not.toContain("position:fixed");
  });

  it("AUDIT-A2: style with display:none hiding disclosure", () => {
    const out = sanitizeHtml(
      '<p style="display:none">As an Amazon Associate I earn from qualifying purchases.</p>'
    );
    console.log("A2:", out);
    expect(out).not.toContain("display:none");
  });

  it("AUDIT-A3: style with visibility:hidden", () => {
    const out = sanitizeHtml('<p style="visibility:hidden">hidden</p>');
    console.log("A3:", out);
    expect(out).not.toContain("visibility:hidden");
  });

  it("AUDIT-A4: style with opacity:0", () => {
    const out = sanitizeHtml('<p style="opacity:0">hidden</p>');
    console.log("A4:", out);
    expect(out).not.toContain("opacity:0");
  });

  it("AUDIT-A5: style with font-size:0", () => {
    const out = sanitizeHtml('<p style="font-size:0">hidden</p>');
    console.log("A5:", out);
    expect(out).not.toContain("font-size:0");
  });

  it("AUDIT-A6: style with text-indent:-9999px", () => {
    const out = sanitizeHtml('<p style="text-indent:-9999px">hidden</p>');
    console.log("A6:", out);
    expect(out).not.toContain("text-indent");
  });

  it("AUDIT-A7: style with clip-path hiding", () => {
    const out = sanitizeHtml('<p style="clip-path:inset(100%)">hidden</p>');
    console.log("A7:", out);
    expect(out).not.toContain("clip-path");
  });

  it("AUDIT-A8: style with transform:scale(0)", () => {
    const out = sanitizeHtml('<p style="transform:scale(0)">hidden</p>');
    console.log("A8:", out);
    expect(out).not.toContain("transform");
  });

  it("AUDIT-A9: style with content:url() (CSS injection)", () => {
    const out = sanitizeHtml('<p style="content:url(https://evil.com/track)">x</p>');
    console.log("A9:", out);
    expect(out).not.toContain("content:url");
  });

  it("AUDIT-A10: style with @import", () => {
    const out = sanitizeHtml('<p style="@import url(https://evil.com/x.css)">x</p>');
    console.log("A10:", out);
    expect(out).not.toContain("@import");
  });

  it("AUDIT-A11: style with background-image:url() external tracking", () => {
    const out = sanitizeHtml('<p style="background-image:url(https://evil.com/track.gif)">x</p>');
    console.log("A11:", out);
    expect(out).not.toContain("evil.com");
  });

  it("AUDIT-A12: style with cursor:url()", () => {
    const out = sanitizeHtml('<p style="cursor:url(https://evil.com/x.cur),auto">x</p>');
    console.log("A12:", out);
    expect(out).not.toContain("evil.com");
  });

  it("AUDIT-A13: style with list-style-image:url()", () => {
    const out = sanitizeHtml(
      '<ul style="list-style-image:url(https://evil.com/x.png)"><li>x</li></ul>'
    );
    console.log("A13:", out);
    expect(out).not.toContain("evil.com");
  });

  it("AUDIT-A14: style with filter:url()", () => {
    const out = sanitizeHtml('<p style="filter:url(https://evil.com/x.svg#x)">x</p>');
    console.log("A14:", out);
    expect(out).not.toContain("evil.com");
  });

  it("AUDIT-A15: style with -webkit-mask", () => {
    const out = sanitizeHtml('<p style="-webkit-mask:url(https://evil.com/x.svg)">x</p>');
    console.log("A15:", out);
    expect(out).not.toContain("evil.com");
  });
});
