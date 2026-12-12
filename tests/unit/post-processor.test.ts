import { describe, expect, it } from "vitest";
import { processPostHtml } from "@/lib/post-processor";

describe("post-processor (purify-edge, dark-mode .abw-* mapper, TOC, affiliate rel)", () => {
  it("strips XSS scripts, inline event handlers, and javascript: URLs", () => {
    const dirty = `
      <h2>Safe Heading</h2>
      <script>alert('xss')</script>
      <img src="https://media.sweeppick.com/a.webp" onerror="alert(1)" alt="Robot vacuum" />
      <a href="javascript:alert(2)">Click</a>
    `;
    const res = processPostHtml(dirty);
    expect(res.contentHtml).not.toContain("<script");
    expect(res.contentHtml).not.toContain("onerror");
    expect(res.contentHtml).not.toContain("javascript:");
  });

  it("strips hardcoded inline colors/backgrounds and adds .abw-table & .abw-cta-btn", () => {
    const legacyWriterHtml = `
      <div style="background: white; color: #111; text-align: center;">
        <table style="background: white; border: 2px solid #e2e8f0;">
          <tr><td style="color: #2d3748;">Example Robot Vacuum</td></tr>
        </table>
        <a href="https://www.amazon.com/dp/B0SWEEP001?tag=example-20" rel="nofollow" style="background: linear-gradient(135deg, #ff9900, #ff6a00); color: #fff;">Check Price</a>
      </div>
    `;
    const res = processPostHtml(legacyWriterHtml);

    expect(res.contentHtml).not.toContain("background: white");
    expect(res.contentHtml).not.toContain("color: #111");
    expect(res.contentHtml).not.toContain("color: #2d3748");
    expect(res.contentHtml).toContain("abw-table");
    expect(res.contentHtml).toContain("abw-cta-btn");
    expect(res.contentHtml).toContain('rel="nofollow sponsored noopener"');
    expect(res.contentHtml).toContain('target="_blank"');
  });

  it("extracts unique TOC IDs for H2 and H3 headings and computes word count", () => {
    const html = `
      <h2>Temperature Stability</h2>
      <p>The PID controller keeps water within one degree Celsius.</p>
      <h3>Steam Power</h3>
      <h2>Temperature Stability</h2>
    `;
    const res = processPostHtml(html);

    expect(res.toc).toEqual([
      { id: "temperature-stability", text: "Temperature Stability", level: 2 },
      { id: "steam-power", text: "Steam Power", level: 3 },
      { id: "temperature-stability-2", text: "Temperature Stability", level: 2 },
    ]);
    expect(res.contentHtml).toContain('id="temperature-stability"');
    expect(res.contentHtml).toContain('id="temperature-stability-2"');
    expect(res.wordCount).toBeGreaterThan(10);
    expect(res.readingTimeMin).toBe(1);
  });
});

