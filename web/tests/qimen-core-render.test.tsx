import React from "react";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { QiMenNinePalaceBoard } from "../src/renderers/QiMenNinePalaceBoard";
import { __resetAiSnapshots } from "../src/ai/snapshotRegistry";
import { __resetTechniqueSnapshots } from "../src/ai/techniqueSnapshots";

/**
 * 奇门固定核心结果的**渲染**回归（task-27）：
 * - 综合盘（overall）：核心分段面板 + 「综合家族」页签（金函玉镜/刻家奇门/年家奇门）真实字段；
 * - 金函盘（golden）：金函九宫 + 局/鶴神/星/門/神，来源标为 `kinqimen-core-golden`（绝不标成 Rust 原版）；
 * - 全程不得出现 undefined / NaN。
 *
 * fixture 为真实核心回包录制（见 `_provenance`），逐字段未改动。
 */
const load = (name: string) =>
  JSON.parse(readFileSync(resolve(process.cwd(), "tests/fixtures", name), "utf8"));

const overall = load("qimen-core-overall.json");
const golden = load("qimen-core-golden.json");

const chartOf = (result: Record<string, unknown>) => ({
  kind: "qimen",
  params: { date: "1990-01-01", time: "12:00:00", zone: "+08:00", options: {} },
  result,
});

beforeEach(() => {
  __resetAiSnapshots();
  __resetTechniqueSnapshots();
  localStorage.clear();
});

describe("综合盘（overall）渲染", () => {
  it("核心分段面板 + 综合家族页签都在，且家族值来自 allRaw 真实字段", () => {
    const { container } = render(<QiMenNinePalaceBoard chart={chartOf(overall)} />);

    // 「核心来源：…」一行已按用户要求移除（无需说明计算来源，参考端也没有这一行）；
    // 出处仍在数据里（result.provenance / corePan.provenance），只是不上屏。
    expect(screen.queryByLabelText("奇门核心来源")).toBeNull();
    expect(container.textContent).not.toContain("Rust 原版");

    // 核心分段（起盘/值符值使/九宫/马星/长生运/金函玉镜/刻家奇门/年家）
    const sections = screen.getByLabelText("奇门核心分段");
    expect(sections.textContent).toContain("起盘");
    expect(sections.textContent).toContain("己巳年丙子月丙寅日甲午時");
    expect(sections.textContent).toContain("值符值使");

    // 综合家族页签
    const tablist = screen.getByRole("tablist", { name: "综合家族页签" });
    const tabs = within(tablist);
    expect(tabs.getByRole("tab", { name: "金函玉鏡(日家奇門)" })).toBeTruthy();
    expect(tabs.getByRole("tab", { name: "刻家奇門" })).toBeTruthy();
    expect(tabs.getByRole("tab", { name: "年家奇門" })).toBeTruthy();

    // 切到金函家族：真实 局/星/門/神
    fireEvent.click(tabs.getByRole("tab", { name: "金函玉鏡(日家奇門)" }));
    const panel = screen.getByLabelText("综合家族·金函玉鏡(日家奇門)");
    expect(panel.textContent).toContain("陽遁丙寅日");
    expect(within(panel).getByLabelText("星表").textContent).toContain("招搖");
    expect(within(panel).getByLabelText("門表").textContent).toContain("休");

    // 切到刻家家族：真实排局
    fireEvent.click(tabs.getByRole("tab", { name: "刻家奇門" }));
    expect(screen.getByLabelText("综合家族·刻家奇門").textContent).toContain("陰遁九局上元");

    // 切到年家：真实局
    fireEvent.click(tabs.getByRole("tab", { name: "年家奇門" }));
    expect(screen.getByLabelText("综合家族·年家奇門").textContent).toContain("陰七局");

    expect(container.textContent).not.toMatch(/undefined|NaN/);
  });
});

describe("金函盘（golden）渲染", () => {
  it("走金函面板：九宫与局/鶴神/星/門/神出现，来源=kinqimen-core-golden（非 Rust 原版）", () => {
    const { container } = render(<QiMenNinePalaceBoard chart={chartOf(golden)} />);

    // 金函九宫（不是时家九宫）
    expect(screen.getByLabelText("金函日家奇门九宫")).toBeTruthy();
    for (const name of ["巽", "离", "坤", "震", "中", "兑", "艮", "坎", "乾"]) {
      expect(screen.getByLabelText(`金函${name}宫`)).toBeTruthy();
    }
    // 真实值：巽宫星=招搖（核心 selected.星.巽）
    expect(screen.getByLabelText("金函巽宫").textContent).toContain("招搖");
    expect(screen.getByLabelText("金函坎宫").textContent).toContain("太乙");

    // 来源如实标注为核心，绝不标成 Rust 原版
    const text = container.textContent || "";
    expect(text).toContain("kinqimen-core-golden");
    expect(text).not.toContain("Rust 原版金函全文");

    // 核心未返回的字段写「未取数」，不臆造
    expect(screen.getByLabelText("金函日家奇门判读").textContent).toContain("未取数");
    expect(text).not.toMatch(/undefined|NaN/);
  });
});
