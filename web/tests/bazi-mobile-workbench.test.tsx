import React, { useState } from "react";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { BaZiResultStudio } from "../src/components/result/BaZiResultStudio";
import { DEFAULT_BAZI_OPT } from "../src/renderers/baziSettings/baziSettingsConstants";
import { chooseSelectValue } from "./helpers/select";

const oracle = JSON.parse(readFileSync(resolve(process.cwd(), "src-tauri/test-data/bazi-ui-oracle.json"), "utf8"));
function sourceNode(index: number, memo = new Map<number, any>()): any {
  if (memo.has(index)) return memo.get(index);
  const node = oracle.nodes[index];
  if (Object.prototype.hasOwnProperty.call(node, "atom")) return node.atom;
  const value: any = node.array ? [] : {};
  memo.set(index, value);
  if (node.array) for (const child of node.array) value.push(sourceNode(child, memo));
  else for (const [key, child] of node.object) value[key] = sourceNode(child, memo);
  return value;
}
const baseline = sourceNode(oracle.cases.find((item: any) => item.id === "baseline").expectedRef).bazi;

function Studio() {
  const [options, setOptions] = useState(DEFAULT_BAZI_OPT);
  const [drawer, setDrawer] = useState(false);
  const [style, setStyle] = useState<"fine" | "simple" | "ancient">("fine");
  return <BaZiResultStudio baziResult={baseline} columns={baseline.fourColumns} chartName="测试命盘"
    chartParams={{ date: "1990-05-18", time: "23:30:00", timeAlg: 0 }}
    baziChartStyle={style} setBaziChartStyle={setStyle} baziOpt={options} setBaziOpt={setOptions}
    showMobileSettingsDrawer={drawer} setShowMobileSettingsDrawer={setDrawer} />;
}

it("手机盘面优先，参数和判读关闭后保留选择", () => {
  vi.stubGlobal("matchMedia", (query: string) => ({
    media: query, matches: query === "(max-width: 767px)",
    addEventListener: vi.fn(), removeEventListener: vi.fn(),
  }));
  const view = render(<Studio />);
  try {
    expect(screen.getByLabelText("四柱盘面与行运流年")).toBeVisible();
    expect(screen.queryByRole("dialog", { name: "八字参数" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "八字参数" }));
    const settings = screen.getByRole("dialog", { name: "八字参数" });
    fireEvent.click(within(settings).getByRole("tab", { name: "口径" }));
    chooseSelectValue("主用流派", "mangpai");
    expect(within(settings).getByRole("combobox", { name: "主用流派" })).toHaveTextContent("盲派");
    fireEvent.click(within(settings).getByRole("button", { name: "关闭" }));
    fireEvent.click(screen.getByRole("button", { name: "八字判读" }));
    const details = screen.getByRole("dialog", { name: "八字判读" });
    expect(within(details).getByRole("heading", { name: "五行力量" })).toBeVisible();
    fireEvent.click(within(details).getByRole("button", { name: "关闭" }));
    fireEvent.click(screen.getByRole("button", { name: "八字参数" }));
    expect(screen.getByRole("combobox", { name: "主用流派" })).toHaveTextContent("盲派");
  } finally {
    view.unmount();
    vi.unstubAllGlobals();
  }
});
