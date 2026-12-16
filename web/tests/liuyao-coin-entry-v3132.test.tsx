import { chooseSelectValue } from "./helpers/select";
import React from "react";
import { beforeEach, afterEach, expect, it, vi } from "vitest";
import { writeStudioPinnedSidebar, writeStudioViewMode } from "../src/hooks/useStudioPreferences";
import { stubLiuyaoDesktop } from "./helpers/liuyaoDesktop";
beforeEach(() => { stubLiuyaoDesktop(); });
afterEach(() => { vi.unstubAllGlobals(); });
beforeEach(() => { writeStudioViewMode("liuyao", "pro"); writeStudioPinnedSidebar("liuyao", true); });
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { LiuYaoNativeBoard } from "../src/renderers/liuyao/LiuYaoNativeBoard";
import { __resetTechniqueSnapshots } from "../src/ai/techniqueSnapshots";
import { computeLiuyaoCase, parseCoinFaces } from "../src/platform/liuyao/compute";
import { castByCoins } from "../src/platform/liuyao/adapter";
import { readLiuyaoCaseSettings } from "../src/platform/liuyao/caseSettings";

const params = {
  date: "2026-11-06", time: "19:13:22", zone: "+08:00", castMode: "manual",
  lines: "1,1,1,0,0,0", moving: "2",
  nongli: { year: "丙午", monthGanZi: "戊戌", dayGanZi: "甲申", timeGanZi: "甲戌", monthInt: 9, dayInt: 28, time: "甲戌" },
};
const chart = { id: "synthetic-a", kind: "guazhan", params };
const row = (name: string) => screen.getByRole("group", { name: `${name}爻逐掷` });
const choose = (name: string, backs: number) => fireEvent.click(within(row(name)).getByRole("button", { name: `${backs}背` }));
const pressed = (name: string, backs: number) => expect(within(row(name)).getByRole("button", { name: `${backs}背` })).toHaveAttribute("aria-pressed", "true");

beforeEach(() => { localStorage.clear(); writeStudioViewMode("liuyao", "pro"); writeStudioPinnedSidebar("liuyao", true); __resetTechniqueSnapshots(); });
afterEach(() => { vi.restoreAllMocks(); __resetTechniqueSnapshots(); });

it("逐掷先录入再成卦，结果与相同三钱组合一致并可保存和恢复", async () => {
  const save = vi.fn();
  const view = render(<LiuYaoNativeBoard chart={chart} onSaveParams={save} />);
  await screen.findByRole("list", { name: "本卦六爻 地天泰" });
  for (const button of within(row("初")).getAllByRole("button")) {
    expect(button).toHaveAttribute("data-solid-glass", "button");
  }
  for (const name of ["初", "二", "三", "四", "五", "上"]) pressed(name, 1);
  choose("初", 3); choose("二", 0); choose("三", 2);
  expect(screen.getByRole("list", { name: "本卦六爻 地天泰" })).toBeTruthy();
  expect(within(row("初")).getByText(/重.*老阳.*动/)).toBeTruthy();
  expect(within(row("二")).getByText(/交.*老阴.*动/)).toBeTruthy();
  const confirm = screen.getByRole("button", { name: "按录入成卦" });
  expect(confirm).toHaveAttribute("data-solid-glass", "button");
  fireEvent.click(confirm);
  await screen.findByRole("list", { name: "本卦六爻 天雷无妄" });
  expect(screen.getByLabelText("六爻本变卦盘")).toHaveTextContent("初爻、二爻");
  let snapshot: any;
  await waitFor(() => {
    snapshot = save.mock.calls.at(-1)?.[0];
    expect(snapshot?.options?.castMode).toBe("coins");
    expect(snapshot?.options?.liuyaoFrozenCast).toBeTruthy();
  });
  view.unmount();
  render(<LiuYaoNativeBoard chart={{ ...chart, id: "restored", params: snapshot }} />);
  await screen.findByRole("list", { name: "本卦六爻 天雷无妄" });
  expect(screen.getByLabelText("六爻本变卦盘")).toHaveTextContent("初爻、二爻");
});

it("切换字背口径时镜像草稿并保留已成之卦；重新成卦仍得到相同结果", async () => {
  render(<LiuYaoNativeBoard chart={chart} />);
  await screen.findByRole("list", { name: "本卦六爻 地天泰" });
  choose("初", 3); choose("二", 0); choose("三", 2);
  fireEvent.click(screen.getByRole("button", { name: "按录入成卦" }));
  await screen.findByRole("list", { name: "本卦六爻 天雷无妄" });
  chooseSelectValue("六爻字背口径", "alt");
  pressed("初", 0); pressed("二", 3); pressed("三", 1); pressed("四", 2);
  expect(within(row("初")).getByText(/重.*老阳.*动/)).toBeTruthy();
  expect(within(row("二")).getByText(/交.*老阴.*动/)).toBeTruthy();
  expect(screen.getByRole("list", { name: "本卦六爻 天雷无妄" })).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "按录入成卦" }));
  await screen.findByRole("list", { name: "本卦六爻 天雷无妄" });
  expect(screen.getByLabelText("六爻本变卦盘")).toHaveTextContent("初爻、二爻");
  choose("初", 3);
  expect(within(row("初")).getByText(/交.*老阴.*动/)).toBeTruthy();
});

it("更改录入默认爻会重置草稿而不改变当前卦，换盘也不沿用上一盘草稿", async () => {
  const view = render(<LiuYaoNativeBoard chart={chart} />);
  await screen.findByRole("list", { name: "本卦六爻 地天泰" });
  choose("初", 3);
  chooseSelectValue("六爻录入默认爻", "shaoyin");
  for (const name of ["初", "二", "三", "四", "五", "上"]) pressed(name, 2);
  expect(screen.getByRole("list", { name: "本卦六爻 地天泰" })).toBeTruthy();
  choose("初", 0);
  view.rerender(<LiuYaoNativeBoard chart={{ ...chart, id: "synthetic-b" }} />);
  pressed("初", 2);
  expect(screen.getByRole("list", { name: "本卦六爻 地天泰" })).toBeTruthy();
});


it("未成卦的逐掷草稿不会改写当前卦或保存记录", async () => {
  const save = vi.fn();
  const update = vi.fn();
  render(<LiuYaoNativeBoard chart={chart} onWorkspaceChange={update} onSaveParams={save} />);
  await screen.findByRole("list", { name: "本卦六爻 地天泰" });
  choose("初", 3); choose("二", 0); choose("三", 2);
  fireEvent.click(screen.getByRole("button", { name: "按录入成卦" }));
  await screen.findByRole("list", { name: "本卦六爻 天雷无妄" });
  const saved = save.mock.lastCall?.[0];
  update.mockClear();
  choose("初", 0);
  expect(screen.getByRole("list", { name: "本卦六爻 天雷无妄" })).toBeTruthy();
  expect(screen.getByLabelText("六爻本变卦盘")).toHaveTextContent("初爻、二爻");
  expect(update).not.toHaveBeenCalled();
  expect(save.mock.lastCall?.[0]).toEqual(saved);
  fireEvent.click(screen.getByRole("button", { name: "按录入成卦" }));
  await waitFor(() => expect(save.mock.lastCall?.[0].options.coinFaces).not.toBe(saved.options.coinFaces));
});

it("字为阳时初始与重置仍按所选少阳或少阴建立草稿", async () => {
  const alt = { ...chart, params: { ...params, liuyaoSettings: { coinFace: "alt", defaultYaoState: "shaoyang" } } };
  render(<LiuYaoNativeBoard chart={alt} />);
  await screen.findByRole("list", { name: "本卦六爻 地天泰" });
  for (const name of ["初", "二", "三", "四", "五", "上"]) pressed(name, 2);
  expect(within(row("初")).getByText(/少阳/)).toBeTruthy();
  chooseSelectValue("六爻录入默认爻", "shaoyin");
  for (const name of ["初", "二", "三", "四", "五", "上"]) pressed(name, 1);
  expect(within(row("初")).getByText(/少阴/)).toBeTruthy();
});

it("改变字背口径包括恢复默认时不产生任何短暂的不同卦保存", async () => {
  const save = vi.fn();
  const coins = { ...chart, params: { ...params, castMode: "coins", coinFaces: "111,000,110,100,100,100" } };
  render(<LiuYaoNativeBoard chart={coins} onSaveParams={save} />);
  await screen.findByRole("list", { name: "本卦六爻 天雷无妄" });
  save.mockClear();
  chooseSelectValue("六爻字背口径", "alt");
  await waitFor(() => expect(save).toHaveBeenCalled());
  for (const [snapshot] of save.mock.calls) {
    if (!snapshot) continue;
    const frozen = JSON.parse(snapshot.options.liuyaoFrozenCast);
    expect(frozen.lines).toEqual([1, 0, 0, 1, 1, 1]);
    expect(frozen.moving).toEqual([1, 2]);
  }
  expect(screen.getByRole("list", { name: "本卦六爻 天雷无妄" })).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "恢复默认设置" }));
  fireEvent.click(within(screen.getByRole("dialog", { name: "恢复默认断卦设置？" })).getByRole("button", { name: "恢复默认" }));
  expect(screen.getByRole("list", { name: "本卦六爻 天雷无妄" })).toBeTruthy();
});

it("换到相同参数的新盘后不沿用上一盘已成卦的输入", async () => {
  const view = render(<LiuYaoNativeBoard chart={chart} />);
  await screen.findByRole("list", { name: "本卦六爻 地天泰" });
  choose("初", 3); choose("二", 0); choose("三", 2);
  fireEvent.click(screen.getByRole("button", { name: "按录入成卦" }));
  await screen.findByRole("list", { name: "本卦六爻 天雷无妄" });
  view.rerender(<LiuYaoNativeBoard chart={{ ...chart, id: "synthetic-b" }} />);
  await screen.findByRole("list", { name: "本卦六爻 地天泰" });
  expect(screen.getByLabelText("六爻起卦方式")).toHaveAttribute("data-value", "manual");
  for (const name of ["初", "二", "三", "四", "五", "上"]) pressed(name, 1);
});


it("字背切换后保存再打开仍显示对应的掷钱和原卦", async () => {
  const save = vi.fn();
  const coins = { ...chart, params: { ...params, castMode: "coins", coinFaces: "111,000,110,100,100,100" } };
  const view = render(<LiuYaoNativeBoard chart={coins} onSaveParams={save} />);
  await screen.findByRole("list", { name: "本卦六爻 天雷无妄" });
  chooseSelectValue("六爻字背口径", "alt");
  pressed("初", 0); pressed("二", 3); pressed("三", 1);
  const snapshot = save.mock.lastCall?.[0];
  view.unmount();
  render(<LiuYaoNativeBoard chart={{ ...chart, id: "reopened", params: snapshot }} />);
  await screen.findByRole("list", { name: "本卦六爻 天雷无妄" });
  pressed("初", 0); pressed("二", 3); pressed("三", 1);
  fireEvent.click(screen.getByRole("button", { name: "按录入成卦" }));
  expect(screen.getByRole("list", { name: "本卦六爻 天雷无妄" })).toBeTruthy();
});

it("损坏的铜钱和未知起卦设置不会被猜作有效盘", () => {
  expect(computeLiuyaoCase({ ...params, castMode: "coins", coinFaces: "111x,000,110,100,100,100" }).ok).toBe(false);
  expect(castByCoins([[1, 1, 1], [false, false, false], [false, false, false], [false, false, false], [false, false, false], [false, false, false]] as any).ok).toBe(false);
  expect(readLiuyaoCaseSettings({ coinFace: "future" }).status).toBe("invalid");
  expect(readLiuyaoCaseSettings({ defaultYaoState: "future" }).status).toBe("invalid");
});


it("工作台回传更新时保留未成卦的草稿，并用新口径保存已成之卦", async () => {
  const save = vi.fn();
  function EchoBoard() {
    const [currentParams, setCurrentParams] = React.useState({ ...params, castMode: "coins", coinFaces: "111,000,110,100,100,100" });
    return <LiuYaoNativeBoard chart={{ ...chart, params: currentParams }} onWorkspaceChange={setCurrentParams} onSaveParams={save} />;
  }
  render(<EchoBoard />);
  await screen.findByRole("list", { name: "本卦六爻 天雷无妄" });
  choose("初", 2);
  chooseSelectValue("六爻字背口径", "alt");
  pressed("初", 1);
  expect(within(row("初")).getByText(/少阴/)).toBeTruthy();
  expect(screen.getByRole("list", { name: "本卦六爻 天雷无妄" })).toBeTruthy();
  expect(save.mock.lastCall?.[0].options.coinFaces.split(",")[0]).toBe("000");
  fireEvent.click(screen.getByRole("button", { name: "按录入成卦" }));
  await waitFor(() => expect(save.mock.lastCall?.[0].options.coinFaces.split(",")[0]).toBe("100"));
});

it("六组布尔铜钱可打开，缺项或未知字背口径会拒绝", async () => {
  const coinFaces = [[true, true, true], [false, false, false], [true, true, false], [true, false, false], [true, false, false], [true, false, false]];
  const view = render(<LiuYaoNativeBoard chart={{ ...chart, params: { ...params, castMode: "coins", coinFaces } }} />);
  await screen.findByRole("list", { name: "本卦六爻 天雷无妄" });
  pressed("初", 3); pressed("二", 0); pressed("三", 2);
  view.unmount();
  const sparse = Array.from({ length: 6 }, () => [false, false, false]);
  delete sparse[0][0];
  expect(castByCoins(sparse).ok).toBe(false);
  expect(computeLiuyaoCase({ ...params, castMode: "coins", coinFaces, coinFace: "future" as any }).ok).toBe(false);
  expect(computeLiuyaoCase({ ...params, castMode: "coins", coinFaces, coinFace: "" as any }).ok).toBe(false);
});


it("两种口径的全部六爻背面数组合都按参考规则计算", () => {
  const values = [0, 1, 0, 1];
  for (let combination = 0; combination < 4096; combination++) {
    const counts = Array.from({ length: 6 }, (_, i) => (combination >> (2 * i)) & 3);
    const faces = counts.map(count => Array.from({ length: 3 }, (_, i) => i < count));
    for (const convention of ["standard", "alt"] as const) {
      const normalized = counts.map(count => convention === "alt" ? 3 - count : count);
      const actual = castByCoins(faces, convention);
      expect(actual.ok).toBe(true);
      expect(actual.lines).toEqual(normalized.map(count => values[count]));
      expect(actual.moving).toEqual(normalized.flatMap((count, i) => count === 0 || count === 3 ? [i + 1] : []));
    }
  }
});


it("字背切换逐枚镜像且切回时保留原铜钱顺序", async () => {
  const save = vi.fn();
  const coins = { ...chart, params: { ...params, castMode: "coins", coinFaces: "101,000,110,001,100,100" } };
  render(<LiuYaoNativeBoard chart={coins} onSaveParams={save} />);
  await screen.findByLabelText("六爻铜钱背面");
  chooseSelectValue("六爻字背口径", "alt");
  expect(screen.getByLabelText("六爻铜钱背面")).toHaveValue("010,111,001,110,011,011");
  chooseSelectValue("六爻字背口径", "standard");
  expect(screen.getByLabelText("六爻铜钱背面")).toHaveValue("101,000,110,001,100,100");
  expect(save.mock.lastCall?.[0].options.coinFaces).toBe("101,000,110,001,100,100");
});


it("旧冻结卦象与铜钱记录不一致时以已成卦为准更新口径", async () => {
  const save = vi.fn();
  const coins = { ...chart, params: { ...params, castMode: "coins", coinFaces: "111,000,110,100,100,100" } };
  const first = render(<LiuYaoNativeBoard chart={coins} onSaveParams={save} />);
  await screen.findByRole("list", { name: "本卦六爻 天雷无妄" });
  const snapshot = save.mock.lastCall?.[0];
  first.unmount();
  const frozen = JSON.parse(snapshot.options.liuyaoFrozenCast);
  frozen.lines = [1, 1, 1, 1, 1, 1]; frozen.moving = [];
  snapshot.options.liuyaoFrozenCast = JSON.stringify(frozen);
  const second = render(<LiuYaoNativeBoard chart={{ ...chart, id: "old-frozen", params: snapshot }} onSaveParams={save} />);
  await screen.findByRole("list", { name: "本卦六爻 乾为天" });
  chooseSelectValue("六爻字背口径", "alt");
  expect(screen.getByRole("list", { name: "本卦六爻 乾为天" })).toBeTruthy();
  const updated = save.mock.lastCall?.[0];
  expect(castByCoins(parseCoinFaces(updated.options.coinFaces)!, "alt").lines).toEqual(frozen.lines);
  second.unmount();
  render(<LiuYaoNativeBoard chart={{ ...chart, id: "old-frozen-reopened", params: updated }} />);
  await screen.findByRole("list", { name: "本卦六爻 乾为天" });
});
