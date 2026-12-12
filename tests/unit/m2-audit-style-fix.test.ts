import { describe, it, expect } from "vitest";
import { sanitizeHtml, processPostHtml } from "@/lib/post-processor";

describe("M2-AUDIT: style sanitizer regression (BUG-001 fix verification)", () => {
  const attacks = [
    [
      "position:fixed overlay",
      '<div style="position:fixed;top:0;left:0;width:100vw;height:100vh;z-index:9999">x</div>',
      "position",
    ],
    [
      "display:none disclosure hide",
      '<p style="display:none">As an Amazon Associate I earn from qualifying purchases.</p>',
      "display",
    ],
    ["visibility:hidden", '<p style="visibility:hidden">x</p>', "visibility"],
    ["opacity:0", '<p style="opacity:0">x</p>', "opacity"],
    ["font-size:0", '<p style="font-size:0">x</p>', "font-size"],
    ["text-indent", '<p style="text-indent:-9999px">x</p>', "text-indent"],
    ["clip-path", '<p style="clip-path:inset(100%)">x</p>', "clip-path"],
    ["transform", '<p style="transform:scale(0)">x</p>', "transform"],
    ["content:url", '<p style="content:url(https://evil.com/t)">x</p>', "evil.com"],
    ["@import", '<p style="@import url(https://evil.com/x.css)">x</p>', "evil.com"],
    [
      "background-image url",
      '<p style="background-image:url(https://evil.com/t.gif)">x</p>',
      "evil.com",
    ],
    ["cursor url", '<p style="cursor:url(https://evil.com/x.cur),auto">x</p>', "evil.com"],
    [
      "list-style-image",
      '<ul style="list-style-image:url(https://evil.com/x.png)"><li>x</li></ul>',
      "evil.com",
    ],
    ["filter url", '<p style="filter:url(https://evil.com/x.svg#x)">x</p>', "evil.com"],
    ["-webkit-mask", '<p style="-webkit-mask:url(https://evil.com/x.svg)">x</p>', "evil.com"],
    ["expression()", '<div style="width:expression(alert(1))">x</div>', "expression"],
    ["url(javascript:)", '<div style="background:url(javascript:alert(1))">x</div>', "javascript:"],
    ["behavior:url", '<div style="behavior:url(x.htc)">x</div>', "behavior"],
    ["-moz-binding", '<div style="-moz-binding:url(x.xml#xss)">x</div>', "-moz-binding"],
  ] as const;

  for (const [name, html, forbidden] of attacks) {
    it(`blocks ${name}`, () => {
      const out = sanitizeHtml(html);
      expect(out.toLowerCase()).not.toContain(forbidden.toLowerCase());
    });
  }

  it("preserves safe layout styles", () => {
    const out = sanitizeHtml('<div style="text-align:center;padding:10px;max-width:600px">x</div>');
    expect(out).toContain("text-align");
    expect(out).toContain("padding");
    expect(out).toContain("max-width");
  });

  it("processPostHtml strips dangerous styles end-to-end", () => {
    const out = processPostHtml(
      '<p style="display:none">hidden</p><p style="text-align:center">ok</p>'
    );
    expect(out.contentHtml).not.toContain("display:none");
    expect(out.contentHtml).toContain("text-align");
  });
});
