import React from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { FengshuiThreeSchoolsPanel } from "../src/renderers/FengshuiThreeSchoolsPanel";
import { isTauri, invokeUniversalBackendRpc } from "../src/platform/tauriBridge";
import { chooseSelectValue } from "./helpers/select";

vi.mock("../src/platform/tauriBridge", () => ({ isTauri: vi.fn(), invokeUniversalBackendRpc: vi.fn() }));
let phone = true;
let listeners: Array<() => void> = [];

beforeEach(() => {
  localStorage.clear();
  phone = true;
  listeners = [];
  vi.stubGlobal("matchMedia", (query: string) => ({ media: query, get matches() { return phone && query === "(max-width: 767px)"; },
    addEventListener: (_type: string, callback: () => void) => listeners.push(callback),
    removeEventListener: (_type: string, callback: () => void) => { listeners = listeners.filter((item) => item !== callback); } }));
  vi.mocked(isTauri).mockReturnValue(true);
  vi.mocked(invokeUniversalBackendRpc).mockImplementation(async (_method, payload) => {
    const request = payload as any;
    return { ResultCode: 0, completeFengshuiModuleAvailable: false, Result: {
      available: true, palaces: [{ gong: 1, gua: "坎", name: "天医", desc: "第一宫判读" },
        { gong: 2, gua: "坤", name: "生气", desc: "第二宫判读" }],
      zhaiGroup: "东四宅", mingGroup: "东四命", match: { text: "宅命同组" },
      zuoShan: request.args[0].zuoShan, ju: { text: "测试结果" },
    } } as any;
  });
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

it("三派手机先起盘，再从判读查看选宫，并保留各流派的参数与结果", async () => {
  render(<FengshuiThreeSchoolsPanel />);
  expect(screen.getByText("尚未起盘")).toBeVisible();
  expect(screen.queryByRole("combobox", { name: "三技法八宅法脉" })).toBeNull();
  expect(screen.queryByRole("button", { name: "三派判读" })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "设置参数开始计算" }));
  chooseSelectValue("三技法八宅法脉", "sanyuan");
  fireEvent.click(within(screen.getByRole("dialog", { name: "三派参数" })).getByRole("button", { name: "开始计算" }));
  await waitFor(() => expect(screen.queryByRole("dialog", { name: "三派参数" })).toBeNull());
  expect(screen.getByLabelText("三个技法九宫结果")).toBeVisible();
  expect(vi.mocked(invokeUniversalBackendRpc).mock.calls[0][1]).toMatchObject({ tech: "bazhai", args: [{ faMai: "sanyuan" }] });
  fireEvent.click(screen.getByRole("button", { name: "三技法2宫" }));
  fireEvent.click(screen.getByRole("button", { name: "三派判读" }));
  expect(within(screen.getByRole("dialog", { name: "三派判读" })).getByText("第二宫判读")).toBeVisible();
  fireEvent.click(within(screen.getByRole("dialog", { name: "三派判读" })).getByRole("button", { name: "关闭" }));
  fireEvent.click(screen.getByRole("tab", { name: "大玄空挨星" }));
  expect(screen.getByText("尚未起盘")).toBeVisible();
  fireEvent.click(screen.getByRole("tab", { name: "八宅派" }));
  expect(screen.getByLabelText("三个技法九宫结果")).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "三派参数" }));
  expect(screen.getByRole("combobox", { name: "三技法八宅法脉" })).toHaveAttribute("data-value", "sanyuan");
  fireEvent.click(within(screen.getByRole("dialog", { name: "三派参数" })).getByRole("button", { name: "关闭" }));
  act(() => { phone = false; listeners.forEach((callback) => callback()); });
  expect(screen.getByLabelText("三个技法九宫结果")).toBeVisible();
  expect(screen.getByLabelText("三流派选宫判读")).toHaveTextContent("第二宫判读");
});

it("切离三派或整个技法时不留下底部操作和抽屉", () => {
  const view = render(<FengshuiThreeSchoolsPanel active />);
  fireEvent.click(screen.getByRole("button", { name: "三派参数" }));
  view.rerender(<FengshuiThreeSchoolsPanel active={false} />);
  expect(screen.queryByRole("button", { name: "三派参数" })).toBeNull();
  expect(screen.queryByRole("dialog", { name: "三派参数" })).toBeNull();
});
