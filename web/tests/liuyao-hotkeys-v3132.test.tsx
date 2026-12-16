import React from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { writeStudioPinnedSidebar, writeStudioViewMode } from "../src/hooks/useStudioPreferences";
import { stubLiuyaoDesktop } from "./helpers/liuyaoDesktop";
beforeEach(() => { stubLiuyaoDesktop(); });
afterEach(() => { vi.unstubAllGlobals(); });
beforeEach(() => { writeStudioViewMode("liuyao", "pro"); writeStudioPinnedSidebar("liuyao", true); });
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { LiuYaoNativeBoard } from "../src/renderers/liuyao/LiuYaoNativeBoard";
import { __resetTechniqueSnapshots, resolveTechniqueSnapshot } from "../src/ai/techniqueSnapshots";
import { readGuazhanGtSnapshot } from "../src/ai/original/mantic/guazhanGtSnapshot";
import { readLiuyaoCaseSettings } from "../src/platform/liuyao/caseSettings";

const params = {
  date: "2026-11-06", time: "19:13:22", zone: "+08:00", castMode: "manual",
  lines: "1,0,0,1,1,1", moving: "1,2",
  nongli: { year: "丙午", monthGanZi: "戊戌", dayGanZi: "甲申", timeGanZi: "甲戌", monthInt: 9, dayInt: 28, time: "甲戌" },
};
const chart = { id: "hotkeys-a", kind: "guazhan", params };

beforeEach(() => { localStorage.clear(); writeStudioViewMode("liuyao", "pro"); writeStudioPinnedSidebar("liuyao", true); __resetTechniqueSnapshots(); });
afterEach(() => { vi.restoreAllMocks(); __resetTechniqueSnapshots(); });

it("快捷键默认关闭；开启后只改变相应动爻，并随事盘和快照重开", async () => {
  const save = vi.fn();
  function Echo() {
    const [current, setCurrent] = React.useState(params);
    return <LiuYaoNativeBoard chart={{ ...chart, params: current }} onWorkspaceChange={setCurrent} onSaveParams={save} />;
  }
  const view = render(<Echo />);
  await screen.findByRole("list", { name: "本卦六爻 天雷无妄" });
  fireEvent.keyDown(window, { key: "3" });
  expect(screen.getByLabelText("六爻动爻列表")).toHaveValue("1,2");
  fireEvent.click(screen.getByLabelText("六爻改爻快捷键"));
  fireEvent.keyDown(window, { key: "3" });
  expect(screen.getByLabelText("六爻线值")).toHaveValue("1,0,0,1,1,1");
  expect(screen.getByLabelText("六爻动爻列表")).toHaveValue("1,2,3");
  await waitFor(() => {
    expect(resolveTechniqueSnapshot("sixyao")?.content).toMatch(/^动爻：1、2、3/m);
    const gt = readGuazhanGtSnapshot();
    expect(gt.status).toBe("ready");
    if (gt.status === "ready") expect(gt.structuredGT.elements?.cast).toMatchObject({ lines: [1,0,0,1,1,1], moving: [1,2,3] });
  });
  const saved = save.mock.lastCall?.[0];
  expect(saved.options.lines).toBe("1,0,0,1,1,1");
  expect(saved.options.moving).toBe("1,2,3");
  const read = readLiuyaoCaseSettings(saved.options.liuyaoSettings);
  expect(read.status === "valid" && read.settings.yaoHotkeys).toBe(true);
  view.unmount();
  render(<LiuYaoNativeBoard chart={{ ...chart, id: "hotkeys-b", params: saved }} onSaveParams={save} />);
  await screen.findByRole("list", { name: "本卦六爻 天雷无妄" });
  expect(screen.getByLabelText("六爻改爻快捷键")).toBeChecked();
  expect(screen.getByLabelText("六爻动爻列表")).toHaveValue("1,2,3");
  fireEvent.keyDown(window, { key: "3" });
  expect(screen.getByLabelText("六爻动爻列表")).toHaveValue("1,2");
});

it("编辑控件、富文本、组合键及无效盘不会响应快捷键", async () => {
  const update = vi.fn();
  const view = render(<LiuYaoNativeBoard chart={chart} onWorkspaceChange={update} />);
  await screen.findByRole("list", { name: "本卦六爻 天雷无妄" });
  fireEvent.click(screen.getByLabelText("六爻改爻快捷键"));
  update.mockClear();
  const input = screen.getByLabelText("六爻线值");
  const select = screen.getByLabelText("六爻字背口径");
  fireEvent.keyDown(input, { key: "3" });
  fireEvent.keyDown(select, { key: "3" });
  const editable = document.createElement("div");
  editable.contentEditable = "true";
  editable.setAttribute("contenteditable", "true");
  const inner = document.createElement("span"); editable.appendChild(inner); document.body.appendChild(editable);
  fireEvent.keyDown(inner, { key: "3" });
  editable.remove();
  const dialog = document.createElement("div"); dialog.setAttribute("role", "dialog");
  const dialogButton = document.createElement("button"); dialog.appendChild(dialogButton); document.body.appendChild(dialog);
  fireEvent.keyDown(dialogButton, { key: "3" });
  dialog.remove();
  for (const event of [{ key: "3", ctrlKey: true }, { key: "3", metaKey: true }, { key: "3", altKey: true }, { key: "7" }, { key: "31" }]) fireEvent.keyDown(window, event);
  expect(update).not.toHaveBeenCalled();
  expect(screen.getByLabelText("六爻动爻列表")).toHaveValue("1,2");
  fireEvent.change(input, { target: { value: "bad" } });
  update.mockClear();
  fireEvent.keyDown(window, { key: "3" });
  expect(update).not.toHaveBeenCalled();
  view.unmount();
  fireEvent.keyDown(window, { key: "3" });
  expect(update).not.toHaveBeenCalled();
});

it("从铜钱卦快捷改爻保留本卦，关闭开关后不再修改", async () => {
  const save = vi.fn();
  const coinParams = { ...params, castMode: "coins", coinFaces: "111,000,110,100,100,100" };
  render(<LiuYaoNativeBoard chart={{ ...chart, params: coinParams }} onSaveParams={save} />);
  await screen.findByRole("list", { name: "本卦六爻 天雷无妄" });
  fireEvent.click(screen.getByLabelText("六爻改爻快捷键"));
  fireEvent.keyDown(window, { key: "6" });
  expect(screen.getByLabelText("六爻线值")).toHaveValue("1,0,0,1,1,1");
  expect(screen.getByLabelText("六爻动爻列表")).toHaveValue("1,2,6");
  await waitFor(() => expect(save.mock.lastCall?.[0]?.options.moving).toBe("1,2,6"));
  expect(save.mock.lastCall?.[0]?.options.coinFaces).toBe("111,000,110,100,100,100");
  fireEvent.click(screen.getByLabelText("六爻改爻快捷键"));
  fireEvent.keyDown(window, { key: "6" });
  expect(screen.getByLabelText("六爻动爻列表")).toHaveValue("1,2,6");
});
