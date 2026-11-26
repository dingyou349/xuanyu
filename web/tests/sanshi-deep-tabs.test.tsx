import React from "react";
import { beforeEach, describe, expect, it } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  SanShiUnitedPanel,
  SANSHI_DEEP_TABS,
} from "../src/renderers/sanshi/SanShiUnitedPanel";
import { __resetAiSnapshots } from "../src/ai/snapshotRegistry";

const oracle: any = JSON.parse(
  readFileSync(path.resolve(process.cwd(), "tests/fixtures/sanshi-original-source-oracle.json"), "utf8"),
);
const PANEL_CASE = oracle.cases.find(
  (c: any) => c.fn === "buildSanShiUnitedSnapshotText" && c.args[0].panel === true && c.args[0].panelIndex === 0,
);
const SNAPSHOT: string = PANEL_CASE.expected;
const CHART = oracle.charts["rel0-ts"];
const DATE = PANEL_CASE.args[0].date as string;
const TIME = PANEL_CASE.args[0].time as string;

function goldenSectionBody(name: string): string {
  const lines = SNAPSHOT.split("\n");
  const at = lines.findIndex((line) => line.trim() === `【${name}】`);
  if (at < 0) throw Error(`金标缺【${name}】段`);
  return (lines[at + 1] || "").trim();
}

beforeEach(() => __resetAiSnapshots());

describe("三式分组信息页签", () => {
  it("按参考端显示五个主分类和对应的太乙分栏", () => {
    render(<SanShiUnitedPanel chart={CHART} dateStr={DATE} timeStr={TIME} zone="+08:00" />);
    const main = screen.getByRole("tablist", { name: "三式信息分类" });
    expect(within(main).getAllByRole("tab").map(tab => tab.textContent?.trim())).toEqual(["概览", "太乙", "六壬", "遁甲", "紫微四化"]);
    const summary = within(screen.getByRole("region", { name: "局与旬" }));
    const ju = summary.getByText("局数", { exact: true }).parentElement?.querySelector("dd");
    expect(ju).toHaveTextContent(goldenSectionBody("概览").replace("局数：", ""));
    fireEvent.click(within(main).getByRole("tab", { name: "太乙" }));
    expect(within(screen.getByRole("tablist", { name: "太乙分论" })).getAllByRole("tab").map(tab => tab.textContent?.trim()))
      .toEqual(["概览", "十六宫", "八门", "断法"]);
    const taiyi = screen.getByRole("region", { name: "三式分论·太乙" });
    const counts = /主算：([^\s]+) 客算：([^\s]+) 定算：([^\s]+)/.exec(SNAPSHOT)!;
    expect(within(taiyi).getByRole("region", { name: "主客定算" })).toHaveTextContent(`主算${counts[1]}客算${counts[2]}定算${counts[3]}`);
    expect(SANSHI_DEEP_TABS.some(item => item.key === "taiyi-palaces")).toBe(true);
  });

  it("主分类与分论方向键切换后关联各自的内容面板", async () => {
    render(<SanShiUnitedPanel chart={CHART} dateStr={DATE} timeStr={TIME} zone="+08:00" />);
    const main = screen.getByRole("tablist", { name: "三式信息分类" });
    const overview = within(main).getByRole("tab", { name: "概览" });
    const taiyi = within(main).getByRole("tab", { name: "太乙" });
    const groupPanel = document.getElementById(taiyi.getAttribute("aria-controls") || "");
    expect(groupPanel).toHaveAttribute("role", "tabpanel");
    expect(groupPanel).toHaveAttribute("aria-labelledby", taiyi.id);
    expect(groupPanel).toHaveAttribute("hidden");

    overview.focus();
    fireEvent.keyDown(overview, { key: "ArrowRight" });
    expect(taiyi).toHaveAttribute("aria-selected", "true");
    expect(groupPanel).not.toHaveAttribute("hidden");
    const sublist = screen.getByRole("tablist", { name: "太乙分论" });
    const first = within(sublist).getByRole("tab", { name: "概览" });
    const palaces = within(sublist).getByRole("tab", { name: "十六宫" });
    first.focus();
    fireEvent.keyDown(first, { key: "ArrowRight" });
    expect(palaces).toHaveAttribute("aria-selected", "true");
    const detail = document.getElementById(palaces.getAttribute("aria-controls") || "");
    expect(detail).toHaveAttribute("role", "tabpanel");
    expect(detail).toHaveAttribute("aria-labelledby", palaces.id);
    expect(detail).not.toHaveAttribute("hidden");
    expect(within(detail!).getByRole("region", { name: "三式分论·太乙十六宫" })).toBeInTheDocument();

    fireEvent.click(overview);
    fireEvent.click(taiyi);
    expect(within(screen.getByRole("tablist", { name: "太乙分论" })).getByRole("tab", { name: "十六宫" })).toHaveAttribute("aria-selected", "true");
  });

  it("六壬大格使用原版快照正文", () => {
    render(<SanShiUnitedPanel chart={CHART} dateStr={DATE} timeStr={TIME} zone="+08:00" />);
    fireEvent.click(within(screen.getByRole("tablist", { name: "三式信息分类" })).getByRole("tab", { name: "六壬" }));
    const region = screen.getByRole("region", { name: "三式分论·六壬大格" });
    expect(region.textContent).toContain(goldenSectionBody("六壬大格"));
    fireEvent.click(within(screen.getByRole("tablist", { name: "六壬分论" })).getByRole("tab", { name: "七政" }));
    const table = screen.getByRole("table", { name: "七政" });
    expect(within(table).getAllByRole("columnheader")).toHaveLength(6);
    expect(within(table).getAllByRole("row")).toHaveLength(8);
  });

  it("原版快照缺少八门内容时明确提示", () => {
    render(<SanShiUnitedPanel chart={CHART} dateStr={DATE} timeStr={TIME} zone="+08:00" />);
    fireEvent.click(within(screen.getByRole("tablist", { name: "三式信息分类" })).getByRole("tab", { name: "太乙" }));
    fireEvent.click(within(screen.getByRole("tablist", { name: "太乙分论" })).getByRole("tab", { name: "八门" }));
    expect(screen.getAllByRole("status").some(node => /未取数.*太乙·八门/.test(node.textContent || ""))).toBe(true);
  });

  it("遁甲八宫只展示选中的宫位并可切换", async () => {
    render(<SanShiUnitedPanel chart={CHART} dateStr={DATE} timeStr={TIME} zone="+08:00" />);
    fireEvent.click(within(screen.getByRole("tablist", { name: "三式信息分类" })).getByRole("tab", { name: "遁甲" }));
    const picker = screen.getByRole("radiogroup", { name: "遁甲八宫" });
    const first = within(picker).getByRole("radio", { name: "乾", checked: true });
    expect(screen.getByRole("region", { name: "三式分论·乾宫" })).toHaveTextContent("奇门");
    first.focus(); fireEvent.keyDown(first, { key: "ArrowRight" });
    await waitFor(() => expect(within(picker).getByRole("radio", { name: "坎", checked: true })).toHaveFocus());
    expect(screen.getByRole("region", { name: "三式分论·坎宫" })).toHaveTextContent("奇门");
    expect(screen.queryByRole("region", { name: "三式分论·乾宫" })).toBeNull();
  });
});
