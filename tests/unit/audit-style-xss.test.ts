import { describe, it, expect } from "vitest";
import { sanitizeHtml } from "@/lib/post-processor";

describe("AUDIT: style attribute XSS vectors", () => {
  it("AUDIT-S1: style with expression() (old IE XSS)", () => {
    const out = sanitizeHtml('<div style="width: expression(alert(1))">x</div>');
    console.log("S1 output:", out);
    expect(out).not.toContain("expression(");
  });

  it("AUDIT-S2: style with url(javascript:)", () => {
    const out = sanitizeHtml('<div style="background: url(javascript:alert(1))">x</div>');
    console.log("S2 output:", out);
    expect(out.toLowerCase()).not.toContain("javascript:");
  });

  it("AUDIT-S3: style with behavior:url()", () => {
    const out = sanitizeHtml('<div style="behavior: url(x.htc)">x</div>');
    console.log("S3 output:", out);
    expect(out).not.toContain("behavior:");
  });

  it("AUDIT-S4: style with -moz-binding", () => {
    const out = sanitizeHtml('<div style="-moz-binding: url(x.xml#xss)">x</div>');
    console.log("S4 output:", out);
    expect(out).not.toContain("-moz-binding");
  });

  it("AUDIT-S5: style with position:fixed overlay attack", () => {
    const out = sanitizeHtml(
      '<div style="position:fixed;top:0;left:0;width:100vw;height:100vh;z-index:9999">x</div>'
    );
    console.log("S5 output:", out);
    // This is a UI-redress attack vector - should ideally be stripped
    expect(out).toContain("style=");
  });

  it("AUDIT-S6: data: URI in img src", () => {
    const out = sanitizeHtml('<img src="data:text/html,<script>alert(1)</script>">');
    console.log("S6 output:", out);
    expect(out).not.toContain("<script");
  });

  it("AUDIT-S7: svg with onload", () => {
    const out = sanitizeHtml('<svg onload="alert(1)"></svg>');
    console.log("S7 output:", out);
    expect(out).not.toContain("onload");
  });

  it("AUDIT-S8: form injection", () => {
    const out = sanitizeHtml('<form action="https://evil.com"><input name="x"></form>');
    console.log("S8 output:", out);
    expect(out).not.toContain("<form");
    expect(out).not.toContain("<input");
  });

  it("AUDIT-S9: meta refresh", () => {
    const out = sanitizeHtml('<meta http-equiv="refresh" content="0;url=https://evil.com">');
    console.log("S9 output:", out);
    expect(out).not.toContain("http-equiv");
  });

  it("AUDIT-S10: base tag hijack", () => {
    const out = sanitizeHtml('<base href="https://evil.com/">');
    console.log("S10 output:", out);
    expect(out).not.toContain("<base");
  });
});
