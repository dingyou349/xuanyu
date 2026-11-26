import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { TongSheFaPanel, __resetTongSheFaDrafts } from "../src/renderers/TongSheFaPanel";
import { computeTongSheFa, DEFAULT_SELECTION } from "../src/platform/tongshefa/compute";
import { chooseSelectOption } from "./helpers/select";

beforeEach(() => {
  __resetTongSheFaDrafts();
  vi.stubGlobal("ResizeObserver", class { observe() {} disconnect() {} });
  vi.stubGlobal("matchMedia", (query: string) => ({ media: query, matches: query === "(max-width: 767px)",
    addEventListener: vi.fn(), removeEventListener: vi.fn() }));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

it("手机切换三盘并保留起局、判读与事盘入口", () => {
  render(<TongSheFaPanel chart={{ kind: "tongshefa", name: "示例", params: {
    date: "1990-01-01", time: "12:00:00", zone: "+08:00", latitude: 30, longitude: 120,
    options: { ...DEFAULT_SELECTION },
  } }} />);
  expect(screen.getByLabelText("统摄盘·本卦")).toBeVisible();
  expect(screen.queryByLabelText("统摄盘·错亲")).toBeNull();
  fireEvent.click(screen.getByRole("switch", { name: "显示边框" }));
  fireEvent.click(screen.getByRole("tab", { name: "错亲" }));
  expect(screen.getByLabelText("统摄盘·错亲")).toHaveTextContent("雷风恒");
  expect(within(screen.getByLabelText("统摄盘·错亲")).getByRole("table")).toHaveAttribute("data-gridlines", "hidden");
  expect(screen.queryByLabelText("统摄盘·本卦")).toBeNull();

  fireEvent.click(screen.getByRole("button", { name: "统摄法参数" }));
  let settings = screen.getByRole("dialog", { name: "统摄法参数" });
  chooseSelectOption("太阴·本体", "☰天（乾）");
  fireEvent.click(within(settings).getByRole("button", { name: "保存为事盘" }));
  const save = screen.getByRole("dialog", { name: "保存为事盘" });
  expect(within(save).getByLabelText("事件名称")).toBeVisible();
  fireEvent.click(within(save).getByRole("button", { name: "取消" }));
  settings = screen.getByRole("dialog", { name: "统摄法参数" });
  expect(within(settings).getByRole("combobox", { name: "太阴·本体" })).toHaveTextContent("乾");
  fireEvent.click(within(settings).getByRole("button", { name: "关闭" }));

  const actual = computeTongSheFa({ ...DEFAULT_SELECTION, taiyin: "乾" });
  expect(actual.ok).toBe(true);
  if (!actual.ok) return;
  expect(screen.getByLabelText("统摄盘·错亲")).toHaveTextContent(actual.model.oppositeLeft.gua.name);
  fireEvent.click(screen.getByRole("tab", { name: "互潜" }));
  expect(screen.getByLabelText("统摄盘·互潜")).toHaveTextContent(actual.model.mutualLeft.gua.name);

  fireEvent.click(screen.getByRole("button", { name: "统摄法判读" }));
  let details = screen.getByRole("dialog", { name: "统摄法判读" });
  fireEvent.click(within(details).getByRole("tab", { name: "三界" }));
  expect(within(details).getByText("八卦全文（固定显示全部八卦）：")).toBeVisible();
  fireEvent.click(within(details).getByRole("button", { name: "关闭" }));
  fireEvent.click(screen.getByRole("button", { name: "统摄法判读" }));
  details = screen.getByRole("dialog", { name: "统摄法判读" });
  expect(within(details).getByRole("tab", { name: "三界" })).toHaveAttribute("aria-selected", "true");
});
