import { chooseSelectValue } from "./helpers/select";
import React from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { writeStudioPinnedSidebar, writeStudioViewMode } from "../src/hooks/useStudioPreferences";
import { stubLiuyaoDesktop } from "./helpers/liuyaoDesktop";
beforeEach(() => { stubLiuyaoDesktop(); });
afterEach(() => { vi.unstubAllGlobals(); });
beforeEach(() => { writeStudioViewMode("liuyao", "pro"); writeStudioPinnedSidebar("liuyao", true); });
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { LiuYaoNativeBoard } from "../src/renderers/liuyao/LiuYaoNativeBoard";
import { computeLiuyaoCase } from "../src/platform/liuyao/compute";
import { buildGuazhanGt, readGuazhanGtSnapshot } from "../src/ai/original/mantic/guazhanGtSnapshot";
import { collectMountedAiSnapshots } from "../src/ai/snapshotRegistry";
import { __resetTechniqueSnapshots } from "../src/ai/techniqueSnapshots";
import { buildLiuYaoSnapshotText } from "../src/renderers/liuyao/liuyaoSnapshotText";
import { readYueLiuShen, YUE_LIUSHEN_NAMES } from "../src/platform/liuyao/yueLiuShenResult";
import { LiuYaoYueLiuShen } from "../src/renderers/liuyao/LiuYaoYueLiuShen";

// 戌月 = 第九月；地天泰的酉、丑、辰爻分别临勾陈、朱雀、白虎。
const params = {
  date: "2026-10-17", time: "12:00:00", zone: "+08:00",
  castMode: "manual" as const, lines: "1,1,1,0,0,0", moving: "2",
  nongli: { year: "丙午", monthGanZi: "戊戌", dayGanZi: "己亥", timeGanZi: "庚午", monthInt: 1, dayInt: 1, time: "庚午" },
};
const chart = { kind: "guazhan", params };
const settingKey = "horosa.liuyao.settings.v1";
const snapshot = () => collectMountedAiSnapshots().find(item => item.id === "liuyao.hexagram")?.text || "";
beforeEach(() => { localStorage.clear(); writeStudioViewMode("liuyao", "pro"); writeStudioPinnedSidebar("liuyao", true); __resetTechniqueSnapshots(); });
afterEach(() => __resetTechniqueSnapshots());

it("月建六神显示完整定局与六爻，概览和断诀同源，独立于日干六神", async () => {
  const onSaveParams = vi.fn();
  render(<LiuYaoNativeBoard chart={chart} onSaveParams={onSaveParams} />);
  await screen.findByRole("list", { name: "本卦六爻 地天泰" });
  expect(screen.queryByRole("region", { name: "月建六神（月令定局）" })).not.toBeInTheDocument();
  fireEvent.click(screen.getByLabelText("六爻月建六神"));
  const card = screen.getByRole("region", { name: "月建六神（月令定局）" });
  const map = within(card).getByRole("list", { name: "月建六神定局" });
  expect(within(map).getAllByRole("listitem").map(row => row.textContent)).toEqual(["青龙 戌", "朱雀 丑", "勾陈 酉", "螣蛇 申", "白虎 辰", "玄武 未"]);
  const rows = within(card).getByRole("list", { name: "月建六神逐爻" });
  expect(within(rows).getAllByRole("listitem").map(row => row.textContent)).toEqual([
    "上爻 酉 勾陈", "五爻 亥 不临", "四爻 丑 朱雀", "三爻 辰 白虎", "二爻 寅 不临", "初爻 子 不临",
  ]);
  await waitFor(() => {
    expect(JSON.parse(onSaveParams.mock.lastCall?.[0].options.liuyaoSettings).settings.yueLiushen).toBe(true);
    expect(JSON.parse(onSaveParams.mock.lastCall?.[0].options.liuyaoFrozenCast)).toMatchObject({ lines: [1, 1, 1, 0, 0, 0], moving: [2] });
    expect(JSON.parse(localStorage.getItem(settingKey)!).yueLiushen).toBe(true);
    expect(snapshot()).toContain("月建六神（月令定局）：青龙戌、朱雀丑、勾陈酉、螣蛇申、白虎辰、玄武未");
    expect(snapshot()).toContain("第6爻酉：勾陈");
    const gt = readGuazhanGtSnapshot();
    if (gt.status !== "ready") throw new Error("结构化结果未就绪");
    expect(gt.structuredGT.elements?.yueLiuShen).toMatchObject({ map: { 青龙: "戌", 朱雀: "丑" }, perYao: expect.arrayContaining([{ pos: 6, hits: ["勾陈"] }]) });
  });
  fireEvent.click(screen.getByLabelText("六爻显示六神"));
  expect(screen.getByRole("region", { name: "月建六神（月令定局）" })).toHaveTextContent("青龙 戌");
  const contents = card.textContent;
  fireEvent.click(screen.getByRole("tab", { name: "断诀" }));
  expect(screen.getByRole("region", { name: "月建六神（月令定局）" }).textContent).toBe(contents);
  fireEvent.click(screen.getByLabelText("六爻月建六神"));
  expect(screen.queryByRole("region", { name: "月建六神（月令定局）" })).not.toBeInTheDocument();
  await waitFor(() => expect(snapshot()).not.toContain("月建六神（月令定局）"));
});

it("断易天机预设启用月建六神，保存盘中的设置可恢复且不覆盖本机默认", async () => {
  const onSaveParams = vi.fn();
  const saved = JSON.stringify({ version: 1, settings: { school: "default", yueLiushen: true } });
  render(<LiuYaoNativeBoard chart={{ ...chart, params: { ...params, options: { liuyaoSettings: saved } } }} onSaveParams={onSaveParams} />);
  await screen.findByRole("region", { name: "月建六神（月令定局）" });
  expect(screen.getByLabelText("六爻月建六神")).toBeChecked();
  expect(localStorage.getItem(settingKey)).toBeNull();
  fireEvent.click(screen.getByLabelText("六爻月建六神"));
  await waitFor(() => {
    expect(JSON.parse(onSaveParams.mock.lastCall?.[0].options.liuyaoSettings).settings.yueLiushen).toBe(false);
    expect(JSON.parse(localStorage.getItem(settingKey)!).yueLiushen).toBe(false);
  });
  chooseSelectValue("六爻流派预设", "tianji");
  expect(screen.getByLabelText("六爻月建六神")).toBeChecked();
  expect(screen.getByRole("region", { name: "月建六神（月令定局）" })).toHaveTextContent("勾陈 酉");
});

it("月建六神缺失、错月或逐爻不一致时拒绝文本与结构化快照", () => {
  const computed = computeLiuyaoCase({ ...params, liuyaoSettings: { yueLiushen: true } });
  expect(computed.ok).toBe(true);
  const source = computed.analysis!;
  const yueAnn = source.yueLiuShenAnn as { map: Record<string, string>; perYao: Array<{ pos: number; hits: string[] }> };
  const broken = [
    { ...source, yueLiuShenAnn: null },
    { ...source, yueLiuShenAnn: { ...yueAnn, map: { ...yueAnn.map, 青龙: "寅" } } },
    { ...source, yueLiuShenAnn: { ...yueAnn, perYao: yueAnn.perYao.map((row: any) => row.pos === 6 ? { ...row, hits: [] } : row) } },
  ];
  for (const analysis of broken) {
    expect(buildLiuYaoSnapshotText({ result: analysis, cast: computed.cast, nongli: computed.nongli, settings: analysis.settings })).toBe("");
    const gt = buildGuazhanGt({ analysis, cast: computed.cast, settings: analysis.settings });
    expect(gt.ok).toBe(false);
    if (!gt.ok) expect(gt.reason).toContain("月建六神");
  }
});

it("十二月定局与参考端一致，同支的两个六神均保留", () => {
  const monthBranches = [..."寅卯辰巳午未申酉戌亥子丑"];
  const expected = ["寅巳丑辰申亥", "卯午寅卯酉子", "辰未卯寅戌丑", "巳申辰丑亥寅",
    "午酉巳子子卯", "未戌午亥丑辰", "申亥未戌寅巳", "酉子申酉卯午",
    "戌丑酉申辰未", "亥寅戌未巳申", "子卯亥午午酉", "丑辰子巳未戌"];
  monthBranches.forEach((branch, index) => {
    const computed = computeLiuyaoCase({ ...params, nongli: { ...params.nongli, monthGanZi: `甲${branch}` }, liuyaoSettings: { yueLiushen: true } });
    expect(computed.ok).toBe(true);
    const result = readYueLiuShen(computed.analysis);
    expect(result.status).toBe("valid");
    if (result.status !== "valid") return;
    expect(YUE_LIUSHEN_NAMES.map(name => result.map[name]).join("")).toBe(expected[index]);
    if (branch === "午") {
      expect(result.rows.find(row => row.pos === 1)).toMatchObject({ zhi: "子", hits: ["白虎", "螣蛇"] });
      const text = buildLiuYaoSnapshotText({ result: computed.analysis, cast: computed.cast });
      expect(text).toContain("第1爻子：白虎、螣蛇");
    }
  });
});

it("失配或缺失的月建六神在页面明确提示，关闭时不展示旧注记", () => {
  const computed = computeLiuyaoCase({ ...params, liuyaoSettings: { yueLiushen: true } });
  const broken = { ...computed.analysis, yueLiuShenAnn: null };
  const { rerender } = render(<LiuYaoYueLiuShen analysis={broken} settings={{ yueLiushen: true }} />);
  expect(screen.getByRole("status")).toHaveTextContent("月建六神暂无数据，或与当前卦盘不一致");
  rerender(<LiuYaoYueLiuShen analysis={{ ...computed.analysis, settings: { yueLiushen: false } }} settings={{ yueLiushen: true }} />);
  expect(screen.queryByRole("region", { name: "月建六神（月令定局）" })).not.toBeInTheDocument();
  expect(screen.queryByRole("status")).not.toBeInTheDocument();
});

it("六爻均未临时说明这是正常情况", () => {
  const computed = computeLiuyaoCase({ ...params, liuyaoSettings: { yueLiushen: true } });
  const yueAnn = computed.analysis!.yueLiuShenAnn as { perYao: Array<{ pos: number; hits: string[] }> };
  const analysis = { ...computed.analysis,
    yaos: computed.analysis!.yaos!.map((row: any) => ({ ...row, zhi: "子" })),
    yueLiuShenAnn: { ...yueAnn,
      perYao: yueAnn.perYao.map((row: any) => ({ ...row, hits: [] })) },
  };
  render(<LiuYaoYueLiuShen analysis={analysis} settings={{ yueLiushen: true }} />);
  expect(screen.getByRole("region", { name: "月建六神（月令定局）" })).toHaveTextContent("未临属常态");
});
