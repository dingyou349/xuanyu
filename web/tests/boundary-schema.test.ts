import { describe, expect, it } from "vitest";
import {
  normalizeDianjiBaseLines,
  normalizeDianjiChapterPayload,
  normalizeDianjiReadingLines,
  parseJsonObject,
  pickEnum,
} from "../src/platform/boundarySchema";

describe("boundarySchema I/O normalizers", () => {
  it("parses valid JSON objects and rejects arrays, primitives, and malformed JSON", () => {
    expect(parseJsonObject('{"a":1}')).toEqual({ a: 1 });
    expect(parseJsonObject("[1,2,3]")).toBeNull();
    expect(parseJsonObject('"hello"')).toBeNull();
    expect(parseJsonObject("{bad")).toBeNull();
    expect(parseJsonObject(null)).toBeNull();
  });

  it("picks strictly allowed enum values with typed fallback", () => {
    const allowed = ["card", "table"] as const;
    expect(pickEnum("table", allowed, "card")).toBe("table");
    expect(pickEnum("grid", allowed, "card")).toBe("card");
    expect(pickEnum(42, allowed, "card")).toBe("card");
  });

  it("normalizes Kanripo pages, Wikisource paras, and plain arrays for DianJi base layer", () => {
    expect(normalizeDianjiBaseLines(["甲", "乙"])).toEqual(["甲", "乙"]);
    expect(normalizeDianjiBaseLines({ paras: ["第一段", "第二段"] })).toEqual(["第一段", "第二段"]);
    expect(
      normalizeDianjiBaseLines({
        pages: [
          {
            id: "000-1a",
            lines: ["* 忽略注释行", "　欽定四庫全書　", "  提要  "],
          },
        ],
      }),
    ).toEqual(["欽定四庫全書提要"]);
    expect(normalizeDianjiBaseLines(null)).toEqual([]);
    expect(normalizeDianjiBaseLines("corrupt")).toEqual([]);
  });

  it("normalizes full DianJi chapter payloads safely at client boundary", () => {
    const normalized = normalizeDianjiChapterPayload({
      bookId: "kr3g0042",
      idx: 0,
      reading: { paras: ["句读正文"] },
      base: { pages: [{ id: "1a", lines: ["　原文　"] }] },
      blocks: "invalid-blocks",
    });
    expect(normalized.reading).toEqual(["句读正文"]);
    expect(normalized.base).toEqual(["原文"]);
    expect(normalized.blocks).toBeUndefined();
    expect(normalizeDianjiReadingLines({ paras: ["一"] })).toEqual(["一"]);
  });
});
