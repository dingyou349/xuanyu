import { chooseSelectElementValue } from "./helpers/select";
import React from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { writeStudioPinnedSidebar, writeStudioViewMode } from "../src/hooks/useStudioPreferences";
import { stubLiuyaoDesktop } from "./helpers/liuyaoDesktop";
beforeEach(() => { stubLiuyaoDesktop(); });
afterEach(() => { vi.unstubAllGlobals(); });
beforeEach(() => { writeStudioViewMode("liuyao", "pro"); writeStudioPinnedSidebar("liuyao", true); });
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { LiuYaoNativeBoard } from "../src/renderers/liuyao/LiuYaoNativeBoard";
import { applyPreset } from "../src/platform/liuyao/liuyaoSchools.js";
import { readLiuyaoCaseSettings } from "../src/platform/liuyao/caseSettings";
import { __resetTechniqueSnapshots, resolveTechniqueSnapshot } from "../src/ai/techniqueSnapshots";

const key = "horosa.liuyao.settings.v1";
const base = { date:"2026-11-06", time:"22:59:00", zone:"+08:00", latitude:39.9, longitude:116.4, gender:"male", timeAlg:1 };
const envelope = (settings: unknown) => JSON.stringify({ version:1, settings });
const chart = (id: string, settings?: string) => ({ id, kind:"guazhan", name:id, params:{...base, options:{
  castMode:"number", numberValue:"123456", ...(settings === undefined ? {} : {liuyaoSettings:settings}),
}}});
const school = () => screen.getByLabelText("六爻流派预设");
const ask = () => screen.getByLabelText("六爻占测事项");
const moving = () => resolveTechniqueSnapshot("sixyao")?.content.match(/^动爻：([^；]+)/m)?.[1];

beforeEach(() => { localStorage.clear(); writeStudioViewMode("liuyao", "pro"); writeStudioPinnedSidebar("liuyao", true); __resetTechniqueSnapshots(); });
afterEach(() => { __resetTechniqueSnapshots(); vi.restoreAllMocks(); });

it("恢复事盘设置不覆盖本机默认，用户只把亲手修改的项叠加到本机设置", async () => {
  const global = {...applyPreset("mangpai", null), askType:"self"};
  localStorage.setItem(key, JSON.stringify(global));
  const saved = {...applyPreset("yiyin", null), askType:"career"};
  const update = vi.fn();
  render(<LiuYaoNativeBoard chart={chart("事盘", envelope(saved))} onWorkspaceChange={update} />);
  expect(school()).toHaveAttribute("data-value", "yiyin");
  expect(ask()).toHaveAttribute("data-value", "career");
  expect(JSON.parse(localStorage.getItem(key)!)).toEqual(global);
  expect(update).not.toHaveBeenCalled();
  chooseSelectElementValue(ask(), "illness");
  expect(ask()).toHaveAttribute("data-value", "illness");
  const memory = JSON.parse(localStorage.getItem(key)!);
  expect(memory).toMatchObject({school:"mangpai", askType:"illness", shensha:global.shensha});
  const persisted = JSON.parse(update.mock.calls.at(-1)![0].options.liuyaoSettings);
  expect(persisted).toMatchObject({version:1, settings:{school:"yiyin", askType:"illness"}});
  fireEvent.click(screen.getByLabelText("六爻启用神煞"));
  expect(JSON.parse(localStorage.getItem(key)!).shensha).toEqual(global.shensha);
});

it("切换事盘及无设置的新盘时立即显示各自设置，不把上一盘写进默认", () => {
  const global = applyPreset("mangpai", null);
  localStorage.setItem(key, JSON.stringify(global));
  const { rerender } = render(<LiuYaoNativeBoard chart={chart("甲", envelope(applyPreset("yiyin", null)))} />);
  expect(school()).toHaveAttribute("data-value", "yiyin");
  rerender(<LiuYaoNativeBoard chart={chart("乙", envelope(applyPreset("zengshan", null)))} />);
  expect(school()).toHaveAttribute("data-value", "zengshan");
  rerender(<LiuYaoNativeBoard chart={chart("新盘")} />);
  expect(school()).toHaveAttribute("data-value", "mangpai");
  expect(JSON.parse(localStorage.getItem(key)!)).toEqual(global);
});

it("损坏的事盘设置不产生当前快照、不被时地修改覆盖；用户重新选择后可恢复", async () => {
  const update = vi.fn(), onSaveParams = vi.fn();
  render(<LiuYaoNativeBoard chart={chart("坏盘", "{损坏")} onWorkspaceChange={update} onSaveParams={onSaveParams} />);
  expect(screen.getAllByText(/事盘设置无效/).length).toBeGreaterThan(0);
  await waitFor(() => expect(resolveTechniqueSnapshot("sixyao")).toBeNull());
  expect(onSaveParams.mock.calls.at(-1)?.[0]).toBeNull();
  fireEvent.click(screen.getByRole("button", {name:"六爻时间向后"}));
  expect(update.mock.calls.at(-1)?.[0].options.liuyaoSettings).toBe("{损坏");
  chooseSelectElementValue(school(), "mangpai");
  expect(JSON.parse(update.mock.calls.at(-1)?.[0].options.liuyaoSettings)).toMatchObject({version:1, settings:{school:"mangpai"}});
  await waitFor(() => expect(resolveTechniqueSnapshot("sixyao")).not.toBeNull());
});

it("未编辑直接保存也包含当前设置与已成卦；更换默认后重开仍还原", async () => {
  const chosen = {...applyPreset("yiyin", null), askType:"illness", yearBoundary:"lunar"};
  localStorage.setItem(key, JSON.stringify(chosen));
  const onSaveParams = vi.fn();
  const first = render(<LiuYaoNativeBoard chart={chart("当前盘")} onSaveParams={onSaveParams} />);
  await waitFor(() => expect(onSaveParams.mock.calls.at(-1)?.[0]).toBeTruthy());
  const oldMoving = moving();
  const params = onSaveParams.mock.calls.at(-1)![0];
  expect(JSON.parse(params.options.liuyaoSettings)).toMatchObject({version:1, settings:{school:"yiyin", askType:"illness", yearBoundary:"lunar"}});
  expect(JSON.parse(params.options.liuyaoFrozenCast)).toMatchObject({version:1, moving:[Number(oldMoving)]});
  first.unmount();
  localStorage.setItem(key, JSON.stringify(applyPreset("mangpai", null)));
  render(<LiuYaoNativeBoard chart={{...chart("重开"), params}} />);
  expect(school()).toHaveAttribute("data-value", "yiyin");
  expect(ask()).toHaveAttribute("data-value", "illness");
  await waitFor(() => expect(moving()).toBe(oldMoving));
  expect(JSON.parse(localStorage.getItem(key)!).school).toBe("mangpai");
});

it("支持旧的部分设置对象，拒绝未来版本和损坏的嵌套结构", () => {
  expect(readLiuyaoCaseSettings({school:"bushi", sixGods:false})).toMatchObject({status:"valid", settings:{school:"bushi", sixGods:false, yearBoundary:"lichun"}});
  for (const raw of [
    envelope({school:"toString"}),
    JSON.stringify({version:2, settings:{school:"default"}}),
    envelope({shensha:{on:true, set:{not:"an array"}}}),
    envelope({yearBoundary:"unsupported"}),
  ]) expect(readLiuyaoCaseSettings(raw)).toEqual({status:"invalid", raw});
});
