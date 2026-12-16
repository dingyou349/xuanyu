import { chooseSelectElementValue } from "./helpers/select";
import React from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { writeStudioPinnedSidebar, writeStudioViewMode } from "../src/hooks/useStudioPreferences";
import { stubLiuyaoDesktop } from "./helpers/liuyaoDesktop";
beforeEach(() => { stubLiuyaoDesktop(); });
afterEach(() => { vi.unstubAllGlobals(); });
beforeEach(() => { writeStudioViewMode("liuyao", "pro"); writeStudioPinnedSidebar("liuyao", true); });
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { LiuYaoNativeBoard } from "../src/renderers/liuyao/LiuYaoNativeBoard";
import { collectMountedAiSnapshots } from "../src/ai/snapshotRegistry";
import { __resetTechniqueSnapshots } from "../src/ai/techniqueSnapshots";
import { readGuazhanGtSnapshot } from "../src/ai/original/mantic/guazhanGtSnapshot";
import { computeLiuyaoCase } from "../src/platform/liuyao/compute";

const chart = {
  kind: "guazhan",
  params: {
    date: "2026-10-17", time: "12:00:00", zone: "+08:00",
    castMode: "manual" as const, lines: "1,1,1,0,0,0", moving: "2",
  },
};

beforeEach(() => { localStorage.clear(); writeStudioViewMode("liuyao", "pro"); writeStudioPinnedSidebar("liuyao", true); __resetTechniqueSnapshots(); });
afterEach(() => __resetTechniqueSnapshots());

it("手选用神重算判读并随事盘保存，切回自动不改变卦象", async () => {
  const onSaveParams = vi.fn();
  render(<LiuYaoNativeBoard chart={chart} onSaveParams={onSaveParams} />);
  const summary = await screen.findByRole("region", { name: "用神、原神、忌神与仇神" });
  const initial = summary.textContent;
  const choice = screen.getByLabelText("六爻用神手选");
  chooseSelectElementValue(choice, "妻财");
  expect(summary).toHaveTextContent("手选");
  expect(summary).toHaveTextContent("妻财");
  await waitFor(() => {
    const saved = onSaveParams.mock.lastCall?.[0];
    expect(JSON.parse(saved.options.liuyaoSettings).settings.yongOverride).toBe("妻财");
    expect(JSON.parse(saved.options.liuyaoFrozenCast)).toMatchObject({ lines: [1, 1, 1, 0, 0, 0], moving: [2] });
  });
  chooseSelectElementValue(choice, "");
  expect(summary.textContent).toBe(initial);
});

it("飞伏切为逐爻全标时盘面显示六处伏神，切回后恢复原样", async () => {
  const onSaveParams = vi.fn();
  render(<LiuYaoNativeBoard chart={chart} onSaveParams={onSaveParams} />);
  const lines = await screen.findByRole("list", { name: "本卦六爻 地天泰" });
  const labels = () => within(lines).getAllByRole("listitem").map(item => item.getAttribute("aria-label") || "");
  const before = labels();
  expect(before.filter(label => label.includes("伏神")).length).toBeLessThan(6);
  const choice = screen.getByLabelText("六爻飞伏口径");
  chooseSelectElementValue(choice, "all");
  expect(labels().filter(label => label.includes("伏神"))).toHaveLength(6);
  fireEvent.click(screen.getByRole("tab", { name: "装卦" }));
  const table = screen.getByRole("table", { name: "六爻装卦表" });
  const tableFushen = () => within(table).getAllByRole("row").slice(1).map(row => within(row).getAllByRole("cell")[1].textContent);
  expect(tableFushen()).toHaveLength(6);
  expect(tableFushen()).not.toContain("—");
  await waitFor(() => {
    const saved = onSaveParams.mock.lastCall?.[0];
    expect(JSON.parse(saved.options.liuyaoSettings).settings.fushen).toBe("all");
    expect(JSON.parse(saved.options.liuyaoFrozenCast)).toMatchObject({ lines: [1, 1, 1, 0, 0, 0], moving: [2] });
    const snapshot = collectMountedAiSnapshots().find(item => item.id === "liuyao.hexagram")?.text || "";
    expect(snapshot.split("\n").filter(line => /^· [1-6]爻 /.test(line) && line.includes("伏神"))).toHaveLength(6);
  });
  chooseSelectElementValue(choice, "missing");
  expect(labels()).toEqual(before);
  expect(tableFushen().filter(value => value !== "—").length).toBeLessThan(6);
});

it("乾为天的两套世身标在对应爻，侧车与文本快照随之更新", async () => {
  const qian = { ...chart, params: { ...chart.params, lines: "1,1,1,1,1,1", moving: "" } };
  render(<LiuYaoNativeBoard chart={qian} />);
  const lines = await screen.findByRole("list", { name: "本卦六爻 乾为天" });
  const row = (pos: number) => within(lines).getAllByRole("listitem").find(item => item.getAttribute("data-pos") === String(pos))!;
  const choice = screen.getByLabelText("六爻世身口径");
  chooseSelectElementValue(choice, "standard");
  expect(row(5)).toHaveAccessibleName(/世身/);
  expect(row(2)).not.toHaveAccessibleName(/世身/);
  fireEvent.click(screen.getByRole("tab", { name: "断诀" }));
  expect(screen.getByText(/世身（子午起）：第5爻/)).toBeInTheDocument();
  await waitFor(() => {
    const gt = readGuazhanGtSnapshot();
    expect(gt.status).toBe("ready");
    if (gt.status === "ready") expect(gt.structuredGT.keyFactors.shiShen).toMatchObject({ mode: "standard", pos: 5 });
    expect(collectMountedAiSnapshots().find(item => item.id === "liuyao.hexagram")?.text).toContain("世身：第5爻");
  });
  chooseSelectElementValue(choice, "lichunfeng");
  expect(row(2)).toHaveAccessibleName(/世身/);
  expect(row(5)).not.toHaveAccessibleName(/世身/);
  expect(screen.getByText(/世身（亥子起）：第2爻/)).toBeInTheDocument();
  await waitFor(() => {
    const gt = readGuazhanGtSnapshot();
    if (gt.status !== "ready") throw new Error("结构化结果未就绪");
    expect(gt.structuredGT.keyFactors.shiShen).toMatchObject({ mode: "lichunfeng", pos: 2 });
    expect(collectMountedAiSnapshots().find(item => item.id === "liuyao.hexagram")?.text).toContain("世身：第2爻");
  });
  chooseSelectElementValue(choice, "off");
  expect(within(lines).getAllByRole("listitem").every(item => !item.getAttribute("aria-label")?.includes("世身"))).toBe(true);
  const gt = readGuazhanGtSnapshot();
  if (gt.status !== "ready") throw new Error("结构化结果未就绪");
  expect(gt.structuredGT.keyFactors.shiShen).toBeNull();
  expect(collectMountedAiSnapshots().find(item => item.id === "liuyao.hexagram")?.text).not.toContain("世身：第");
});

it("变爻范围改为盲派时显示并保存引擎的他爻作用", async () => {
  const value = { ...chart, params: { ...chart.params, lines: "0,1,0,1,0,1", moving: "3" } };
  const onSaveParams = vi.fn();
  const expected = computeLiuyaoCase({ ...value.params, liuyaoSettings: { bianyaoScope: "blind" } });
  expect(expected.ok).toBe(true);
  const effects = expected.analysis!.dongBian!.blindEffects!;
  expect(effects.length).toBeGreaterThan(0);
  render(<LiuYaoNativeBoard chart={value} onSaveParams={onSaveParams} />);
  await screen.findByRole("list", { name: "本卦六爻 火水未济" });
  fireEvent.click(screen.getByRole("tab", { name: "装卦" }));
  expect(screen.queryByText("盲派 · 变爻作用本卦他爻")).not.toBeInTheDocument();
  const choice = screen.getByLabelText("六爻变爻范围");
  chooseSelectElementValue(choice, "blind");
  const panel = screen.getByRole("region", { name: "盲派变爻作用" });
  for (const effect of effects) expect(panel).toHaveTextContent(`第${effect.from}爻(变)${effect.rel}第${effect.to}爻 ${effect.toLiuqin}`);
  await waitFor(() => {
    const saved = onSaveParams.mock.lastCall?.[0];
    expect(JSON.parse(saved.options.liuyaoSettings).settings.bianyaoScope).toBe("blind");
    expect(JSON.parse(saved.options.liuyaoFrozenCast)).toMatchObject({ lines: [0, 1, 0, 1, 0, 1], moving: [3] });
    const snapshot = collectMountedAiSnapshots().find(item => item.id === "liuyao.hexagram")?.text || "";
    for (const effect of effects) expect(snapshot).toContain(`第${effect.from}爻→第${effect.to}爻(${effect.toLiuqin})${effect.rel}`);
  });
  chooseSelectElementValue(choice, "traditional");
  expect(screen.queryByRole("region", { name: "盲派变爻作用" })).not.toBeInTheDocument();
  expect(collectMountedAiSnapshots().find(item => item.id === "liuyao.hexagram")?.text).not.toContain("盲派作用：");
});

it("恢复默认需确认，取消保留设置，确认后重置全部设置并保留卦象", async () => {
  localStorage.setItem("horosa.liuyao.settings.v1", JSON.stringify({ school: "yiyin", askType: "illness", yongOverride: "妻财", benming: "子", relatedCards: ["bian"], shenshaEx: { on: true, set: ["驿马"] } }));
  const onSaveParams = vi.fn();
  render(<LiuYaoNativeBoard chart={chart} onSaveParams={onSaveParams} />);
  const lines = await screen.findByRole("list", { name: "本卦六爻 地天泰" });
  const state = () => within(lines).getAllByRole("listitem").map(item => [item.getAttribute("data-pos"), item.getAttribute("data-yin"), item.getAttribute("data-moving")]);
  const before = state();
  const open = () => fireEvent.click(screen.getByRole("button", { name: "恢复默认设置" }));
  open();
  const dialog = screen.getByRole("dialog", { name: "恢复默认断卦设置？" });
  expect(dialog).toHaveTextContent("当前卦象不变");
  fireEvent.click(within(dialog).getByRole("button", { name: "取消" }));
  expect(screen.getByLabelText("六爻用神手选")).toHaveAttribute("data-value", "妻财");
  expect(JSON.parse(localStorage.getItem("horosa.liuyao.settings.v1")!).benming).toBe("子");
  open();
  fireEvent.click(within(screen.getByRole("dialog", { name: "恢复默认断卦设置？" })).getByRole("button", { name: "恢复默认" }));
  expect(screen.getByLabelText("六爻流派预设")).toHaveAttribute("data-value", "default");
  expect(screen.getByLabelText("六爻占测事项")).toHaveAttribute("data-value", "self");
  expect(screen.getByLabelText("六爻用神手选")).toHaveAttribute("data-value", "");
  expect(state()).toEqual(before);
  await waitFor(() => {
    const saved = JSON.parse(onSaveParams.mock.lastCall?.[0].options.liuyaoSettings).settings;
    expect(saved).toMatchObject({ school: "default", askType: "self", yongOverride: "", benming: "", relatedCards: null, shenshaEx: { on: false, set: null } });
    expect(JSON.parse(onSaveParams.mock.lastCall?.[0].options.liuyaoFrozenCast)).toMatchObject({ lines: [1, 1, 1, 0, 0, 0], moving: [2] });
    expect(JSON.parse(localStorage.getItem("horosa.liuyao.settings.v1")!)).toMatchObject(saved);
  });
});

it("月破口径改变应期、快照和事盘设置，不重新起卦", async () => {
  const onSaveParams = vi.fn();
  render(<LiuYaoNativeBoard chart={chart} onSaveParams={onSaveParams} />);
  await screen.findByRole("list", { name: "本卦六爻 地天泰" });
  const deck = within(screen.getByRole("complementary", { name: "六爻信息甲板" }));
  expect(deck.getByText(/月破:出月后逢填实或逢合/, { selector: "li" })).toBeInTheDocument();
  const choice = screen.getByLabelText("六爻月破口径");
  chooseSelectElementValue(choice, "always");
  expect(deck.getByText(/月破\(不论出月\):逢填实或逢合方应/, { selector: "li" })).toBeInTheDocument();
  expect(deck.queryByText(/月破:出月后逢填实或逢合/, { selector: "li" })).not.toBeInTheDocument();
  await waitFor(() => {
    const saved = onSaveParams.mock.lastCall?.[0];
    expect(JSON.parse(saved.options.liuyaoSettings).settings.yuepoMode).toBe("always");
    expect(JSON.parse(saved.options.liuyaoFrozenCast)).toMatchObject({ lines: [1, 1, 1, 0, 0, 0], moving: [2] });
    expect(collectMountedAiSnapshots().find(item => item.id === "liuyao.hexagram")?.text).toContain("月破(不论出月):逢填实或逢合方应");
    const gt = readGuazhanGtSnapshot();
    if (gt.status !== "ready") throw new Error("结构化结果未就绪");
    expect(JSON.stringify(gt.structuredGT.timeline?.yingqi)).toContain("月破(不论出月)");
  });
  chooseSelectElementValue(choice, "inMonth");
  expect(deck.getByText(/月破:出月后逢填实或逢合/, { selector: "li" })).toBeInTheDocument();
});

it("切换事盘时关闭旧盘的恢复确认，返回旧盘不会重开", async () => {
  const { rerender } = render(<LiuYaoNativeBoard chart={chart} />);
  await screen.findByRole("list", { name: "本卦六爻 地天泰" });
  fireEvent.click(screen.getByRole("button", { name: "恢复默认设置" }));
  expect(screen.getByRole("dialog", { name: "恢复默认断卦设置？" })).toBeInTheDocument();
  rerender(<LiuYaoNativeBoard chart={{ ...chart, params: { ...chart.params, lines: "1,1,1,1,1,1" } }} />);
  await screen.findByRole("list", { name: "本卦六爻 乾为天" });
  expect(screen.queryByRole("dialog", { name: "恢复默认断卦设置？" })).not.toBeInTheDocument();
  rerender(<LiuYaoNativeBoard chart={chart} />);
  await screen.findByRole("list", { name: "本卦六爻 地天泰" });
  expect(screen.queryByRole("dialog", { name: "恢复默认断卦设置？" })).not.toBeInTheDocument();
});
