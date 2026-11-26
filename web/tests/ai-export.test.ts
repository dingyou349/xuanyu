import { sourceSignature } from "../src/ai/sourceIdentity";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { Buffer } from "node:buffer";
import mammoth from "mammoth";
import { PDFDocument } from "pdf-lib";
import {
  AI_EXPORT_MISSING_SNAPSHOT_TEXT,
  aiExportFileName,
  aiExportKindLabel,
  buildAiExportDocument,
  copyAiExportText,
  downloadAiExportWord,
  exportAiDocument,
} from "../src/platform/aiExport";
import { saveTechniqueSnapshot } from "../src/ai/techniqueSnapshots";
import type { Chart } from "../src/types";

// jsdom 的 Blob 没有 text()（真实浏览器有），用 FileReader 读字节与文本。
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
  params: {
    date: "1990-01-01",
    time: "12:00",
    zone: "+08:00",
    cityName: "杭州",
    latitude: 30.25,
    longitude: 120.17,
    gender: "女",
    hsys: 1,
    zodiacal: 0,
  },
  coreVersion: "test-1",
  result: {},
  calculatedAt: "2026-10-23T00:00:00.000Z",
};

describe("AI 导出（顶栏「AI 导出」四出口的数据层）", () => {
  beforeEach(() => {
    localStorage.clear();
  });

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
    const weird = aiExportFileName("a/b:c*d?e", "txt", now);
    expect(weird).not.toMatch(/[\\/:*?"<>|]/);
  });

  it("复制：剪贴板可用时直通；被拒时退化 textarea + execCommand", async () => {
    const writeText = vi.fn(async () => undefined);
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    await expect(copyAiExportText("正文")).resolves.toBe(true);
    expect(writeText).toHaveBeenCalledWith("正文");

    const denied = vi.fn(async () => {
      throw new Error("denied");
    });
    Object.defineProperty(navigator, "clipboard", { value: { writeText: denied }, configurable: true });
    const execCommand = vi.fn(() => true);
    Object.defineProperty(document, "execCommand", { value: execCommand, configurable: true });
    await expect(copyAiExportText("正文")).resolves.toBe(true);
    expect(execCommand).toHaveBeenCalledWith("copy");
  });

  it("Word：生成可读取正文的真实 docx 文件", async () => {
    const doc = buildAiExportDocument({ kind: "astrology", chart: CHART });
    const captured: Blob[] = [];
    (URL as unknown as { createObjectURL: (blob: Blob) => string }).createObjectURL = vi.fn((blob: Blob) => {
      captured.push(blob);
      return "blob:test";
    }) as unknown as (blob: Blob) => string;
    (URL as unknown as { revokeObjectURL: (url: string) => void }).revokeObjectURL = vi.fn();
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => undefined);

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
    const createObjectURL = vi.fn((_blob: Blob) => "blob:test");
    (URL as unknown as { createObjectURL: (blob: Blob) => string }).createObjectURL = createObjectURL as unknown as (blob: Blob) => string;
    (URL as unknown as { revokeObjectURL: (url: string) => void }).revokeObjectURL = vi.fn();
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => undefined);

    await expect(exportAiDocument(doc, "txt")).resolves.toBe("download");
    await expect(exportAiDocument(doc, "word")).resolves.toBe("download");
    const font = readFileSync("src/assets/fonts/HorosaCJK-subset.ttf");
    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: true, arrayBuffer: async () => Uint8Array.from(font).buffer })));
    await expect(exportAiDocument(doc, "pdf")).resolves.toBe("download");
    expect(createObjectURL).toHaveBeenCalledTimes(3);
    const pdfBlob = createObjectURL.mock.calls[2][0] as Blob;
    expect(pdfBlob.type).toBe("application/pdf");
    const pdf = await PDFDocument.load(await readBlobBytes(pdfBlob));
    expect(pdf.getPageCount()).toBeGreaterThan(0);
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
});

it("河洛导出拒绝匿名旧正文和其他生辰正文，只接收当前来源",()=>{
 const chart={...CHART,kind:"heluo"};
 saveTechniqueSnapshot("heluo","匿名旧河洛正文");
 expect(buildAiExportDocument({kind:"heluo",chart}).hasSnapshot).toBe(false);
 saveTechniqueSnapshot("heluo","同源河洛正文",{sourceSignature:sourceSignature(chart)});
 expect(buildAiExportDocument({kind:"heluo",chart}).hasSnapshot).toBe(true);
 const other={...chart,params:{...chart.params,date:"1991-01-01"}};
 expect(buildAiExportDocument({kind:"heluo",chart:other}).hasSnapshot).toBe(false);
});
