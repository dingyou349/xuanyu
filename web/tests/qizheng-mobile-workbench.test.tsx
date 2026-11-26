import React, { useState } from "react";
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { QiZhengStudio } from "../src/renderers/qizheng/QiZhengStudio";
import { QIZHENG_DISPLAY_KEY } from "../src/renderers/qizheng/qizhengDisplayStore";
import { chooseSelectValue } from "./helpers/select";

vi.mock("../src/platform/tauriBridge", () => ({
  calculateChartNative: vi.fn(),
  invokeUniversalBackendRpc: vi.fn(),
}));
vi.mock("../src/renderers/qizheng/QiZhengVerticalWheel", () => ({
  QiZhengVerticalWheel: () => <div aria-label="七政轮盘">轮盘</div>,
}));

const chart = { kind: "qizhengkin", params: { chartStyle: "qizhengkin" }, result: {
  qizheng: { chart: {}, planets: [], houses: [], shensha: {} }, sections: [],
} };

function phone() {
  vi.stubGlobal("matchMedia", (query: string) => ({ media: query, matches: query === "(max-width: 767px)",
    addEventListener: vi.fn(), removeEventListener: vi.fn() }));
}

afterEach(() => { cleanup(); vi.unstubAllGlobals(); localStorage.removeItem(QIZHENG_DISPLAY_KEY); });

it("手机先显示轮盘，设置和判读在抽屉中保留状态", () => {
  phone();
  render(<QiZhengStudio chart={chart} result={chart.result} />);
  expect(screen.getByLabelText("七政轮盘")).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "放大星盘" }));
  expect(screen.getByText("110%")).toBeVisible();

  fireEvent.click(screen.getByRole("button", { name: "七政参数" }));
  let settings = screen.getByRole("dialog", { name: "七政参数" });
  const shensha = within(settings).getByRole("combobox", { name: "神煞" });
  expect(shensha).toHaveTextContent("显示");
  chooseSelectValue("神煞", "off");
  expect(shensha).toHaveTextContent("隐藏");
  fireEvent.click(within(settings).getByRole("button", { name: "关闭" }));
  fireEvent.click(screen.getByRole("button", { name: "七政参数" }));
  settings = screen.getByRole("dialog", { name: "七政参数" });
  expect(within(settings).getByRole("combobox", { name: "神煞" })).toHaveTextContent("隐藏");
  fireEvent.click(within(settings).getByRole("button", { name: "关闭" }));

  fireEvent.click(screen.getByRole("button", { name: "七政判读" }));
  let details = screen.getByRole("dialog", { name: "七政判读" });
  fireEvent.keyDown(within(details).getByRole("tab", { name: "概览" }), { key: "ArrowRight" });
  expect(within(details).getByRole("tab", { name: "星曜" })).toHaveAttribute("aria-selected", "true");
  fireEvent.click(within(details).getByRole("button", { name: "关闭" }));
  fireEvent.click(screen.getByRole("button", { name: "七政判读" }));
  details = screen.getByRole("dialog", { name: "七政判读" });
  expect(within(details).getByRole("tab", { name: "星曜" })).toHaveAttribute("aria-selected", "true");
  fireEvent.keyDown(details, { key: "Escape" });
  expect(screen.queryByRole("dialog", { name: "七政判读" })).toBeNull();
});

it("外部设置入口在手机上打开同一个参数抽屉", () => {
  phone();
  function Fixture() {
    const [open, setOpen] = useState(false);
    return <><button onClick={() => setOpen(true)}>外部设置</button>
      <QiZhengStudio chart={chart} result={chart.result} showMobileDrawer={open} setShowMobileDrawer={setOpen} /></>;
  }
  render(<Fixture />);
  fireEvent.click(screen.getByRole("button", { name: "外部设置" }));
  expect(screen.getAllByRole("dialog")).toHaveLength(1);
  fireEvent.click(within(screen.getByRole("dialog", { name: "七政参数" })).getByRole("button", { name: "关闭" }));
  expect(screen.queryByRole("dialog")).toBeNull();
});
