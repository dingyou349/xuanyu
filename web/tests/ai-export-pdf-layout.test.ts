import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { PDFDocument, PDFPage } from "pdf-lib";
import { buildExportPdfVectorBlob } from "../src/platform/aiExportReference/aiExportPdfVector.js";

function bytesOf(blob: Blob): Promise<Uint8Array> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(new Uint8Array(reader.result as ArrayBuffer));
    reader.onerror = () => reject(reader.error);
    reader.readAsArrayBuffer(blob);
  });
}

describe("searchable PDF layout", () => {
  beforeEach(() => {
    vi.stubGlobal("fetch", vi.fn(async (url: string) => {
      const file = String(url).split("/").at(-1)!.split("?")[0];
      const bytes = readFileSync(`src/assets/fonts/${file}`);
      return { ok: true, arrayBuffer: async () => Uint8Array.from(bytes).buffer };
    }));
  });
  afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

  it("keeps the original ordered markers across intervening paragraphs", async () => {
    const draw = vi.spyOn(PDFPage.prototype, "drawText");
    await buildExportPdfVectorBlob({
      tech: "编号",
      text: "[正文]\n3. 第一项\n\n另起一段\n\n7. 第二项\n  4) 子项",
    });
    expect(draw.mock.calls.map(([text]) => text).filter(text => /^\d[.)]$/.test(text))).toEqual(["3.", "7.", "4)"]);
  });

  it("wraps an unbroken Latin identifier inside its own table cell", async () => {
    // Keeping this token indivisible would cross the next column and the page.
    const token = "Abc0123456789".repeat(50);
    const draw = vi.spyOn(PDFPage.prototype, "drawText");
    await buildExportPdfVectorBlob({ tech: "表格", text: `[结果]\n| 编号 | 内容 |\n|---|---|\n| 1 | **${token}** |` });
    const fragments = draw.mock.calls.filter(([text, options]) => options!.x! > 250 && /^[Abc0-9]+$/.test(text));
    expect(fragments.length).toBeGreaterThan(1);
    expect(fragments.map(([text]) => text).join("")).toBe(token);
    for (const [text, options] of fragments) {
      expect(options!.font!.widthOfTextAtSize(text, options!.size!) + options!.x!).toBeLessThanOrEqual(550.29);
    }
  });

  it("preserves the last column when the next table has more columns", async () => {
    const draw = vi.spyOn(PDFPage.prototype, "drawText");
    await buildExportPdfVectorBlob({ tech: "印占", text: "[信息]\n| 宫位 | 宫头 |\n|---|---|\n| 第一宫 | 双鱼 |\n| 星曜 | 位置 | 运动 |\n|---|---|---|\n| 水星 | 摩羯 | 逆行 -0.008 |" });
    expect(draw.mock.calls.some(([value]) => value.includes("逆行 -0.008"))).toBe(true);
  });

  it("wraps long identifiers in plain paragraphs and code blocks", async () => {
    const token = "ABCDE12345".repeat(100);
    const draw = vi.spyOn(PDFPage.prototype, "drawText");
    await buildExportPdfVectorBlob({ tech: "长文本", text: `[正文]\n${token}\n\n\`\`\`\n${token}\n\`\`\`` });
    const fragments = draw.mock.calls.filter(([text]) => /^[A-E0-9]+$/.test(text));
    expect(fragments.map(([text]) => text).join("")).toBe(token + token);
    for (const [text, options] of fragments) {
      expect(options!.font!.widthOfTextAtSize(text, options!.size!) + options!.x!).toBeLessThanOrEqual(553.29);
    }
  });

  it("continues a taller-than-page row without losing text or painting below the footer", async () => {
    const text = "甲".repeat(6000);
    const draw = vi.spyOn(PDFPage.prototype, "drawText");
    const blob = await buildExportPdfVectorBlob({ tech: "长表", text: `[结果]\n| 编号 | 内容 |\n|---|---|\n| 1 | ${text} |\n| 2 | 末行 |` });
    const document = await PDFDocument.load(await bytesOf(blob));
    const body = draw.mock.calls.filter(([value]) => value.includes("甲"));
    expect(document.getPageCount()).toBeGreaterThan(2);
    expect(body.map(([value]) => value).join("")).toBe(text);
    for (const [, options] of body) expect(options!.y).toBeGreaterThanOrEqual(68);
    expect(draw.mock.calls.filter(([value]) => value === "编号").length).toBeGreaterThan(2);
    expect(draw.mock.calls.some(([value]) => value === "末行")).toBe(true);
  });

  it("exports spiritual Hebrew letters and planetary glyphs directly as a PDF", async () => {
    const blob = await buildExportPdfVectorBlob({ tech: "灵名字母", text: "[灵名]\n太阳 א Aleph；月亮 ה He；土星 ♄；水星 ☿；海王星 ♆" });
    expect(blob.type).toBe("application/pdf");
    expect((await PDFDocument.load(await bytesOf(blob))).getPageCount()).toBeGreaterThan(0);
  });

  it("keeps the diacritics in Tibetan and Indian mansion names", async () => {
    const blob = await buildExportPdfVectorBlob({ tech: "藏历藏占", text: "[宿]\n参 Ārdrā；柳 Āśleṣā；翼 Uttaraphalgunī" });
    expect((await PDFDocument.load(await bytesOf(blob))).getPageCount()).toBeGreaterThan(0);
  });

  it("selects a font containing each glyph in titles, contents and page furniture", async () => {
    const draw = vi.spyOn(PDFPage.prototype, "drawText");
    await buildExportPdfVectorBlob({ tech: "א 星曜 ♄", text: "[א ♄]\n五要点 א Aleph" }, {
      cover: { title: "א ♄", lead: "灵名", meta: [{ k: "א", v: "♄" }] },
      theme: { headerText: "א", footerText: "♄", watermarkText: "א ♄" },
    });
    for (const [value, options] of draw.mock.calls) {
      const covered = new Set(options!.font!.getCharacterSet());
      for (const char of value) expect(covered.has(char.codePointAt(0)!), `missing ${char} in ${value}`).toBe(true);
    }
  });
});
