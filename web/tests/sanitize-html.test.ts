import { describe, expect, it, vi } from "vitest";
import { applySafeHtml, sanitizeHtml } from "../src/security/sanitizeHtml";

describe("sanitizeHtml & applySafeHtml", () => {
  it("strips scripts, event handlers, javascript: URLs, iframes, and style tags", () => {
    const dirty = `
      <p onclick="alert(1)">正文<strong>加粗</strong></p>
      <script>window.__xss = 1</script>
      <style>body { display: none; }</style>
      <iframe src="https://evil.example"></iframe>
      <img src="x" onerror="alert(2)" />
      <a href="javascript:alert(3)" target="_blank">恶意链接</a>
      <a href="https://example.com" target="_blank">安全链接</a>
    `;

    const clean = sanitizeHtml(dirty);
    expect(clean).toContain("<p>正文<strong>加粗</strong></p>");
    expect(clean).not.toContain("<script");
    expect(clean).not.toContain("<style");
    expect(clean).not.toContain("<iframe");
    expect(clean).not.toContain("onclick");
    expect(clean).not.toContain("onerror");
    expect(clean).not.toContain("javascript:");
    expect(clean).toContain('href="https://example.com"');
    expect(clean).toContain("noopener");
    expect(clean).toContain("noreferrer");
  });

  it("preserves celestial citation buttons and fragment evidence links", () => {
    const markup =
      '<p>参考 <a href="#wence-evidence-abc123">[1]</a> 与 <button type="submit" class="xy-celestial-chip" data-celestial-kind="astrology" title="查看星盘"><span class="xy-celestial-chip-dot" aria-hidden="true"></span>本命星盘</button></p>';
    const clean = sanitizeHtml(markup);
    expect(clean).toContain('href="#wence-evidence-abc123"');
    expect(clean).toContain('class="xy-celestial-chip"');
    expect(clean).toContain('data-celestial-kind="astrology"');
    // Buttons are forced to type="button" so they cannot submit enclosing forms.
    expect(clean).toContain('type="button"');
  });

  it("allows safe presentation SVG only when allowSvg is enabled and strips SVG scripts", () => {
    const svg = `<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="40" onload="alert(1)" /><script>evil()</script><foreignObject>bad</foreignObject></svg>`;
    expect(sanitizeHtml(svg)).not.toContain("<svg");

    const cleanSvg = sanitizeHtml(svg, { allowSvg: true });
    expect(cleanSvg).toContain("<svg");
    expect(cleanSvg).toContain("<circle");
    expect(cleanSvg).not.toContain("onload");
    expect(cleanSvg).not.toContain("<script");
    expect(cleanSvg).not.toContain("foreignobject");
  });

  it("uses native Element.prototype.setHTML when supported and falls back to DOM node transfer", () => {
    const el = document.createElement("div");
    const setHTML = vi.fn();
    (el as HTMLElement & { setHTML?: (input: string) => void }).setHTML = setHTML;

    applySafeHtml(el, "<p>安全内容<script>bad()</script></p>");
    expect(setHTML).toHaveBeenCalledTimes(1);
    expect(setHTML.mock.calls[0][0]).toBe("<p>安全内容</p>");

    const fallbackEl = document.createElement("div");
    applySafeHtml(fallbackEl, "<p>回退路径<img src='x' onerror='evil()'></p>");
    expect(fallbackEl.querySelector("p")?.textContent).toBe("回退路径");
    expect(fallbackEl.querySelector("img")?.getAttribute("onerror")).toBeNull();
  });

  it("preserves celestial citation buttons and data-* attributes even when native setHTML strips them", () => {
    const el = document.createElement("div");
    // Simulate Chrome 146+ default Sanitizer stripping <button> and data-* attributes.
    const strippingSetHTML = vi.fn((html: string) => {
      el.innerHTML = html
        .replace(/<button\b[^>]*>[\s\S]*?<\/button>/gi, "")
        .replace(/\s+data-[a-z0-9-]+="[^"]*"/gi, "");
    });
    (el as HTMLElement & { setHTML?: (input: string) => void }).setHTML = strippingSetHTML;

    const markup =
      '<p>你的<button type="button" class="xy-celestial-chip" data-celestial-kind="bazi" data-celestial-menu="bazi" data-celestial-label="日柱辛酉" data-evidence-id="abcdef123456-1" data-celestial-anchor="日柱辛酉"><span class="xy-celestial-chip-dot" aria-hidden="true"></span>日柱辛酉</button>坐禄通根<script>evil()</script></p>';
    applySafeHtml(el, markup);

    expect(strippingSetHTML).not.toHaveBeenCalled();
    const chip = el.querySelector("button.xy-celestial-chip");
    expect(chip).not.toBeNull();
    expect(chip?.textContent).toBe("日柱辛酉");
    expect(chip?.getAttribute("type")).toBe("button");
    expect(chip?.getAttribute("data-celestial-label")).toBe("日柱辛酉");
    expect(chip?.getAttribute("data-evidence-id")).toBe("abcdef123456-1");
    expect(el.textContent).toBe("你的日柱辛酉坐禄通根");
    expect(el.querySelector("script")).toBeNull();
  });
});
