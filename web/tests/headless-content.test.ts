import { Buffer } from "node:buffer";
import mammoth from "mammoth";
import { PDFDocument, PDFPage } from "pdf-lib";
import { describe, expect, it, vi } from "vitest";
import { renderHeadlessDocument, validateHeadlessSkillTriggers } from "../src/headless/content";

describe("headless content export", () => {
  const title = "工作会话";
  const text = "# 工作会话\n\n## 用户\n\n甲子 **月令**\n\n## 星阙 AI\n\n土星 ♄ א Aleph";

  it("builds a Word document with the actual Chinese conversation text", async () => {
    const bytes = await renderHeadlessDocument({ format: "docx", title, text });
    const content = (await mammoth.extractRawText({ buffer: Buffer.from(bytes) })).value;
    expect(content).toContain("甲子 **月令**");
    expect(content).toContain("土星 ♄ א Aleph");
  });

  it("embeds the existing search-capable CJK and fallback fonts without a Web origin", async () => {
    const draw = vi.spyOn(PDFPage.prototype, "drawText");
    const fetcher = vi.fn(() => { throw Error("Headless export does not fetch remote or inline URLs"); });
    vi.stubGlobal("fetch", fetcher);
    try {
      const bytes = await renderHeadlessDocument({ format: "pdf", title, text });
      expect((await PDFDocument.load(bytes)).getPageCount()).toBeGreaterThan(0);
      expect(draw.mock.calls.map(([value]) => value).join(" ")).toContain("月令");
      expect(draw.mock.calls.map(([value]) => value).join(" ")).toContain("♄");
      expect(draw.mock.calls.map(([value]) => value).join(" ")).toContain("א");
      expect(fetcher).not.toHaveBeenCalled();
    } finally {
      draw.mockRestore();
      vi.unstubAllGlobals();
    }
  }, 30_000);

  it("uses the desktop slash-command aliases when checking skills", () => {
    expect(validateHeadlessSkillTriggers({ triggers: ["HELP", "本机技能"] })).toEqual({ conflicts: ["HELP"] });
  });
});
