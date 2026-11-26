import { describe, expect, it } from "vitest";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";
import oracle from "./fixtures/liuyao-doctrine-original-source-oracle.json";
import { DOCTRINE } from "../src/platform/liuyao/data/tianjiDoctrine.js";
import {
  ASK_TO_DOCTRINE,
  doctrineSummaryFor,
  loadDoctrine,
  getDoctrine,
  setDoctrine,
} from "../src/platform/liuyao/data/liuyaoDoctrineCache.js";

/**
 * 六爻《断易天机》断语库（478KB 古籍抽取件）与其访问层逐字移植验收。
 * 金标由原版 tianjiDoctrine.js + liuyaoDoctrineCache.js 独立执行生成：40 门 / 2374 条 / 23 类摘要。
 */
const sha = (text: string | Buffer) => createHash("sha256").update(text).digest("hex");

describe("六爻 · 断易天机断语库（原版随包）", () => {
  it("数据与访问层与原版逐字节一致", async () => {
    const root = path.resolve(process.cwd(), "src/platform/liuyao/data");
    for (const name of ["tianjiDoctrine.js", "liuyaoDoctrineCache.js"]) {
      const bytes = await readFile(path.join(root, name));
      expect(sha(bytes), name).toBe((oracle.meta.originalFiles as any)[name]);
    }
  });

  it("40 门 / 2374 条全量在包，逐门条数与首尾条一致", () => {
    const menNames = Object.keys(DOCTRINE as any);
    expect(menNames.length).toBe(oracle.meta.menCount);
    expect(menNames.length).toBe(40);
    let total = 0;
    for (const men of oracle.men) {
      const rows = (DOCTRINE as any)[men.men];
      expect(rows, men.men).toBeTruthy();
      expect(rows.length, men.men).toBe(men.count);
      expect({ source: rows[0].source, text: rows[0].text }, men.men).toEqual(men.first);
      if (men.last) {
        const last = rows[rows.length - 1];
        expect({ source: last.source, text: last.text }, men.men).toEqual(men.last);
      }
      total += rows.length;
    }
    expect(total).toBe(oracle.meta.totalRows);
    expect(total).toBe(2374);
  });

  it("23 类占测摘要与原版一致（含未知 askType 与空库边界）", () => {
    const askTypes = Object.keys(ASK_TO_DOCTRINE);
    expect(askTypes.length).toBe(oracle.meta.askTypes);
    for (const askType of askTypes) {
      expect(doctrineSummaryFor(askType, DOCTRINE), askType)
        .toEqual((oracle.summaries as any)[askType]);
    }
    expect(doctrineSummaryFor("__nope__", DOCTRINE)).toEqual(oracle.summaries.__unknownAskType);
    expect(doctrineSummaryFor("self", {})).toEqual(oracle.summaries.__emptyDoctrine);
  });

  it("loadDoctrine 真载入原版库（非空壳），getDoctrine 同步缓存可用", async () => {
    const loaded = await loadDoctrine();
    expect(loaded).toBeTruthy();
    expect(Object.keys(loaded as any).length).toBe(40);
    expect(getDoctrine()).toBe(loaded);
    // 外部回填：显示层自载后可同步给快照缓存，避免二次 import
    setDoctrine(null);
    expect(getDoctrine()).toBe(loaded);
  });
});
