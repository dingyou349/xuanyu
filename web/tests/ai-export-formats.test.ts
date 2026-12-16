import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { Buffer } from "node:buffer";
import mammoth from "mammoth";
import { PDFDocument, PDFPage } from "pdf-lib";
import { sourceSignature } from "../src/ai/sourceIdentity";
import { saveTechniqueSnapshot } from "../src/ai/techniqueSnapshots";
import { parseAiExportDocument } from "../src/platform/aiExportReference/aiExportDocModel.js";
import { buildExportDocxBlob } from "../src/platform/aiExportReference/aiExportDocRender.js";
import { buildExportPdfVectorBlob } from "../src/platform/aiExportReference/aiExportPdfVector.js";
import {
  AI_EXPORT_MISSING_SNAPSHOT_TEXT,
  aiExportFileName,
  aiExportKindLabel,
  buildAiExportDocument,
  copyAiExportText,
  downloadAiExportWord,
  exportAiDocument,
} from "../src/platform/aiExport";
import type { Chart } from "../src/types";

function readBlobBytes(blob: Blob): Promise<Uint8Array> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(new Uint8Array(reader.result as ArrayBuffer));
    reader.onerror = () => reject(reader.error ?? new Error("readAsArrayBuffer failed"));
    reader.readAsArrayBuffer(blob);
  });
}

const CHART: Chart = {
  kind: "astrology",
  name: "测试盘",
  params: { date: "1990-01-01", time: "12:00", zone: "+08:00", cityName: "杭州", latitude: 30.25, longitude: 120.17, gender: "女", hsys: 1, zodiacal: 0 },
  coreVersion: "test-1",
  result: {},
  calculatedAt: "2026-10-23T00:00:00.000Z",
};

const stubDownload = () => {
  const captured: Blob[] = [];
  const createObjectURL = vi.fn((blob: Blob) => { captured.push(blob); return "blob:test"; });
  (URL as unknown as { createObjectURL: (blob: Blob) => string }).createObjectURL = createObjectURL as unknown as (blob: Blob) => string;
  (URL as unknown as { revokeObjectURL: (url: string) => void }).revokeObjectURL = vi.fn();
  const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => undefined);
  return { captured, createObjectURL, click };
};

describe("AI 导出（顶栏「AI 导出」四出口的数据层）", () => {
  beforeEach(() => localStorage.clear());

  it("无判读快照：正文只有命盘参数，并写明缺什么（不伪造判读）", () => {
    const doc = buildAiExportDocument({ kind: "astrology", chart: CHART, profileName: "我" });
    expect(doc.hasSnapshot).toBe(false);
    expect(doc.text).toContain(AI_EXPORT_MISSING_SNAPSHOT_TEXT);
    expect(doc.text).toContain("档案：我");
    expect(doc.text).toContain("杭州");
    expect(doc.title).toBe("玄语 · " + aiExportKindLabel("astrology"));
  });

  it("有判读快照：正文取快照原文，hasSnapshot 为真", () => {
    saveTechniqueSnapshot("astrology", "上升狮子，日主丙火。");
    const doc = buildAiExportDocument({ kind: "astrology", chart: CHART });
    expect(doc.hasSnapshot).toBe(true);
    expect(doc.text).toContain("上升狮子，日主丙火。");
    expect(doc.text).not.toContain(AI_EXPORT_MISSING_SNAPSHOT_TEXT);
  });

  it("文件名：带技法中文名与时间戳、按格式换扩展名、去掉文件系统非法字符", () => {
    const now = new Date(Date.UTC(2026, 9, 23, 4, 5, 6));
    expect(aiExportFileName("astrology", "txt", now)).toMatch(/\.txt$/);
    expect(aiExportFileName("astrology", "word", now)).toMatch(/\.docx$/);
    expect(aiExportFileName("astrology", "pdf", now)).toMatch(/\.pdf$/);
    expect(aiExportFileName("a/b:c*d?e", "txt", now)).not.toMatch(/[\\/:*?"<>|]/);
  });

  it("复制：剪贴板可用时直通；被拒时退化 textarea + execCommand", async () => {
    const writeText = vi.fn(async () => undefined);
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    await expect(copyAiExportText("正文")).resolves.toBe(true);
    expect(writeText).toHaveBeenCalledWith("正文");

    const denied = vi.fn(async () => { throw new Error("denied"); });
    Object.defineProperty(navigator, "clipboard", { value: { writeText: denied }, configurable: true });
    const execCommand = vi.fn(() => true);
    Object.defineProperty(document, "execCommand", { value: execCommand, configurable: true });
    await expect(copyAiExportText("正文")).resolves.toBe(true);
    expect(execCommand).toHaveBeenCalledWith("copy");
  });

  it("Word：生成可读取正文的真实 docx 文件", async () => {
    const doc = buildAiExportDocument({ kind: "astrology", chart: CHART });
    const { captured, click } = stubDownload();
    await expect(downloadAiExportWord(doc)).resolves.toBe(true);
    expect(click).toHaveBeenCalledTimes(1);
    expect(captured).toHaveLength(1);
    expect(captured[0].type).toContain("application/vnd.openxmlformats-officedocument.wordprocessingml.document");
    const bytes = await readBlobBytes(captured[0]);
    expect(Array.from(bytes.slice(0, 2))).toEqual([0x50, 0x4b]);
    const extracted = await mammoth.extractRawText({ buffer: Buffer.from(bytes) });
    expect(extracted.value).toContain("玄语");
    expect(extracted.value).toContain("杭州");
    click.mockRestore();
  });

  it("exportAiDocument：TXT、Word、PDF 均生成下载，PDF 可被解析", async () => {
    const doc = buildAiExportDocument({ kind: "astrology", chart: CHART });
    const { createObjectURL, click } = stubDownload();
    await expect(exportAiDocument(doc, "txt")).resolves.toBe("download");
    await expect(exportAiDocument(doc, "word")).resolves.toBe("download");
    const font = readFileSync("src/assets/fonts/XuanyuCJK-subset.ttf");
    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: true, arrayBuffer: async () => Uint8Array.from(font).buffer })));
    await expect(exportAiDocument(doc, "pdf")).resolves.toBe("download");
    expect(createObjectURL).toHaveBeenCalledTimes(3);
    const pdfBlob = createObjectURL.mock.calls[2][0] as Blob;
    expect(pdfBlob.type).toBe("application/pdf");
    expect((await PDFDocument.load(await readBlobBytes(pdfBlob))).getPageCount()).toBeGreaterThan(0);
    vi.unstubAllGlobals();
    click.mockRestore();
  });

  it("PDF 遇到字体缺字时回退打印，弹窗被拦时明确失败", async () => {
    const doc = { ...buildAiExportDocument({ kind: "astrology", chart: CHART }), text: "需要保留表情 😀" };
    const view = { document: { open: vi.fn(), write: vi.fn(), close: vi.fn() } };
    const open = vi.spyOn(window, "open").mockReturnValue(view as unknown as Window);
    await expect(exportAiDocument(doc, "pdf")).resolves.toBe("print");
    expect(view.document.write).toHaveBeenCalledWith(expect.stringContaining("需要保留表情 😀"));
    open.mockReturnValue(null);
    await expect(exportAiDocument(doc, "pdf")).resolves.toBe(false);
    open.mockRestore();
  });

  it("河洛导出拒绝匿名旧正文和其他生辰正文，只接收当前来源", () => {
    const chart = { ...CHART, kind: "heluo" };
    saveTechniqueSnapshot("heluo", "匿名旧河洛正文");
    expect(buildAiExportDocument({ kind: "heluo", chart }).hasSnapshot).toBe(false);
    saveTechniqueSnapshot("heluo", "同源河洛正文", { sourceSignature: sourceSignature(chart) });
    expect(buildAiExportDocument({ kind: "heluo", chart }).hasSnapshot).toBe(true);
    const other = { ...chart, params: { ...chart.params, date: "1991-01-01" } };
    expect(buildAiExportDocument({ kind: "heluo", chart: other }).hasSnapshot).toBe(false);
  });
});

describe("searchable PDF layout", () => {
  beforeEach(() => {
    vi.stubGlobal("fetch", vi.fn(async (url: string) => {
      const file = String(url).split("/").at(-1)!.split("?")[0];
      return { ok: true, arrayBuffer: async () => Uint8Array.from(readFileSync(`src/assets/fonts/${file}`)).buffer };
    }));
  });
  afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

  it("keeps the original ordered markers across intervening paragraphs", async () => {
    const draw = vi.spyOn(PDFPage.prototype, "drawText");
    await buildExportPdfVectorBlob({ tech: "编号", text: "[正文]\n3. 第一项\n\n另起一段\n\n7. 第二项\n  4) 子项" });
    expect(draw.mock.calls.map(([text]) => text).filter(text => /^\d[.)]$/.test(text))).toEqual(["3.", "7.", "4)"]);
  });

  it("wraps an unbroken Latin identifier inside its own table cell", async () => {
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
    const document = await PDFDocument.load(await readBlobBytes(blob));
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
    expect((await PDFDocument.load(await readBlobBytes(blob))).getPageCount()).toBeGreaterThan(0);
  });

  it("keeps the diacritics in Tibetan and Indian mansion names", async () => {
    const blob = await buildExportPdfVectorBlob({ tech: "藏历藏占", text: "[宿]\n参 Ārdrā；柳 Āśleṣā；翼 Uttaraphalgunī" });
    expect((await PDFDocument.load(await readBlobBytes(blob))).getPageCount()).toBeGreaterThan(0);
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

describe("export table boundaries", () => {
  const ADJACENT_TABLES = `[星盘信息]\n| 宫位 | 宫头 |\n| --- | --- |\n| 第一宫 | 双鱼 0° |\n| 星曜 | 位置 | 运动 |\n| --- | --- | --- |\n| 水星 | 摩羯 2° | 逆行 -0.008 |\n`;

  it("keeps adjacent tables with different columns separate", () => {
    expect(parseAiExportDocument(ADJACENT_TABLES).sections[0].blocks).toEqual([
      { type: "table", headers: ["宫位", "宫头"], aligns: ["left", "left"], rows: [["第一宫", "双鱼 0°"]] },
      { type: "table", headers: ["星曜", "位置", "运动"], aligns: ["left", "left", "left"], rows: [["水星", "摩羯 2°", "逆行 -0.008"]] },
    ]);
  });

  it("preserves the last column of the second table in the Word file", async () => {
    const blob = await buildExportDocxBlob({ tech: "印占", text: ADJACENT_TABLES });
    const text = (await mammoth.extractRawText({ buffer: Buffer.from(await readBlobBytes(blob)) })).value;
    expect(text).toContain("逆行 -0.008");
  });
});
