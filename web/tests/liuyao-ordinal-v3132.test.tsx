import fs from "node:fs";
import path from "node:path";
import React from "react";
import { expect, it } from "vitest";
import { render, screen, within } from "@testing-library/react";
import { LiuYaoNativeBoard } from "../src/renderers/liuyao/LiuYaoNativeBoard";
import { LiuYaoHexagramBoard } from "../src/renderers/liuyao/LiuYaoHexagramBoard";
import { zhouyiOrdinal } from "../src/platform/liuyao/zhouyiOrdinal";
import { computeLiuyaoCase } from "../src/platform/liuyao/compute";
import { buildLiuYaoSnapshotText } from "../src/renderers/liuyao/liuyaoSnapshotText";
import { buildLiuYaoExportText } from "../src/renderers/liuyao/liuyaoExport";
import { buildGuazhanGt } from "../src/ai/original/mantic/guazhanGtSnapshot";

const params = {
  date: "2026-11-06", time: "22:59:00", zone: "+08:00", castMode: "manual" as const,
  lines: "1,1,1,0,0,0", moving: "2",
  nongli: { year: "丙午", monthGanZi: "戊戌", dayGanZi: "甲申", timeGanZi: "乙亥", time: "乙亥", monthInt: 9, dayInt: 28 },
};

it("地天泰在卦盘和概览中显示周易第十一卦，而非内部八宫索引", async () => {
  render(<LiuYaoNativeBoard chart={{ kind: "guazhan", params }} />);
  await screen.findByRole("list", { name: "本卦六爻 地天泰" });
  const board = screen.getByRole("region", { name: "六爻本变卦盘" });
  expect(within(board).getByText("第 11 卦")).toBeInTheDocument();
  expect(within(board).queryByText("第 52 卦")).toBeNull();
  const overview = screen.getByRole("tabpanel", { name: "概览" });
  expect(within(overview).getByText("第 11 卦")).toBeInTheDocument();
});

it("文本、TXT 和结构化结果区分周易卦序与内部索引", () => {
  const result = computeLiuyaoCase(params);
  expect(result.ok).toBe(true);
  const snapshot = buildLiuYaoSnapshotText({ result: result.analysis, cast: result.cast, nongli: result.nongli, params, settings: result.analysis.settings });
  const exported = buildLiuYaoExportText({ result: result.analysis, cast: result.cast, nongli: result.nongli, params });
  expect(snapshot).toContain("本卦：地天泰（第 11 卦）");
  expect(exported).toContain("本卦：地天泰（第 11 卦）");
  const gt = buildGuazhanGt({ analysis: result.analysis, cast: result.cast });
  expect(gt.ok).toBe(true);
  if (gt.ok) expect(gt.structuredGT.elements?.gua).toMatchObject({ zhouyiOrdinal: 11, index: 51 });
});


it("六十四卦周易卦序与随包原版卦库逐项一致", () => {
  const dir = path.resolve(__dirname, "../public/data/auxiliary/gua");
  const files = fs.readdirSync(dir).filter((file) => /^[01]{6}\.json$/.test(file));
  expect(files).toHaveLength(64);
  const ordinals = new Set<number>();
  for (const file of files) {
    const gua = JSON.parse(fs.readFileSync(path.join(dir, file), "utf8"));
    expect(gua.yao.join("")).toBe(file.slice(0, 6));
    expect(zhouyiOrdinal(gua.yao), file).toBe(gua.ord);
    ordinals.add(gua.ord);
  }
  expect(ordinals.size).toBe(64);
});

it("缺失或错误线值不会被当成第一个有效卦序", () => {
  for (const value of [undefined, null, [], new Array(6), [1, , 1, 0, 0, 0], [1, 1, 1, 0, 0], [1, 1, 1, 0, 0, 0, 0], [2, 1, 1, 0, 0, 0], ["1", 1, 1, 0, 0, 0], [NaN, 1, 1, 0, 0, 0]]) {
    expect(zhouyiOrdinal(value)).toBeNull();
  }
  const computed = computeLiuyaoCase(params);
  const analysis = { ...computed.analysis, gua: { ...computed.analysis.gua, value: [2, 1, 1, 0, 0, 0] } };
  render(<LiuYaoHexagramBoard analysis={analysis} cast={computed.cast} nongli={computed.nongli} />);
  expect(within(screen.getByRole("region", { name: "六爻本变卦盘" })).queryByText(/^第 \d+ 卦$/)).toBeNull();
  const input = { result: analysis, cast: computed.cast, nongli: computed.nongli, params, settings: analysis.settings };
  expect(buildLiuYaoSnapshotText(input)).not.toMatch(/本卦：地天泰（第 \d+ 卦）/);
  expect(buildLiuYaoExportText(input)).not.toMatch(/本卦：地天泰（第 \d+ 卦）/);
  const gt = buildGuazhanGt({ analysis, cast: computed.cast });
  if (gt.ok) expect(gt.structuredGT.elements?.gua).toMatchObject({ zhouyiOrdinal: null });
});
