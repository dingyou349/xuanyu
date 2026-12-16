import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { chooseSelectValue } from "./helpers/select";
import { FengshuiThreeSchoolsPanel } from "../src/renderers/luopan/FengshuiThreeSchoolsPanel";
import { isTauri, invokeUniversalBackendRpc } from "../src/platform/tauriBridge";

vi.mock("../src/platform/tauriBridge", () => ({ isTauri: vi.fn(), invokeUniversalBackendRpc: vi.fn() }));
const bridge = vi.mocked(invokeUniversalBackendRpc);

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("风水三个完整独立技法：Rust 源码与可操作全盘", () => {
  const panels = [{ gong: 1, gua: "坎", name: "天医", star: 6, desc: "原版八宅断语", verdict: "原版大玄空断语" }];

  beforeEach(() => {
    vi.resetAllMocks();
    localStorage.clear();
    vi.mocked(isTauri).mockReturnValue(true);
    bridge.mockImplementation(async (method, payload) => {
      expect(method).toBe("fengshui/three-original-native");
      const req = payload as any;
      let value: any;
      if (req.tech === "bazhai" && req.method === "bazhai") {
        value = { available: true, palaces: panels, zhaiGroup: "东四宅", mingGroup: "东四命", match: { text: "宅命同组" }, doorMainStove: { door: "宜开吉方" }, sanYao: { verdict: { text: "三吉宅" } } };
      } else if (req.tech === "daxuankong" && req.method === "daxuankong") {
        value = { available: true, zuoShan: req.args[0].zuoShan, yuanLabel: "下元", center: 6, goodN: 2, badN: 1, ju: { text: "合2·反1" }, palaces: panels };
      } else if (req.tech === "shuifa" && req.method === "shuifa13ForJu") {
        value = { head: "原版三合十三水法", rows: [{ no: 1, name: "正旺向", shuangshan: "辛戌", text: "原文正旺向" }], deriveNote: "三局推演", xiangFaNote: "正旺法" };
      } else if (req.tech === "shuifa" && req.method === "shuifa13Hit") {
        value = { no: 1, name: "正旺向", text: "原文正旺向" };
      } else {
        throw Error("not a true original source school method");
      }
      return { ResultCode: 0, Result: value, completeFengshuiModuleAvailable: false } as any;
    });
  });

  it("键盘切换流派后回到八宅时保留已选参数", async () => {
    render(<FengshuiThreeSchoolsPanel />);
    chooseSelectValue("三技法八宅法脉", "sanyuan");
    const bazhai = screen.getByRole("tab", { name: "八宅派" });
    bazhai.focus(); fireEvent.keyDown(bazhai, { key: "ArrowRight" });
    await waitFor(() => expect(screen.getByRole("tab", { name: "大玄空挨星" })).toHaveAttribute("aria-selected", "true"));
    const daxuan = screen.getByRole("tab", { name: "大玄空挨星" });
    daxuan.focus(); fireEvent.keyDown(daxuan, { key: "ArrowLeft" });
    await waitFor(() => expect(screen.getByRole("combobox", { name: "三技法八宅法脉" })).toHaveAttribute("data-value", "sanyuan"));
  });

  it("八宅法脉、命盘、门主灶、八方、出生年真实输入，结果和九宫选择可用", async () => {
    render(<FengshuiThreeSchoolsPanel />);
    chooseSelectValue("三技法八宅法脉", "sanyuan");
    fireEvent.change(screen.getByLabelText("三技法出生年"), { target: { value: "1989" } });
    chooseSelectValue("三技法门卦", "震");
    fireEvent.click(screen.getByRole("button", { name: "开始计算" }));
    await waitFor(() => expect(screen.getByLabelText("三技法bazhai实际结果")).toBeTruthy());
    expect(screen.getByLabelText("三流派选宫判读").textContent).toContain("东四命");
    expect(screen.getByLabelText("三流派选宫判读").textContent).toContain("三吉宅");
    expect(bridge.mock.calls[0][1]).toMatchObject({ tech: "bazhai", method: "bazhai", args: [{ faMai: "sanyuan", doorGua: "震", ming: { year: 1989 } }] });
    fireEvent.click(screen.getByRole("button", { name: "三技法1宫" }));
    expect(screen.getByLabelText("三流派选宫判读").textContent).toContain("八宅断语");
  });

  it("大玄空 24山、五运前后、阴阳宅和八宫形势原版字段均传 Rust", async () => {
    render(<FengshuiThreeSchoolsPanel />);
    fireEvent.click(screen.getByRole("tab", { name: "大玄空挨星" }));
    chooseSelectValue("三技法大玄空坐山", "亥");
    chooseSelectValue("三技法大玄空运数", "5");
    chooseSelectValue("三技法五运前后", "second");
    chooseSelectValue("三技法阳宅阴宅", "yin");
    chooseSelectValue("三技法1宫形势", "qu");
    fireEvent.click(screen.getByRole("button", { name: "开始计算" }));
    await waitFor(() => expect(screen.getByLabelText("三技法daxuankong实际结果")).toBeTruthy());
    expect(bridge.mock.calls[0][1]).toMatchObject({ tech: "daxuankong", method: "daxuankong", args: [{ zuoShan: "亥", yun: 5, wuYunHalf: "second", zhaiType: "yin", envs: { "1": "qu" } }] });
    expect(screen.getByLabelText("三流派选宫判读").textContent).toContain("合2·反1");
  });

  it("三合十三水法四局、去水口、流向及独立全13模板+命中联动", async () => {
    render(<FengshuiThreeSchoolsPanel />);
    fireEvent.click(screen.getByRole("tab", { name: "三合十三水法" }));
    chooseSelectValue("三技法三合局", "金局");
    fireEvent.change(screen.getByLabelText("三技法去水口"), { target: { value: "戌" } });
    chooseSelectValue("三技法水流向", "rightToLeft");
    fireEvent.click(screen.getByRole("button", { name: "开始计算" }));
    await waitFor(() => expect(screen.getByLabelText("三技法shuifa实际结果")).toBeTruthy());
    expect(screen.getAllByText(/原文正旺向/).length).toBeGreaterThan(0);
    const calls = bridge.mock.calls.map((x) => x[1] as any);
    expect(calls[0]).toMatchObject({ tech: "shuifa", method: "shuifa13ForJu", args: ["金局"] });
    expect(calls[1]).toMatchObject({ tech: "shuifa", method: "shuifa13Hit", args: [expect.anything(), "戌", "rightToLeft"] });
  });

  it("参数变化撤销原流派旧盘，绝不把已经过期的结果当作新输入的计算值", async () => {
    render(<FengshuiThreeSchoolsPanel />);
    fireEvent.click(screen.getByRole("button", { name: "开始计算" }));
    await waitFor(() => expect(screen.getByLabelText("三技法bazhai实际结果")).toBeTruthy());
    chooseSelectValue("三技法八宅坐卦", "震");
    expect(screen.queryByLabelText("三技法bazhai实际结果")).toBeNull();
    expect(screen.getByRole("status").textContent).toContain("旧盘已撤销");
    expect(bridge.mock.calls.length).toBe(1);
    fireEvent.click(screen.getByRole("button", { name: "开始计算" }));
    await waitFor(() => expect(screen.getByLabelText("三技法bazhai实际结果")).toBeTruthy());
    expect(bridge.mock.calls).toHaveLength(2);
    expect(bridge.mock.calls.at(-1)?.[1]).toMatchObject({ tech: "bazhai", args: [{ zuoGua: "震" }] });
  });

  it("切换学校各自保存结果，重新挂载恢复；网页端走本地服务且不可达时严格禁止推测结果", async () => {
    const { unmount } = render(<FengshuiThreeSchoolsPanel />);
    fireEvent.click(screen.getByRole("button", { name: "开始计算" }));
    await waitFor(() => expect(screen.getByLabelText("三技法bazhai实际结果")).toBeTruthy());
    fireEvent.click(screen.getByRole("tab", { name: "大玄空挨星" }));
    fireEvent.click(screen.getByRole("button", { name: "开始计算" }));
    await waitFor(() => expect(screen.getByLabelText("三技法daxuankong实际结果")).toBeTruthy());
    fireEvent.click(screen.getByRole("tab", { name: "八宅派" }));
    expect(screen.getByLabelText("三技法bazhai实际结果")).toBeTruthy();
    await waitFor(() => expect(localStorage.getItem("xuanyu.fengshui.three-schools.case.v1")).toContain("daxuankong"));
    unmount();
    render(<FengshuiThreeSchoolsPanel />);
    expect(screen.getByLabelText("三技法bazhai实际结果")).toBeTruthy();
    vi.mocked(isTauri).mockReturnValue(false);
    bridge.mockClear();
    const originalFetch = globalThis.fetch;
    globalThis.fetch = vi.fn(async () => { throw new Error("offline"); }) as any;
    try {
      fireEvent.click(screen.getByRole("button", { name: "开始计算" }));
      await waitFor(() => expect(screen.getByRole("status").textContent).toContain("无法连接服务"));
      expect(bridge).not.toHaveBeenCalled();
    } finally {
      globalThis.fetch = originalFetch;
    }
  });
});

describe("fengshui three mobile workbench", () => {
  let phone = true;
  let listeners: Array<() => void> = [];

  beforeEach(() => {
    localStorage.clear();
    phone = true;
    listeners = [];
    vi.stubGlobal("matchMedia", (query: string) => ({
      media: query,
      get matches() { return phone && query === "(max-width: 767px)"; },
      addEventListener: (_type: string, callback: () => void) => listeners.push(callback),
      removeEventListener: (_type: string, callback: () => void) => { listeners = listeners.filter((item) => item !== callback); },
    }));
    vi.mocked(isTauri).mockReturnValue(true);
    bridge.mockImplementation(async (_method, payload) => ({
      ResultCode: 0,
      completeFengshuiModuleAvailable: false,
      Result: {
        available: true,
        palaces: [{ gong: 1, gua: "坎", name: "天医", desc: "第一宫判读" }, { gong: 2, gua: "坤", name: "生气", desc: "第二宫判读" }],
        zhaiGroup: "东四宅", mingGroup: "东四命", match: { text: "宅命同组" },
        zuoShan: (payload as any).args[0].zuoShan, ju: { text: "测试结果" },
      },
    }) as any);
  });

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
    expect(bridge.mock.calls[0][1]).toMatchObject({ tech: "bazhai", args: [{ faMai: "sanyuan" }] });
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
});
