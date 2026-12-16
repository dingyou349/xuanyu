import { readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import fontkit from "@pdf-lib/fontkit";
import { PDFDocument, PDFPage } from "pdf-lib";
import { RARE_FONT_CHARS, RARE_FONT_FAMILY } from "../src/platform/rareFontChars";
import {
  RARE_CHARS,
  canRenderRareChar,
  hasRareChar,
  rareCharFallback,
  rareCharGloss,
  rareSafeCanvasText,
  rareSafeDeep,
  rareSafeText,
  setRareGlyphProbe,
  snippetHead,
  snippetTail,
  systemRenders,
} from "../src/platform/rareChars";
import { buildExportPdfVectorBlob } from "../src/platform/aiExportReference/aiExportPdfVector.js";
import {
  OPEN_SOURCE_CREDITS,
  OPEN_SOURCE_META,
  getSiteCredits,
} from "../../shared/legal/openSourceNotices";
import { zh as siteZh } from "../../site/src/content/zh";
import { en as siteEn } from "../../site/src/content/en";

const WEB_DIR = path.resolve(__dirname, "..");
const REPO_ROOT = path.resolve(WEB_DIR, "..");

function readBlobBytes(blob: Blob): Promise<Uint8Array> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(new Uint8Array(reader.result as ArrayBuffer));
    reader.onerror = () => reject(reader.error ?? new Error("readAsArrayBuffer failed"));
    reader.readAsArrayBuffer(blob);
  });
}

afterEach(() => {
  setRareGlyphProbe(null);
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("Rare CJK font dual bundle & CSS wiring (v3.16.1)", () => {
  it("keeps RARE_FONT_CHARS sorted, unique, Ext B+ only, and covering every registered char", () => {
    const chars = Array.from(RARE_FONT_CHARS);
    expect(RARE_FONT_FAMILY).toBe("HorosaRareCJK");
    expect(chars.length).toBeGreaterThanOrEqual(145);
    expect(chars.every((ch) => hasRareChar(ch))).toBe(true);
    expect(new Set(chars).size).toBe(chars.length);

    const codePoints = chars.map((ch) => ch.codePointAt(0)!);
    expect(codePoints).toEqual([...codePoints].sort((a, b) => a - b));

    const bundled = new Set(chars);
    for (const ch of Object.keys(RARE_CHARS)) {
      expect(bundled.has(ch), `missing bundled glyph for ${ch}`).toBe(true);
    }
    for (const ch of ["𠞰", "𡻕", "𤨏", "𦍑", "𦵏", "𨽻", "𫓧"]) {
      expect(bundled.has(ch), `missing v3.16.1 char ${ch}`).toBe(true);
    }
  });

  it("ships matching WOFF2 and TrueType TTF subsets with identical Ext B+ cmap", () => {
    const woff2 = readFileSync(path.join(WEB_DIR, "public/fonts/horosa-rare-cjk.woff2"));
    expect(woff2.subarray(0, 4).toString("latin1")).toBe("wOF2");
    expect(woff2.byteLength).toBeGreaterThan(10_000);
    expect(woff2.byteLength).toBeLessThan(120 * 1024);

    const ttf = readFileSync(path.join(WEB_DIR, "public/fonts/horosa-rare-cjk.ttf"));
    expect(Array.from(ttf.subarray(0, 4))).toEqual([0x00, 0x01, 0x00, 0x00]);
    expect(ttf.byteLength).toBeGreaterThan(10_000);
    expect(ttf.byteLength).toBeLessThan(200 * 1024);

    const parsed = fontkit.create(new Uint8Array(ttf));
    const fontCps = new Set(parsed.characterSet);
    const listCps = new Set(Array.from(RARE_FONT_CHARS).map((ch) => ch.codePointAt(0)!));
    expect(fontCps.size).toBe(listCps.size);
    for (const cp of listCps) {
      expect(fontCps.has(cp), `TTF missing U+${cp.toString(16).toUpperCase()}`).toBe(true);
    }
  });

  it("declares HorosaRareCJK @font-face and appends it to all 4 typography tokens", () => {
    const fontsCss = readFileSync(path.join(WEB_DIR, "src/styles/base/fonts.css"), "utf8");
    expect(fontsCss).toContain(`font-family: '${RARE_FONT_FAMILY}'`);
    expect(fontsCss).toContain("url('/fonts/horosa-rare-cjk.woff2') format('woff2')");
    expect(fontsCss).toContain("font-display: swap;");
    expect(fontsCss).toContain("unicode-range: U+20000-3FFFF;");

    const tokensCss = readFileSync(path.join(WEB_DIR, "src/styles/v2/tokens.css"), "utf8");
    expect(tokensCss).toMatch(/--xy-font-display:[^;]*"HorosaRareCJK",\s*serif;/);
    expect(tokensCss).toMatch(/--xy-font-serif:\s*(?:var\(--xy-font-display\)|[^;]*"HorosaRareCJK",\s*serif);/);
    expect(tokensCss).toMatch(/--xy-font-ui:[^;]*"HorosaRareCJK",\s*sans-serif;/);
    expect(tokensCss).toMatch(/--xy-font-fangsong:[^;]*"HorosaRareCJK",\s*serif;/);
    expect(tokensCss).toMatch(/--xy-font-kai:[^;]*"HorosaRareCJK",\s*serif;/);
  });

  it("embeds horosa-rare-cjk.ttf as fallback in vector PDF export for Ext B+ characters", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: string | URL) => {
        const url = String(input);
        const file = url.split("/").at(-1)!.split("?")[0];
        const diskPath = file === "horosa-rare-cjk.ttf"
          ? path.join(WEB_DIR, "public/fonts/horosa-rare-cjk.ttf")
          : path.join(WEB_DIR, "src/assets/fonts", file);
        const bytes = readFileSync(diskPath);
        return {
          ok: true,
          status: 200,
          arrayBuffer: async () => Uint8Array.from(bytes).buffer,
        };
      }),
    );

    const draw = vi.spyOn(PDFPage.prototype, "drawText");
    const rareLine = "典籍生僻字：𠞰𡻕𤨏𦍑𦵏𨽻；星官：𫓧钺";
    const blob = await buildExportPdfVectorBlob({ tech: "典籍验证", text: `[正文]\n${rareLine}` });
    expect(blob.type).toBe("application/pdf");

    const pdf = await PDFDocument.load(await readBlobBytes(blob));
    expect(pdf.getPageCount()).toBeGreaterThan(0);

    for (const [text, options] of draw.mock.calls) {
      const covered = new Set(options!.font!.getCharacterSet());
      for (const ch of text) {
        expect(covered.has(ch.codePointAt(0)!), `missing glyph ${ch} in "${text}"`).toBe(true);
      }
    }
    expect(draw.mock.calls.some(([text]) => text.includes("𠞰"))).toBe(true);
    expect(draw.mock.calls.some(([text]) => text.includes("𫓧"))).toBe(true);
  });
});

describe("rareChars fallback, canvas probe, and surrogate-safe snippets", () => {
  it("validates every RARE_CHARS entry and v3.16.1 Dianji mappings", () => {
    for (const [ch, entry] of Object.entries(RARE_CHARS)) {
      expect([...ch]).toHaveLength(1);
      expect(hasRareChar(ch)).toBe(true);
      expect(Boolean(entry.same || entry.parts)).toBe(true);
      expect(hasRareChar(rareCharFallback(ch))).toBe(false);
      if (entry.same) expect([...entry.same]).toHaveLength(1);
      if (entry.parts) expect(entry.parts).toMatch(/^(左.+右.+|上.+下.+)$/);
    }

    expect(rareCharFallback("𠞰")).toBe("剿");
    expect(rareCharFallback("𡻕")).toBe("歲");
    expect(rareCharFallback("𤨏")).toBe("瑣");
    expect(rareCharFallback("𦍑")).toBe("羌");
    expect(rareCharFallback("𦵏")).toBe("葬");
    expect(rareCharFallback("𨽻")).toBe("隸");
    expect(rareCharGloss("𠑩")).toBe("左亻右矍,同「矍」");
    expect(rareCharGloss("𡻕")).toBe("同「歲」");
  });

  it("handles rareSafeText, rareSafeCanvasText, rareSafeDeep, and probe overrides", () => {
    expect(canRenderRareChar("𤣥")).toBe(true);
    expect(systemRenders("𤣥")).toBe(true);
    expect(rareSafeText(null)).toBeNull();
    expect(rareSafeText(undefined)).toBeUndefined();
    expect(rareSafeCanvasText(null)).toBeNull();
    expect(rareSafeCanvasText("普通文本")).toBe("普通文本");

    setRareGlyphProbe(() => false);
    expect(canRenderRareChar("𠞰")).toBe(false);
    expect(systemRenders("𫓧")).toBe(false);
    expect(rareSafeText("𠞰𡻕𤨏𦍑𦵏𨽻")).toBe("剿歲瑣羌葬隸");
    expect(rareSafeText("陰陽啟𠯒，婚𡛸甚吉")).toBe("陰陽啟〔上化下口〕，婚姻甚吉");
    expect(rareSafeText("𠀀甲")).toBe("𠀀甲");
    expect(rareSafeCanvasText("𫓧钺天𤣥")).toBe("鈇钺天玄");

    const plain = { ok: true, items: ["甲", "乙"] };
    expect(rareSafeDeep(plain)).toBe(plain);
    const nested = { title: "𤕠", child: { text: "其志𠑩𠑩" }, keep: plain };
    const safeNested = rareSafeDeep(nested);
    expect(safeNested).not.toBe(nested);
    expect(safeNested.title).toBe("〔左爻右守〕");
    expect(safeNested.child.text).toBe("其志矍矍");
    expect(safeNested.keep).toBe(plain);
    expect(nested.title).toBe("𤕠");

    setRareGlyphProbe((ch) => ch === "𡻕");
    expect(rareSafeText("𡻕𠞰")).toBe("𡻕剿");
    expect(rareSafeCanvasText("𡻕𫓧")).toBe("𡻕鈇");
  });

  it("slices snippetHead and snippetTail by Unicode code point without splitting surrogate pairs", () => {
    const loneSurrogate = /[\uD800-\uDFFF]/;
    const sample = "甲𠞰乙𡻕丙𤨏丁";

    const head2 = snippetHead(sample, 2);
    const head4 = snippetHead(sample, 4);
    const tail2 = snippetTail(sample, 2);
    const tail4 = snippetTail(sample, 4);

    expect(head2).toBe("甲𠞰");
    expect(head4).toBe("甲𠞰乙𡻕");
    expect(tail2).toBe("𤨏丁");
    expect(tail4).toBe("𡻕丙𤨏丁");

    for (const part of [head2, head4, tail2, tail4]) {
      expect(part.replace(/[\u{20000}-\u{3FFFF}]/gu, "")).not.toMatch(loneSurrogate);
    }

    setRareGlyphProbe(() => false);
    expect(snippetHead(sample, 2)).toBe("甲剿");
    expect(snippetTail(sample, 2)).toBe("瑣丁");
    expect(snippetHead(sample, 0)).toBe("");
    expect(snippetTail(null, 5)).toBe("");
  });
});

describe("First-paint guard, Horosa-Windows rename & Jigmo CC0 attribution", () => {
  it("guards first-paint background for all 3 themes in web/index.html without Electron masks", () => {
    const html = readFileSync(path.join(WEB_DIR, "index.html"), "utf8");
    expect(html).toContain("@layer theme, tokens, base, components, utilities;");
    expect(html).toContain('[data-theme="ink"]');
    expect(html).toContain("#0B0A09");
    expect(html).toContain('[data-theme="paper"][data-xuanyu-tone="xuan"]');
    expect(html).toContain("#F6F1E7");
    expect(html).toContain('[data-theme="paper"][data-xuanyu-tone="snow"]');
    expect(html).toContain("#F3F4F7");
    expect(html).not.toContain("StartupGate");
    expect(html).not.toContain("horosa-glyph-mask");
  });

  it("updates OPEN_SOURCE_META, Jigmo CC0 credit, components, site content, and legal docs to Horosa-Windows", () => {
    const newRepo = "https://github.com/Horace-Maxwell/Horosa-Windows";
    const oldSlug = "Horosa-Web-App-comprehensively-improved-Windows";

    expect(OPEN_SOURCE_META.xingqueRepoLabel).toBe("Horace-Maxwell/Horosa-Windows");
    expect(OPEN_SOURCE_META.xingqueRepoUrl).toBe(newRepo);
    expect(OPEN_SOURCE_META.xingqueLegalUrl).toBe(`${newRepo}/tree/main/docs/legal`);

    const jigmo = OPEN_SOURCE_CREDITS.find((item) => item.id === "jigmo-rare-cjk");
    expect(jigmo).toBeDefined();
    expect(jigmo?.license).toContain("CC0 1.0");
    expect(jigmo?.summaryZh).toContain("GlyphWiki");
    expect(getSiteCredits("zh").some((c) => c.name.includes("Jigmo"))).toBe(true);
    expect(getSiteCredits("en").some((c) => c.name.includes("Jigmo"))).toBe(true);

    expect(siteZh.footer.resourceLinks.some((link) => link.href === newRepo)).toBe(true);
    expect(siteEn.footer.resourceLinks.some((link) => link.href === newRepo)).toBe(true);

    const filesToCheck = [
      "shared/legal/openSourceNotices.ts",
      "web/src/dianji/DianjiFigures.tsx",
      "web/src/database/AstrodataView.tsx",
      "site/src/content/zh.ts",
      "site/src/content/en.ts",
      "README.md",
      "OPEN_SOURCE_NOTICES.md",
      "docs/legal/README.md",
      "docs/legal/开源与第三方组件声明.md",
      "docs/legal/最终用户许可协议与服务条款.md",
    ];
    for (const rel of filesToCheck) {
      const text = readFileSync(path.join(REPO_ROOT, rel), "utf8");
      expect(text, `${rel} still contains old repo slug`).not.toContain(oldSlug);
    }

    expect(readFileSync(path.join(WEB_DIR, "src/dianji/DianjiFigures.tsx"), "utf8")).toContain("OPEN_SOURCE_META");
    expect(readFileSync(path.join(WEB_DIR, "src/database/AstrodataView.tsx"), "utf8")).toContain("OPEN_SOURCE_META");
    expect(readFileSync(path.join(REPO_ROOT, "OPEN_SOURCE_NOTICES.md"), "utf8")).toContain("Jigmo");
    expect(readFileSync(path.join(REPO_ROOT, "OPEN_SOURCE_NOTICES.md"), "utf8")).toContain("CC0 1.0");
    expect(readFileSync(path.join(REPO_ROOT, "docs/legal/开源与第三方组件声明.md"), "utf8")).toContain("Jigmo");
    expect(readFileSync(path.join(REPO_ROOT, "README.md"), "utf8")).toContain("Horosa-Windows");
  });
});
