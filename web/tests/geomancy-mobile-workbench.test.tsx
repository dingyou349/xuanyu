import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { GeoMancyBoard } from "../src/renderers/mantic/GeoMancyBoard";
import { chooseSelectValue } from "./helpers/select";

const figures = Array.from({ length: 16 }, (_, i) => ({ nameZh: `图${i + 1}`, nameEn: `Figure${i + 1}`, dots: [1, 0, 1, 0] }));
const triads = [["母一母二→甥一", 1, 2, 9], ["母三母四→甥二", 3, 4, 10],
  ["女一女二→甥三", 5, 6, 11], ["女三女四→甥四", 7, 8, 12],
  ["甥一甥二→右证", 9, 10, 13], ["甥三甥四→左证", 11, 12, 14], ["右证左证→判官", 13, 14, 15],
].map(([label, a, b, child]) => ({ label, parents: [`Figure${a}`, `Figure${b}`], child: `Figure${child}` }));
const result = { reading: { seed: 42, figures16: figures, motherFigures: figures.slice(0, 4), daughterFigures: figures.slice(4, 8),
  nieceFigures: figures.slice(8, 12), rightWitness: figures[12], leftWitness: figures[13], judge: figures[14], reconciler: figures[15],
  settings: { direction: "LTR", mark_style: "dots", cast_method: "manual" }, technique: { shield_triads: triads } }, figures };
const chart = { kind: "geomancy", params: { date: "1990-01-01", time: "12:00:00", zone: "+08:00", latitude: 30, longitude: 120,
  options: { seed: 42 } }, result };

beforeEach(() => {
  localStorage.clear();
  vi.stubGlobal("ResizeObserver", class { observe() {} disconnect() {} });
  vi.stubGlobal("matchMedia", (query: string) => ({ media: query, matches: query === "(max-width: 767px)",
    addEventListener: vi.fn(), removeEventListener: vi.fn() }));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

it("手机先看护盾，可编辑报数并从盘面起盘", () => {
  const recalculate = vi.fn();
  render(<GeoMancyBoard chart={chart} result={{ ...result, sections: [{ title: "原始结果", rows: [{ seed: 42 }] }] }} onRecalculate={recalculate} />);
  expect(screen.getByRole("heading", { name: "护盾方盘 · 十六图形" })).toBeVisible();
  expect(screen.queryByText("占读原始数据")).toBeNull();
  expect(screen.queryByRole("group", { name: "结果分栏" })).toBeNull();
  expect(within(screen.getByRole("group", { name: "见证·判官" })).getByRole("article", { name: "判官" })).toBeVisible();
  chooseSelectValue("地占盘式", "pyramid");
  expect(screen.getByRole("group", { name: "地占金字塔生成树" })).toBeVisible();
  chooseSelectValue("地占盘式", "shield");
  expect(screen.getByRole("heading", { name: "护盾方盘 · 十六图形" })).toBeVisible();
  expect(recalculate).not.toHaveBeenCalled();
  expect(screen.queryByRole("complementary", { name: "地占设置" })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "地占参数" }));
  let settings = screen.getByRole("dialog", { name: "地占参数" });
  chooseSelectValue("起卦法", "numbers");
  fireEvent.click(within(settings).getByRole("button", { name: "关闭" }));
  fireEvent.click(screen.getByRole("button", { name: "起盘" }));
  expect(screen.getByRole("alert")).toHaveTextContent("请输入十六个有效的正整数");
  expect(recalculate).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "地占参数" }));
  settings = screen.getByRole("dialog", { name: "地占参数" });
  fireEvent.change(within(settings).getByLabelText("报数（十六个）"), { target: { value: "1 2 3 4 5 6 7 8 9 10 11 12 13 14 15 16" } });
  fireEvent.click(within(settings).getByRole("button", { name: "关闭" }));
  expect(screen.queryByRole("alert")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "起盘" }));
  expect(recalculate).toHaveBeenCalledWith(expect.objectContaining({ options: expect.objectContaining({ seed: 42, castMethod: "numbers",
    castNumbers: "1 2 3 4 5 6 7 8 9 10 11 12 13 14 15 16" }) }));
  expect(screen.getByRole("status")).toHaveTextContent("新的起盘尚未完成");
});

it("手机判读中的亲缘三元可关闭抽屉并定位生成树，纯查看时不提供空参数", () => {
  render(<GeoMancyBoard result={result} />);
  expect(screen.queryByRole("button", { name: "地占参数" })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "地占判读" }));
  const details = screen.getByRole("dialog", { name: "地占判读" });
  fireEvent.click(within(details).getByRole("tab", { name: "判断" }));
  fireEvent.click(within(details).getByText("亲缘三元（父·父→子）"));
  fireEvent.click(within(details).getByRole("button", { name: "显示母一母二→甥一的生成关系" }));
  expect(screen.queryByRole("dialog", { name: "地占判读" })).toBeNull();
  const node = screen.getByRole("button", { name: "甥一 图9 溯源" });
  expect(node).toBeVisible();
  expect(node).toHaveAttribute("aria-pressed", "true");
  expect(document.activeElement).toBe(node);
  fireEvent.click(screen.getByRole("button", { name: "地占判读" }));
  expect(within(screen.getByRole("dialog", { name: "地占判读" })).getByRole("tab", { name: "判断" })).toHaveAttribute("aria-selected", "true");
});
