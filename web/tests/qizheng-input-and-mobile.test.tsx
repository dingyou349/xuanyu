import React, { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { chooseSelectOption, chooseSelectValue } from "./helpers/select";
import * as bridge from "../src/platform/tauriBridge";
import { guolaoFullFixture } from "./fixtures/qizheng-full-v3132-fixture";
import { QIZHENG_DISPLAY_KEY } from "../src/renderers/qizheng/qizhengDisplayStore";

const api = vi.hoisted(() => ({
  mode: "input" as "input" | "mobile",
  calculate: vi.fn(),
  rpc: vi.fn(),
}));

vi.mock("../src/platform/tauriBridge", async (importOriginal) => ({
  ...(await importOriginal<any>()),
  calculateChartNative: api.calculate,
  invokeUniversalBackendRpc: api.rpc,
}));

vi.mock("../src/renderers/qizheng/QiZhengMoiraWheel", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../src/renderers/qizheng/QiZhengMoiraWheel")>();
  return {
    ...actual,
    QiZhengMoiraWheel: (props: any) =>
      api.mode === "input" ? (
        <div>
          测试轮盘<output aria-label="命度坐标">{props.chart.lifeLongitude}</output>
          <button onClick={() => props.onAgeClick(2005)}>测试百六限龄</button>
        </div>
      ) : (
        <actual.QiZhengMoiraWheel {...props} />
      ),
  };
});

vi.mock("../src/renderers/qizheng/QiZhengVerticalWheel", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../src/renderers/qizheng/QiZhengVerticalWheel")>();
  return {
    ...actual,
    QiZhengVerticalWheel: (props: any) =>
      api.mode === "mobile" ? <div aria-label="七政轮盘">轮盘</div> : <actual.QiZhengVerticalWheel {...props} />,
  };
});

import { QiZhengStudio } from "../src/renderers/qizheng/QiZhengStudio";

function clearQizhengStorage() {
  localStorage.removeItem(QIZHENG_DISPLAY_KEY);
  localStorage.removeItem("xuanyu:qizheng-view-mode");
  localStorage.removeItem("xuanyu:qizheng-pin-settings");
  localStorage.removeItem("xuanyu.studio.qizheng.viewMode");
  localStorage.removeItem("xuanyu.studio.qizheng.pinnedSidebar");
}

describe("七政参考口径输入与时间流年选择", () => {
  const basis = {
    date: "1990-01-01",
    time: "12:00:00",
    zone: "+08:00",
    latitude: 31,
    longitude: 121,
    options: { doubingSu28: 4, siderealAyanamsa: "lahiri" },
  };
  const chartResult = {
    chart: {
      displayCoord: "ecliptic",
      fixedStarSu28: Array.from({ length: 28 }, (_, i) => ({ name: `宿${i}`, lon: i * 10, ra: i * 10 })),
      objects: [
        { id: "Asc", lon: 10, ra: 12, eastPointLon: 35 },
        { id: "LifeMasterDeg74", lon: 100, ra: 102 },
        { id: "Sun", lon: 20, ra: 20, lonspeed: 1 },
      ],
    },
  };
  const calls = () => api.calculate.mock.calls.map(([payload]) => payload);

  beforeEach(() => {
    api.mode = "input";
    api.calculate.mockReset();
    api.rpc.mockReset();
    api.calculate.mockResolvedValue({ result: chartResult });
  });

  afterEach(() => {
    clearQizhengStorage();
  });

  function openAllProSettings() {
    fireEvent.click(screen.getByRole("radio", { name: "专业研盘" }));
    fireEvent.click(screen.getByRole("button", { name: "七政参数设置" }));
    fireEvent.click(screen.getByRole("tab", { name: "全部" }));
  }

  it("赤仪上升可取东点，黄仪仍取上升黄经，切换不重算星历", async () => {
    api.calculate.mockResolvedValue({ result: { chart: { ...chartResult.chart, displayCoord: "equatorial" } } });
    render(<QiZhengStudio chart={{ params: { ...basis, options: {} }, result: {} }} />);
    await screen.findByText("测试轮盘");
    expect(screen.getByLabelText("命度坐标")).toHaveTextContent("12");
    const before = calls().length;
    openAllProSettings();
    chooseSelectValue("上升取法", "classic");
    expect(screen.getByLabelText("命度坐标")).toHaveTextContent("35");
    expect(calls()).toHaveLength(before);
  });

  it("宿度制只发送适用的推变法、古宿岁差和回归锚点", async () => {
    render(<QiZhengStudio chart={{ params: basis, result: {} }} />);
    await screen.findByText("测试轮盘");
    openAllProSettings();
    expect(screen.getByRole("combobox", { name: "报时星" })).toBeDisabled();
    chooseSelectValue("宿度制", "6");
    chooseSelectValue("推变法", "huiyuan");
    chooseSelectValue("古宿岁差", "1");
    const natal = () => calls().filter((payload) => !payload.params.predictive).at(-1)?.params;
    await waitFor(() => expect(natal()).toMatchObject({ doubingSu28: 6, guolaoTuibianMethod: "huiyuan", guolaoGufaPrecess: 1 }));
    chooseSelectValue("宿度制", "8");
    expect(screen.queryByRole("combobox", { name: "推变法" })).toBeNull();
    chooseSelectValue("回归锚点", "chunfen");
    await waitFor(() => expect(natal()).toMatchObject({ doubingSu28: 8, guolaoEqTropicalAnchor: "chunfen" }));
    expect(natal()).not.toHaveProperty("guolaoTuibianMethod");
    expect(natal()).not.toHaveProperty("guolaoGufaPrecess");
  });

  it("流派套用原版的成组口径，调整关联选项后回到自定", async () => {
    render(<QiZhengStudio chart={{ params: { ...basis, options: {} }, result: {} }} />);
    await screen.findByText("测试轮盘");
    openAllProSettings();
    expect(screen.getByRole("combobox", { name: "流派预设" })).toHaveTextContent("自定");
    chooseSelectValue("流派预设", "guolao");
    expect(screen.getByRole("combobox", { name: "流派预设" })).toHaveTextContent("果老星宗");
    expect(screen.getByRole("combobox", { name: "行运法" })).toHaveTextContent("洞微大限");
    expect(screen.getByRole("combobox", { name: "命主取法" })).toHaveTextContent("贬宫主专度主");
    await waitFor(() => expect(calls().filter((payload) => !payload.params.predictive).at(-1)?.params)
      .toMatchObject({ guolaoLifeMode: "yumao", guolaoBodyMode: "taiyin", doubingSu28: 2, trueSolarTime: "true" }));
    chooseSelectValue("命主取法", "gong");
    expect(screen.getByRole("combobox", { name: "流派预设" })).toHaveTextContent("自定");
  });

  it("恒星岁差在恒星宿度制中可选并用于七政起盘", async () => {
    render(<QiZhengStudio chart={{ params: basis, result: {} }} />);
    await screen.findByText("测试轮盘");
    openAllProSettings();
    expect(screen.getByRole("combobox", { name: "恒星岁差" })).toHaveTextContent("郑式(默认)");
    expect(calls().find((payload) => !payload.params.predictive)?.params).not.toHaveProperty("siderealAyanamsa");
    chooseSelectOption("恒星岁差", "Raman");
    await waitFor(() => expect(calls().filter((payload) => !payload.params.predictive).at(-1)?.params.siderealAyanamsa).toBe("raman"));
    chooseSelectValue("宿度制", "2");
    expect(screen.queryByRole("combobox", { name: "恒星岁差" })).toBeNull();
    await waitFor(() => expect(calls().filter((payload) => !payload.params.predictive).at(-1)?.params).not.toHaveProperty("siderealAyanamsa"));
  });

  it("流年可输入完整日期与时分秒，重算使用选择的流年时刻", async () => {
    render(<QiZhengStudio chart={{ params: basis, result: {} }} />);
    await screen.findByText("测试轮盘");
    openAllProSettings();
    fireEvent.doubleClick(screen.getByRole("button", { name: "七政流年时间" }));
    fireEvent.change(screen.getByRole("textbox", { name: "七政流年快捷时间" }), { target: { value: "20240315090512" } });
    await waitFor(() => expect(calls().filter((payload) => payload.params.predictive).at(-1)?.params)
      .toMatchObject({ date: "2024-03-15", time: "09:05:12", zone: "+08:00" }));
    expect(screen.getByRole("button", { name: "七政流年时间" })).toHaveTextContent("2024-03-15 09:05:12");
    expect(calls().filter((payload) => !payload.params.predictive).at(-1)?.params).toMatchObject({ date: "1990-01-01", time: "12:00:00" });
  });

  it("出生时间弹层先暂存，确认后才更新父盘和果老盘", async () => {
    const recalculate = vi.fn();
    render(<QiZhengStudio chart={{ params: basis, result: {} }} onRecalculate={recalculate} />);
    await screen.findByText("测试轮盘");
    const before = calls().filter((payload) => !payload.params.predictive).length;
    openAllProSettings();
    fireEvent.click(screen.getByRole("button", { name: "七政时间" }));
    chooseSelectValue("分钟", "5");
    expect(recalculate).not.toHaveBeenCalled();
    expect(calls().filter((payload) => !payload.params.predictive)).toHaveLength(before);
    expect(screen.getByRole("button", { name: "七政时间" })).toHaveTextContent("1990-01-01 12:05:00");
    fireEvent.click(within(screen.getByLabelText("七政时间编辑器")).getByRole("button", { name: "确定" }));
    expect(recalculate).toHaveBeenCalledWith(expect.objectContaining({ date: "1990-01-01", time: "12:05:00", zone: "+08:00" }));
    await waitFor(() => expect(calls().filter((payload) => !payload.params.predictive).at(-1)?.params.time).toBe("12:05:00"));
  });

  it("流年时区独立于出生时区，编辑暂存并在确认后用于流年计算", async () => {
    render(<QiZhengStudio chart={{ params: basis, result: {} }} />);
    await screen.findByText("测试轮盘");
    openAllProSettings();
    fireEvent.doubleClick(screen.getByRole("button", { name: "七政流年时间" }));
    fireEvent.change(screen.getByRole("textbox", { name: "七政流年快捷时间" }), { target: { value: "20240315090512" } });
    await waitFor(() => expect(calls().filter((payload) => payload.params.predictive).at(-1)?.params.date).toBe("2024-03-15"));
    const before = calls().filter((payload) => payload.params.predictive).length;
    fireEvent.click(screen.getByRole("button", { name: "七政流年时间" }));
    chooseSelectOption("时区", "+02:00");
    expect(screen.getByRole("combobox", { name: "时区" })).toHaveTextContent("+02:00");
    expect(calls().filter((payload) => payload.params.predictive)).toHaveLength(before);
    fireEvent.click(within(screen.getByLabelText("七政流年时间编辑器")).getByRole("button", { name: "确定" }));
    await waitFor(() => expect(calls().filter((payload) => payload.params.predictive).at(-1)?.params)
      .toMatchObject({ date: "2024-03-15", time: "09:05:12", zone: "+02:00" }));
    expect(calls().filter((payload) => !payload.params.predictive).at(-1)?.params.zone).toBe("+08:00");
  });

  it("点击百六限龄取该年七月一日正午，保留流年时区", async () => {
    render(<QiZhengStudio chart={{ params: basis, result: {} }} />);
    await screen.findByText("测试轮盘");
    openAllProSettings();
    fireEvent.click(screen.getByRole("button", { name: "七政流年时间" }));
    chooseSelectOption("时区", "+02:00");
    fireEvent.click(within(screen.getByLabelText("七政流年时间编辑器")).getByRole("button", { name: "确定" }));
    await waitFor(() => expect(calls().filter((payload) => payload.params.predictive).at(-1)?.params.zone).toBe("+02:00"));
    fireEvent.click(screen.getByRole("button", { name: "关闭抽屉" }));
    fireEvent.click(screen.getByRole("button", { name: "测试百六限龄" }));
    await waitFor(() => expect(calls().filter((payload) => payload.params.predictive).at(-1)?.params)
      .toMatchObject({ date: "2005-07-01", time: "12:00:00", zone: "+02:00" }));
    fireEvent.click(screen.getByRole("button", { name: "七政参数设置" }));
    fireEvent.click(screen.getByRole("tab", { name: "全部" }));
    expect(screen.getByRole("button", { name: "七政流年时间" })).toHaveTextContent("2005-07-01 12:00:00");
  });
});

describe("七政移动端自然长卷与样式快切", () => {
  const chart = {
    kind: "qizhengkin",
    params: { chartStyle: "qizhengkin" },
    result: {
      qizheng: { chart: {}, planets: [], houses: [], shensha: {} },
      sections: [],
    },
  };

  function phone() {
    vi.stubGlobal("matchMedia", (query: string) => ({
      media: query,
      matches: query === "(max-width: 767px)",
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }));
  }

  beforeEach(() => {
    api.mode = "mobile";
    api.calculate.mockReset();
    api.rpc.mockReset();
    phone();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    clearQizhengStorage();
  });

  it("手机自然长卷呈现轮盘与判读舱，统一设置抽屉保留状态", () => {
    render(<QiZhengStudio chart={chart} result={chart.result} />);
    expect(screen.getByLabelText("七政轮盘")).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "放大星盘" }));
    expect(screen.getByText("110%")).toBeVisible();

    fireEvent.keyDown(screen.getByRole("tab", { name: "总览" }), { key: "ArrowRight" });
    expect(screen.getByRole("tab", { name: "星宿" })).toHaveAttribute("aria-selected", "true");

    fireEvent.click(screen.getByRole("button", { name: "七政参数设置" }));
    const drawer = screen.getByRole("dialog", { name: "七政参数设置抽屉" });
    const shensha = within(drawer).getByRole("combobox", { name: "神煞" });
    expect(shensha).toHaveTextContent("显示");
    chooseSelectValue("神煞", "off");
    expect(shensha).toHaveTextContent("隐藏");

    fireEvent.click(within(drawer).getByRole("button", { name: "关闭抽屉" }));
    expect(screen.queryByRole("dialog", { name: "七政参数设置抽屉" })).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "七政参数设置" }));
    const reopened = screen.getByRole("dialog", { name: "七政参数设置抽屉" });
    expect(within(reopened).getByRole("combobox", { name: "神煞" })).toHaveTextContent("隐藏");
  });

  it("外部设置入口在手机上打开同一个参数抽屉", () => {
    function Fixture() {
      const [open, setOpen] = useState(false);
      return (
        <>
          <button onClick={() => setOpen(true)}>外部设置</button>
          <QiZhengStudio chart={chart} result={chart.result} showMobileDrawer={open} setShowMobileDrawer={setOpen} />
        </>
      );
    }
    render(<Fixture />);
    fireEvent.click(screen.getByRole("button", { name: "外部设置" }));
    expect(screen.getAllByRole("dialog")).toHaveLength(1);
    const drawer = screen.getByRole("dialog", { name: "七政参数设置抽屉" });
    expect(drawer).toBeVisible();
    fireEvent.click(within(drawer).getByRole("button", { name: "关闭抽屉" }));
    expect(screen.queryByRole("dialog", { name: "七政参数设置抽屉" })).toBeNull();
  });

  it("手机果老圆盘支持圆盘与十一曜卡片列表双视图切换", async () => {
    vi.mocked(bridge.calculateChartNative).mockResolvedValue({
      result: guolaoFullFixture([
        { id: "Sun", label: "日", lon: 195.4, ra: 195.4, lonspeed: 0.98 },
        { id: "Moon", label: "月", lon: 48.6, ra: 48.6, lonspeed: 12.4 },
      ]),
    } as any);
    render(
      <QiZhengStudio
        chart={{
          kind: "qizhengkin",
          params: { date: "1990-01-01", time: "12:00:00", zone: "+08:00", latitude: 30, longitude: 120 },
        }}
      />,
    );
    await waitFor(() => expect(document.querySelector(".xuanyu-guolao-moira-wheel")).toBeTruthy());
    fireEvent.click(screen.getByRole("radio", { name: "列表" }));
    expect(screen.getByTestId("qizheng-mobile-cards")).toBeVisible();
    expect(screen.getByText("十一曜落宫与宿度速览")).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: /太阳/ }));
    expect(screen.getByTestId("qizheng-inspector-card")).toBeVisible();
    fireEvent.click(screen.getByRole("radio", { name: "圆盘" }));
    expect(document.querySelector(".xuanyu-guolao-moira-wheel")).toBeTruthy();
  });

  it("手机端全盘式支持盘式快切与自适应视图文案（经典方盘|列表、天星择日盘|动星表）", async () => {
    vi.mocked(bridge.calculateChartNative).mockResolvedValue({
      result: guolaoFullFixture([{ id: "Sun", label: "日", lon: 195.4, ra: 195.4, lonspeed: 0.98 }]),
    } as any);
    render(
      <QiZhengStudio
        chart={{
          kind: "qizhengkin",
          params: { date: "1990-01-01", time: "12:00:00", zone: "+08:00", latitude: 30, longitude: 120, chartStyle: "classic" },
        }}
      />,
    );
    await waitFor(() => expect(document.querySelector(".classic-square-board")).toBeTruthy());
    expect(screen.getByRole("combobox", { name: "星盘样式快切" })).toBeVisible();
    const mobileSwitch = screen.getByRole("radiogroup", { name: "七政移动视图" });
    expect(within(mobileSwitch).getByRole("radio", { name: "方盘" })).toBeVisible();
    expect(within(mobileSwitch).getByRole("radio", { name: "列表" })).toBeVisible();

    chooseSelectValue("星盘样式快切", "pick");
    await waitFor(() => expect(within(mobileSwitch).getByRole("radio", { name: "择日盘" })).toBeVisible());
    fireEvent.click(within(mobileSwitch).getByRole("radio", { name: "动星表" }));
    expect(screen.getByTestId("qizheng-mobile-pick-stage")).toBeVisible();
  });
});
