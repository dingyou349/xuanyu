import { chooseSelectElementValue } from "./helpers/select";
import React from "react";
import { beforeEach, afterEach, expect, it, vi } from "vitest";
import { writeStudioPinnedSidebar, writeStudioViewMode } from "../src/hooks/useStudioPreferences";
import { stubLiuyaoDesktop } from "./helpers/liuyaoDesktop";
beforeEach(() => { stubLiuyaoDesktop(); });
afterEach(() => { vi.unstubAllGlobals(); });
beforeEach(() => { writeStudioViewMode("liuyao", "pro"); writeStudioPinnedSidebar("liuyao", true); });
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { LiuYaoNativeBoard } from "../src/renderers/liuyao/LiuYaoNativeBoard";
import { LiuYaoMoreCastPad } from "../src/renderers/liuyao/LiuYaoMoreCastPad";
import { numsToGua, directionToGua, fourStatesToGua } from "../src/platform/liuyao/moreCast";
import { __resetTechniqueSnapshots, resolveTechniqueSnapshot } from "../src/ai/techniqueSnapshots";
import { readGuazhanGtSnapshot } from "../src/ai/original/mantic/guazhanGtSnapshot";

const params = {
  date: "2026-11-06", time: "19:13:22", zone: "+08:00", castMode: "manual",
  lines: "1,1,1,0,0,0", moving: "2",
  nongli: { year: "丙午", monthGanZi: "戊戌", dayGanZi: "甲申", timeGanZi: "甲戌", monthInt: 9, dayInt: 28, time: "甲戌" },
};
const chart = { id: "more-cast-a", kind: "guazhan", params };
const set = (label: string, value: string) => {
  const control = screen.getByLabelText(label);
  if (control.getAttribute("role") === "combobox") chooseSelectElementValue(control, value);
  else fireEvent.change(control, { target: { value } });
};
const cast = (method: string) => fireEvent.click(screen.getByRole("button", { name: `${method}成卦` }));

beforeEach(() => { localStorage.clear(); writeStudioViewMode("liuyao", "pro"); writeStudioPinnedSidebar("liuyao", true); __resetTechniqueSnapshots(); });
afterEach(() => { vi.restoreAllMocks(); __resetTechniqueSnapshots(); });

it("米卦草稿只有成卦后生效，保存再打开保留本卦与动爻", async () => {
  const save = vi.fn();
  const update = vi.fn();
  const view = render(<LiuYaoNativeBoard chart={chart} onWorkspaceChange={update} onSaveParams={save} />);
  await screen.findByRole("list", { name: "本卦六爻 地天泰" });
  const savedBeforeDraft = save.mock.lastCall?.[0];
  save.mockClear(); update.mockClear();
  set("米卦上卦粒数", "1"); set("米卦下卦粒数", "4"); set("米卦动爻粒数", "6");
  expect(screen.getByRole("list", { name: "本卦六爻 地天泰" })).toBeTruthy();
  expect(save).not.toHaveBeenCalled(); expect(update).not.toHaveBeenCalled();
  expect(savedBeforeDraft.options.castMode).toBe("manual");
  cast("米卦");
  await screen.findByRole("list", { name: "本卦六爻 天雷无妄" });
  expect(screen.getByLabelText("六爻本变卦盘")).toHaveTextContent("上爻");
  await waitFor(() => {
    expect(resolveTechniqueSnapshot("sixyao")?.content).toContain("本卦：天雷无妄");
    expect(resolveTechniqueSnapshot("sixyao")?.content).toMatch(/^动爻：6/m);
    const gt = readGuazhanGtSnapshot();
    expect(gt.status).toBe("ready");
    if (gt.status === "ready") expect(gt.structuredGT.elements?.cast).toMatchObject({
      mode: "manual", lines: [1,0,0,1,1,1], moving: [6], guaName: "天雷无妄",
    });
  });
  let saved: any;
  await waitFor(() => {
    saved = save.mock.lastCall?.[0];
    expect(saved?.options?.lines).toBe("1,0,0,1,1,1");
    expect(saved?.options?.moving).toBe("6");
  });
  view.unmount();
  render(<LiuYaoNativeBoard chart={{ ...chart, id: "more-cast-reopened", params: saved }} />);
  await screen.findByRole("list", { name: "本卦六爻 天雷无妄" });
  expect(screen.getByLabelText("六爻本变卦盘")).toHaveTextContent("上爻");
});

it("六种入口按参考端的上下卦、动爻与四态规则输出", () => {
  const output = vi.fn();
  render(<LiuYaoMoreCastPad defaultYaoState="shaoyang" onCast={output} />);
  for (const input of screen.getAllByRole("textbox")) {
    expect(input).toHaveAttribute("data-solid-glass", "field");
  }
  for (const button of screen.getAllByRole("button", { name: /成卦$/ })) {
    expect(button).toHaveAttribute("data-solid-glass", "button");
  }
  for (const select of screen.getAllByRole("combobox")) {
    expect(select).toHaveAttribute("data-slot", "select-trigger");
    expect(select).not.toHaveClass("pd-select");
  }
  set("米卦上卦粒数", "1"); set("米卦下卦粒数", "4"); set("米卦动爻粒数", "6"); cast("米卦");
  expect(output.mock.lastCall?.[0]).toEqual({ lines: [1, 0, 0, 1, 1, 1], moving: [6] });
  set("掷骰上卦数", "1"); set("掷骰下卦数", "4"); set("掷骰第三骰", "1"); cast("掷骰");
  expect(output.mock.lastCall?.[0]).toEqual({ lines: [1, 0, 0, 1, 1, 1], moving: [6] });
  set("初爻四态", "9"); set("二爻四态", "6"); set("三爻四态", "8"); cast("逐爻四态");
  expect(output.mock.lastCall?.[0]).toEqual({ lines: [1, 0, 0, 1, 1, 1], moving: [1, 2] });
  set("前字笔画", "3"); set("后字笔画", "4"); cast("测字");
  expect(output.mock.lastCall?.[0]).toEqual({ lines: [1, 0, 0, 1, 0, 1], moving: [1] });
  set("上卦声数", "8"); set("下卦声数", "2"); cast("声音外应");
  expect(output.mock.lastCall?.[0]).toEqual({ lines: [1, 1, 0, 0, 0, 0], moving: [4] });
  set("方位", "北"); set("方位时辰数", "1"); cast("方位外应");
  expect(output.mock.lastCall?.[0]).toEqual({ lines: [0, 0, 1, 0, 1, 0], moving: [1] });
});

it("参考公式覆盖 8×8 经卦、余数与 8 方 12 时辰", () => {
  const trigrams = [[1,1,1], [1,1,0], [1,0,1], [1,0,0], [0,1,1], [0,1,0], [0,0,1], [0,0,0]];
  for (let up = 1; up <= 16; up++) for (let down = 1; down <= 16; down++) for (let move = 1; move <= 12; move++) {
    expect(numsToGua(up, down, move)).toEqual({
      lines: [...trigrams[(down - 1) % 8], ...trigrams[(up - 1) % 8]],
      moving: [move % 6 || 6],
    });
  }
  const directions = [["北",5], ["东北",6], ["东",3], ["东南",4], ["南",2], ["西南",7], ["西",1], ["西北",0]] as const;
  for (const [direction, index] of directions) for (let hour = 1; hour <= 12; hour++) {
    expect(directionToGua(direction, hour)).toEqual({
      lines: [...trigrams[(index + hour) % 8], ...trigrams[index]], moving: [(index + hour) % 6 + 1],
    });
  }
  expect(fourStatesToGua([6,7,8,9,6,9])).toEqual({ lines: [0,1,0,1,0,1], moving: [1,4,5,6] });
  expect(numsToGua(0, 1, 1)).toBeNull();
  expect(numsToGua(1.5, 1, 1)).toBeNull();
  expect(numsToGua(Number.MAX_SAFE_INTEGER + 1, 1, 1)).toBeNull();
  expect(directionToGua("未知" as any, 1)).toBeNull();
  expect(directionToGua("北", 13)).toBeNull();
  expect(fourStatesToGua([7,7,7,7,7,10])).toBeNull();
});

it("无效或过大输入禁止成卦；测字空值按参考端作一画", () => {
  const output = vi.fn();
  render(<LiuYaoMoreCastPad onCast={output} />);
  for (const invalid of ["", "0", "-1", "1.5", "1e3", "9007199254740992"]) {
    set("米卦上卦粒数", invalid);
    expect(screen.getByRole("button", { name: "米卦成卦" })).toBeDisabled();
    expect(screen.getByLabelText("米卦上卦粒数")).toHaveAccessibleDescription("请填写有效的正整数，数字不能过大。");
    cast("米卦");
  }
  expect(output).not.toHaveBeenCalled();
  set("米卦上卦粒数", "8");
  expect(screen.getByRole("button", { name: "米卦成卦" })).toBeEnabled();
  set("掷骰第三骰", "7"); expect(screen.getByRole("button", { name: "掷骰成卦" })).toBeDisabled();
  expect(screen.getByLabelText("掷骰第三骰")).toHaveAccessibleDescription("请按上述范围填写整数。");
  set("方位时辰数", "13"); expect(screen.getByRole("button", { name: "方位外应成卦" })).toBeDisabled();
  expect(screen.getByLabelText("方位时辰数")).toHaveAccessibleDescription("时辰数须为 1–12 的整数。");
  cast("测字");
  expect(output.mock.lastCall?.[0]).toEqual({ lines: [1,1,1,1,1,1], moving: [2] });
});

it("默认爻变化重置四态草稿，工作台回传保留其他草稿，新盘重置", async () => {
  const save = vi.fn();
  function Echo() {
    const [currentParams, setCurrentParams] = React.useState(params);
    const [id, setId] = React.useState("a");
    return <><button onClick={() => { setId("b"); setCurrentParams(params); }}>新盘</button>
      <LiuYaoNativeBoard chart={{ ...chart, id, params: currentParams }} onWorkspaceChange={setCurrentParams} onSaveParams={save} /></>;
  }
  render(<Echo />);
  await screen.findByRole("list", { name: "本卦六爻 地天泰" });
  set("米卦上卦粒数", "5"); set("初爻四态", "9");
  set("六爻录入默认爻", "shaoyin");
  for (const name of ["初", "二", "三", "四", "五", "上"]) expect(screen.getByLabelText(`${name}爻四态`)).toHaveAttribute("data-value", "8");
  expect(screen.getByLabelText("米卦上卦粒数")).toHaveValue("5");
  cast("米卦");
  expect(screen.getByLabelText("米卦上卦粒数")).toHaveValue("5");
  set("米卦上卦粒数", "6");
  fireEvent.click(screen.getByRole("button", { name: "新盘" }));
  expect(screen.getByLabelText("米卦上卦粒数")).toHaveValue("8");
  expect(screen.getByRole("list", { name: "本卦六爻 地天泰" })).toBeTruthy();
});
