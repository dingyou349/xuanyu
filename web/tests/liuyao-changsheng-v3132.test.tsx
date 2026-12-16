import { chooseSelectValue, chooseSelectElementValue } from "./helpers/select";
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
import { __resetTechniqueSnapshots } from "../src/ai/techniqueSnapshots";
import { readGuazhanGtSnapshot } from "../src/ai/original/mantic/guazhanGtSnapshot";
import { readLiuyaoCaseSettings } from "../src/platform/liuyao/caseSettings";

// 己亥日、地天泰：阴干土在水土与火土同宫两种口径下有不同的生旺墓。
const params = {
  date: "2026-10-17", time: "12:00:00", zone: "+08:00",
  castMode: "manual" as const, lines: "1,1,1,0,0,0", moving: "2",
  nongli: { year: "丙午", monthGanZi: "戊戌", dayGanZi: "己亥", timeGanZi: "庚午", monthInt: 1, dayInt: 1, time: "庚午" },
};
const chart = { kind: "guazhan", params };
const four = new Set(["长生", "帝旺", "墓", "绝"]);
const settingKey = "horosa.liuyao.settings.v1";

beforeEach(() => { localStorage.clear(); writeStudioViewMode("liuyao", "pro"); writeStudioPinnedSidebar("liuyao", true); __resetTechniqueSnapshots(); });
afterEach(() => __resetTechniqueSnapshots());

it("十二宫与生旺墓绝切换同时作用于本卦和装卦表，预设生效且不改变卦象", async () => {
  const onSaveParams = vi.fn();
  const initial = computeLiuyaoCase(params);
  expect(initial.ok).toBe(true);
  const rawStages = [...initial.analysis!.yaos!].sort((a, b) => b.pos - a.pos).map(y => y.changsheng).filter(Boolean) as string[];
  expect(rawStages.some(stage => !four.has(stage))).toBe(true);
  render(<LiuYaoNativeBoard chart={chart} onSaveParams={onSaveParams} />);
  const main = await screen.findByTestId("liuyao-hex-ben");
  fireEvent.click(screen.getByRole("tab", { name: "装卦" }));
  const table = screen.getByRole("table", { name: "六爻装卦表" });
  const stages = (node: HTMLElement) => within(node).queryAllByTestId("liuyao-changsheng").map(item => item.textContent);
  expect(stages(main)).toEqual(rawStages);
  expect(stages(table)).toEqual(rawStages);
  chooseSelectValue("六爻流派预设", "zengshan");
  expect(screen.getByLabelText("六爻长生用法")).toHaveAttribute("data-value", "four");
  expect(stages(main)).toEqual(rawStages.filter(stage => four.has(stage)));
  expect(stages(table)).toEqual(rawStages.filter(stage => four.has(stage)));
  const gt = readGuazhanGtSnapshot();
  if (gt.status !== "ready") throw new Error("结构化结果未就绪");
  const gtYaos = gt.structuredGT.elements?.yaos as Array<{ changsheng: string }>;
  expect(gtYaos.map(item => item.changsheng).reverse()).toEqual(rawStages);
  chooseSelectValue("六爻长生用法", "full12");
  expect(stages(main)).toEqual(rawStages);
  expect(stages(table)).toEqual(rawStages);
  await waitFor(() => {
    const saved = onSaveParams.mock.lastCall?.[0];
    expect(JSON.parse(saved.options.liuyaoSettings).settings.changshengUse).toBe("full12");
    expect(JSON.parse(saved.options.liuyaoFrozenCast)).toMatchObject({ lines: [1, 1, 1, 0, 0, 0], moving: [2] });
    expect(JSON.parse(localStorage.getItem(settingKey)!).changshengUse).toBe("full12");
  });
});

it("生旺墓按阴阳和土长生口径变化，关闭后隐藏信息并禁用相关选择", async () => {
  const onSaveParams = vi.fn();
  render(<LiuYaoNativeBoard chart={chart} onSaveParams={onSaveParams} />);
  await screen.findByRole("list", { name: "本卦六爻 地天泰" });
  fireEvent.click(screen.getByRole("tab", { name: "断诀" }));
  const card = screen.getByRole("region", { name: "日干禄马生旺墓" });
  expect(card).toHaveTextContent("分阴阳");
  expect(card).toHaveTextContent("禄午·马巳·生卯·旺亥·墓未");
  expect(screen.getByRole("region", { name: "用神禄马生旺墓" })).toHaveTextContent("兄弟辰:禄亥·马寅·生申·旺子·墓辰");
  const polarity = screen.getByLabelText("六爻生旺墓阴阳");
  const use = screen.getByLabelText("六爻长生用法");
  const soil = screen.getByLabelText("六爻土长生口径");
  chooseSelectElementValue(polarity, "classic");
  expect(card).toHaveTextContent("古法");
  expect(card).toHaveTextContent("禄午·马巳·生申·旺子·墓辰");
  chooseSelectElementValue(soil, "fire");
  expect(card).toHaveTextContent("禄午·马巳·生寅·旺午·墓戌");
  expect(screen.getByRole("region", { name: "用神禄马生旺墓" })).toHaveTextContent("兄弟辰:禄巳·马寅·生寅·旺午·墓戌");
  chooseSelectElementValue(polarity, "ziping");
  expect(card).toHaveTextContent("禄午·马巳·生酉·旺巳·墓丑");
  chooseSelectValue("六爻用神手选", "子孙");
  expect(screen.getByRole("region", { name: "用神禄马生旺墓" })).toHaveTextContent("子孙酉:禄子·马亥·生子·旺申·墓辰");
  chooseSelectElementValue(polarity, "classic");
  expect(screen.getByRole("region", { name: "用神禄马生旺墓" })).toHaveTextContent("子孙酉:禄巳·马亥·生巳·旺酉·墓丑");
  chooseSelectElementValue(polarity, "ziping");
  chooseSelectElementValue(soil, "off");
  expect(polarity).toBeDisabled();
  expect(use).toBeDisabled();
  expect(screen.queryByRole("region", { name: "日干禄马生旺墓" })).not.toBeInTheDocument();
  expect(screen.queryByRole("region", { name: "用神禄马生旺墓" })).not.toBeInTheDocument();
  expect(screen.queryAllByTestId("liuyao-changsheng")).toHaveLength(0);
  await waitFor(() => {
    const saved = onSaveParams.mock.lastCall?.[0];
    expect(JSON.parse(saved.options.liuyaoSettings).settings).toMatchObject({ tuChangsheng: "off", changshengYinYang: "ziping" });
    expect(JSON.parse(saved.options.liuyaoFrozenCast)).toMatchObject({ lines: [1, 1, 1, 0, 0, 0], moving: [2] });
  });
  chooseSelectElementValue(soil, "fire");
  expect(polarity).toBeEnabled();
  expect(use).toBeEnabled();
  expect(screen.getByRole("region", { name: "日干禄马生旺墓" })).toHaveTextContent("生酉·旺巳·墓丑");
});

it("无法识别的长生口径不会被静默保存成另一种设置", async () => {
  expect(readLiuyaoCaseSettings({ changshengYinYang: "future" }).status).toBe("invalid");
  const invalid = JSON.stringify({ version: 1, settings: { changshengUse: "future" } });
  const onSaveParams = vi.fn();
  render(<LiuYaoNativeBoard chart={{ ...chart, params: { ...params, options: { liuyaoSettings: invalid } } }} onSaveParams={onSaveParams} />);
  expect(await screen.findByRole("alert")).toHaveTextContent("设置无效");
  await waitFor(() => expect(onSaveParams.mock.lastCall?.[0]).toBeNull());
});

it("关闭断诀命中时仍保留独立的开局信息", async () => {
  const settings = JSON.stringify({ version: 1, settings: { doctrine: false } });
  render(<LiuYaoNativeBoard chart={{ ...chart, params: { ...params, options: { liuyaoSettings: settings } } }} />);
  await screen.findByRole("list", { name: "本卦六爻 地天泰" });
  fireEvent.click(screen.getByRole("tab", { name: "断诀" }));
  expect(screen.getByRole("region", { name: "日干禄马生旺墓" })).toHaveTextContent("生卯·旺亥·墓未");
  expect(screen.getByRole("region", { name: "用神禄马生旺墓" })).toHaveTextContent("兄弟辰");
});
