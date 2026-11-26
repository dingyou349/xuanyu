import { renderWorkspace } from "./helpers/render-workspace";
import { it, expect } from "vitest";
import { render, screen, fireEvent, within } from "@testing-library/react";
import { ResultPanel } from "../src/ResultPanel";
import type { Chart } from "../src/types";
const base = {
  name: "实际样例",
  params: {
    date: "1990-01-01",
    time: "12:00:00",
    zone: "+08:00",
    latitude: 39.9,
    longitude: 116.4,
    gender: "male",
  },
  coreVersion: "pinned",
  calculatedAt: "2026-10-01T00:00:00Z",
};
it("固定核心chart.objects黄经绘盘而非猜测planets字段", async () => {
  await renderWorkspace(
    <ResultPanel
      chart={{
        ...base,
        kind: "astrology",
        result: {
          chart: {
            objects: [
              { id: "Sun", type: "Planet", lon: 280.475 },
              { id: "Moon", type: "Planet", lon: 328.789 },
            ],
            planets: [
              { id: "Sun", type: "Planet", lon: 42 },
              { id: "Moon", type: "Planet", lon: 43 },
            ],
          },
        },
      }}
      onSave={() => {}}
    />,
  );
  const wheel = screen.getByRole("group", { name: /实际行星黄经/ });
  expect(within(wheel).getByRole("button", { name: /太阳/ })).toBeVisible();
  const deck = screen.getByRole("region", { name: "命盘资料" });
  const summary = within(deck).getByText("更多资料与快捷功能");
  const details = summary.closest("details")!;
  expect(details).not.toHaveAttribute("open");
  fireEvent.click(summary);
  const degrees = within(details).getByRole("region", { name: "核心行星黄经" });
  expect(within(degrees).getByText("280.48°")).toBeVisible();
  expect(within(degrees).getByText("328.79°")).toBeVisible();
  expect(within(degrees).queryByText("42.00°")).not.toBeInTheDocument();
});
it("四柱默认显示简盘并提取真实天干地支，且支持切换至细盘", async () => {
  localStorage.removeItem("baziChartStyle");
  await renderWorkspace(
    <ResultPanel
      chart={{
        ...base,
        kind: "bazi",
        result: {
          bazi: {
            fourColumns: {
              year: { stem: { cell: "己" }, branch: { cell: "巳" } },
              month: { stem: { cell: "丙" }, branch: { cell: "子" } },
              day: { stem: { cell: "丙" }, branch: { cell: "寅" } },
              time: { stem: { cell: "甲" }, branch: { cell: "午" } },
            },
          },
        },
      }}
      onSave={() => {}}
      theme="moonlit"
    />,
  );
  // 原版 BaZi.js 未保存盘式时默认简盘
  expect(screen.getByRole("radio", { name: "简盘" })).toHaveClass("is-active");
  expect(screen.getByText("年柱")).toBeVisible();
  expect(screen.getAllByText("己")[0]).toBeVisible();
  expect(screen.getAllByText("巳")[0]).toBeVisible();
  expect(screen.getAllByText("甲")[0]).toBeVisible();
  expect(screen.getAllByText("午")[0]).toBeVisible();
  expect(screen.getAllByText("神煞").length).toBeGreaterThan(0);

  // Switch to fine chart: adds 纳音/空亡 rows
  fireEvent.click(screen.getByRole("radio", { name: "细盘" }));
  expect(screen.getByRole("radio", { name: "细盘" })).toHaveClass("is-active");
  expect(screen.getByText("纳音")).toBeVisible();
  expect(screen.getByText("空亡")).toBeVisible();
});
it("紫微提取实际宫名与主星", async () => {
  await renderWorkspace(
    <ResultPanel
      chart={{
        ...base,
        kind: "ziwei",
        result: {
          chart: {
            houses: [
              {
                name: "命宫",
                ganzi: "辛未",
                isLife: true,
                starsMain: [{ name: "天梁", starlight: "旺", sihua: "科" }],
              },
            ],
          },
        },
      }}
      onSave={() => {}}
    />,
  );
  expect(screen.getByRole("heading", { name: "命宫" })).toBeVisible();
  expect(screen.getByText(/天梁 · 旺 · 科/)).toBeVisible();
});
