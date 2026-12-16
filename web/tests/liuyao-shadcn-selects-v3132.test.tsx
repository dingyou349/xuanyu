import React from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { writeStudioPinnedSidebar, writeStudioViewMode } from "../src/hooks/useStudioPreferences";
import { stubLiuyaoDesktop } from "./helpers/liuyaoDesktop";
beforeEach(() => { stubLiuyaoDesktop(); });
afterEach(() => { vi.unstubAllGlobals(); });
import { cleanup, render, screen } from "@testing-library/react";
import { LiuYaoNativeBoard } from "../src/renderers/liuyao/LiuYaoNativeBoard";
import { chooseSelectOption } from "./helpers/select";

const chart = { kind: "guazhan", params: { date: "1990-01-01", time: "12:00:00", zone: "+08:00", longitude: 119.32, latitude: 26.07 } };

beforeEach(() => { localStorage.clear(); writeStudioViewMode("liuyao", "pro"); writeStudioPinnedSidebar("liuyao", true); });
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

it("以共享选择控件切换起卦、流派和联动项，并保存当前设置", () => {
  const onSaveParams = vi.fn();
  render(<LiuYaoNativeBoard chart={chart} onSaveParams={onSaveParams} />);
  const mode = screen.getByRole("combobox", { name: "六爻起卦方式" });
  expect(mode).toHaveAttribute("data-slot", "select-trigger");
  chooseSelectOption("六爻起卦方式", "自定义经卦");
  expect(screen.getByRole("combobox", { name: "六爻上卦" })).toBeInTheDocument();
  expect(onSaveParams.mock.lastCall?.[0]).toBeNull();
  chooseSelectOption("六爻上卦", "乾金");
  chooseSelectOption("六爻下卦", "坤土");
  chooseSelectOption("六爻流派预设", "增删卜易(野鹤)");
  expect(screen.getByRole("combobox", { name: "六爻长生用法" })).toHaveTextContent("只取生旺墓绝");
  expect(JSON.parse(onSaveParams.mock.lastCall?.[0].options.liuyaoSettings).settings.school).toBe("zengshan");
  chooseSelectOption("六爻土长生口径", "不标");
  expect(screen.getByRole("combobox", { name: "六爻长生用法" })).toBeDisabled();
  expect(screen.getByRole("combobox", { name: "六爻生旺墓阴阳" })).toBeDisabled();
  const saved = onSaveParams.mock.lastCall?.[0];
  expect(JSON.parse(saved.options.liuyaoSettings).settings).toMatchObject({ school: "custom", tuChangsheng: "off" });
});

it("从直接输入切换到铜钱序列后保留当前录入区", () => {
  const manual = { ...chart, params: { ...chart.params, options: { castMode: "manual", lines: "1,1,1,1,1,1" } } };
  render(<LiuYaoNativeBoard chart={manual} />);
  const mode = screen.getByRole("combobox", { name: "六爻起卦方式" });
  const directInput = mode.closest("details");
  expect(directInput).toHaveAttribute("open");
  chooseSelectOption("六爻起卦方式", "摇卦（三钱）");
  expect(directInput).toHaveAttribute("open");
  expect(screen.getByRole("textbox", { name: "六爻铜钱背面" })).toBeVisible();
});
