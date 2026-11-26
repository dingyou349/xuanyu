import { describe, expect, it } from "vitest";
import { Buffer } from "node:buffer";
import mammoth from "mammoth";
import { parseAiExportDocument } from "../src/platform/aiExportReference/aiExportDocModel.js";
import { buildExportDocxBlob } from "../src/platform/aiExportReference/aiExportDocRender.js";

const ADJACENT_TABLES = `[星盘信息]
| 宫位 | 宫头 |
| --- | --- |
| 第一宫 | 双鱼 0° |
| 星曜 | 位置 | 运动 |
| --- | --- | --- |
| 水星 | 摩羯 2° | 逆行 -0.008 |
`;

describe("export table boundaries", () => {
  it("keeps adjacent tables with different columns separate", () => {
    const blocks = parseAiExportDocument(ADJACENT_TABLES).sections[0].blocks;
    expect(blocks).toEqual([
      { type: "table", headers: ["宫位", "宫头"], aligns: ["left", "left"], rows: [["第一宫", "双鱼 0°"]] },
      { type: "table", headers: ["星曜", "位置", "运动"], aligns: ["left", "left", "left"], rows: [["水星", "摩羯 2°", "逆行 -0.008"]] },
    ]);
  });

  it("preserves the last column of the second table in the Word file", async () => {
    const blob = await buildExportDocxBlob({ tech: "印占", text: ADJACENT_TABLES });
    const bytes = await new Promise<ArrayBuffer>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as ArrayBuffer);
      reader.onerror = () => reject(reader.error);
      reader.readAsArrayBuffer(blob);
    });
    const text = (await mammoth.extractRawText({ buffer: Buffer.from(bytes) })).value;
    expect(text).toContain("逆行 -0.008");
  });
});
