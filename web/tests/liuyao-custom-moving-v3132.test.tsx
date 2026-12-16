import React from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { writeStudioPinnedSidebar, writeStudioViewMode } from "../src/hooks/useStudioPreferences";
import { stubLiuyaoDesktop } from "./helpers/liuyaoDesktop";
beforeEach(() => { stubLiuyaoDesktop(); });
afterEach(() => { vi.unstubAllGlobals(); });
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { castByCustom, castByNumber, castLiuyao } from "../src/platform/liuyao/adapter";
import { buildSavedLiuyaoContext } from "../src/ai/savedLiuyaoContext";
import { LiuYaoNativeBoard } from "../src/renderers/liuyao/LiuYaoNativeBoard";
import { chooseSelectOption } from "./helpers/select";

beforeEach(() => { localStorage.clear(); writeStudioViewMode("liuyao", "pro"); writeStudioPinnedSidebar("liuyao", true); });
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

it("自定义动爻按卦数、时辰、随机数或指定爻分别计算，缺失随机数不伪造结果", () => {
  expect(castByCustom(7, 0, -3, "午").moving).toEqual([3]);
  expect(castByCustom(7, 0, 0, "午").moving).toEqual([4]);
  expect(castByCustom(7, 0, -2, "午", 123).moving).toEqual([6]);
  expect(castByCustom(7, 0, 2, "午").moving).toEqual([2]);
  expect(castByCustom(7, 0, -2, "午").ok).toBe(false);
});

it("数字卦独立选择动爻，随机取数存档后可回放给 AI", async () => {
  expect(castByNumber("123456", "午", -3).moving).toEqual([3]);
  expect(castByNumber("123456", "午", -2, 2).moving).toEqual([5]);
  expect(castByNumber("123456", "午", -2).ok).toBe(false);
  for (const movingLine of [-2, -3]) {
    expect(castLiuyao({ mode: "number", numberValue: "123456", hourZhi: "午", movingLine }).moving).toEqual([4]);
  }
  vi.spyOn(globalThis.crypto, "getRandomValues").mockImplementation((target: any) => target.fill(2));
  const onSaveParams = vi.fn();
  const params = { date: "1990-01-01", time: "12:00:00", zone: "+08:00", lon: 119.32,
    options: { castMode: "number", numberValue: "123456", movingLine: 2 } };
  render(<LiuYaoNativeBoard chart={{ params }} onSaveParams={onSaveParams} />);
  chooseSelectOption("六爻数字卦动爻", "附加一个随机数决定动爻");
  await waitFor(() => expect(onSaveParams.mock.lastCall?.[0]?.options.numberRandomSeed).toBe(2));
  const saved = onSaveParams.mock.lastCall![0];
  expect(saved.options.movingLine).toBe(2);
  expect(JSON.parse(saved.options.liuyaoFrozenCast).moving).toEqual([5]);
  const restored = buildSavedLiuyaoContext({ params: saved });
  expect(restored.status).toBe("ready");
  expect(restored.content).toMatch(/^第5爻：(?:阴|阳)爻（动）/m);
  const legacyGender = { ...saved, gender: "male", options: { ...saved.options, gender: 0 } };
  expect(buildSavedLiuyaoContext({ params: legacyGender })).toMatchObject({ status: "ready", content: expect.stringContaining("求测人性别：女") });
});

it("随机数只在用户选择或重取时产生，保存重开后保留同一卦", async () => {
  const random = vi.spyOn(globalThis.crypto, "getRandomValues").mockImplementation((target: any) => target.fill(3));
  const save = vi.fn();
  const params = { date: "1990-01-01", time: "12:00:00", zone: "+08:00", lon: 119.32,
    options: { castMode: "custom", upTrigram: 7, downTrigram: 0, movingLine: 0 } };
  const view = render(<LiuYaoNativeBoard chart={{ params }} onSaveParams={save} />);
  expect(screen.getByRole("combobox", { name: "六爻自定义动爻" })).toHaveTextContent("附加时辰决定动爻");
  chooseSelectOption("六爻自定义动爻", "附加一个随机数决定动爻");
  await waitFor(() => expect(save.mock.lastCall?.[0]?.options.customRandomSeed).toBe(3));
  const saved = save.mock.lastCall![0];
  const frozen = JSON.parse(saved.options.liuyaoFrozenCast);
  expect(frozen.moving).toEqual([6]);
  expect(random).toHaveBeenCalledTimes(1);
  view.unmount();
  render(<LiuYaoNativeBoard chart={{ params: saved }} onSaveParams={save} />);
  await waitFor(() => expect(JSON.parse(save.mock.lastCall![0].options.liuyaoFrozenCast).moving).toEqual([6]));
  expect(random).toHaveBeenCalledTimes(1);
  random.mockImplementation((target: any) => target.fill(1));
  fireEvent.click(screen.getByRole("button", { name: "重新取随机数" }));
  await waitFor(() => expect(save.mock.lastCall![0].options.customRandomSeed).toBe(1));
  expect(JSON.parse(save.mock.lastCall![0].options.liuyaoFrozenCast).moving).toEqual([4]);
});

it("直接输入在自定义卦和数字卦间切换时使用各自的动爻取法", () => {
  const onSaveParams = vi.fn();
  const params = { date: "1990-01-01", time: "12:00:00", zone: "+08:00",
    options: { castMode: "number", numberValue: "123456" } };
  render(<LiuYaoNativeBoard chart={{ params }} onSaveParams={onSaveParams} />);
  chooseSelectOption("六爻上卦", "乾金");
  chooseSelectOption("六爻下卦", "坤土");
  chooseSelectOption("六爻自定义动爻", "先天卦数直接决定动爻");
  chooseSelectOption("六爻起卦方式", "数字卦");
  const saved = onSaveParams.mock.lastCall![0];
  expect(saved.options).toMatchObject({ castMode: "number", movingLine: -3, numberMovingLine: -1 });
  expect(JSON.parse(saved.options.liuyaoFrozenCast).moving).toEqual([4]);
});
