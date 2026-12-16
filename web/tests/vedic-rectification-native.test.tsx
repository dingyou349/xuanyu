import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { VedicRectificationRulesPanel } from "../src/renderers/vedic/VedicRectificationRulesPanel";
import { VedicRectificationScanPanel } from "../src/renderers/vedic/VedicRectificationScanPanel";
import { invokeUniversalBackendRpc } from "../src/platform/tauriBridge";

vi.mock("../src/platform/tauriBridge", () => ({
  invokeUniversalBackendRpc: vi.fn(),
}));

describe("原生印度出生时间校正判据（非完整扫描器）", () => {
  beforeEach(() => { vi.mocked(invokeUniversalBackendRpc).mockReset(); });
  const fill = (el: string, value: string) => fireEvent.change(screen.getByLabelText(el), { target: { value } });
  const run = () => fireEvent.click(screen.getByRole("button", { name: "计算校时判据" }));
  const mode = (k: string) => fill("校时判据模式", k);

  it("实际向 Rust 传跨 360° 的上升采样和秒数，显示建议步长", async () => {
    vi.mocked(invokeUniversalBackendRpc).mockResolvedValue({
      ResultCode: 0, completeRectificationAvailable: false,
      Result: { maxLagnaDeltaDeg: 1.2, narrowestSubDeg: 0.6667, adequate: false, stepSeconds: 120, suggestedStepSeconds: 66 },
    });
    render(<VedicRectificationRulesPanel />);
    fill("上升黄经序列", "359.5,0.7,1.9");
    fill("采样间隔秒", "120");
    run();
    const output = await screen.findByLabelText("校时判据结果");
    expect(output.textContent).toContain("可能跳过 KP 子主区间");
    expect(output.textContent).toContain("66 秒");
    expect(invokeUniversalBackendRpc).toHaveBeenCalledWith("india/rectification/rule", expect.objectContaining({
      method: "resolution_diagnostics", lagnaLons: [359.5, 0.7, 1.9], stepSeconds: 120,
      params: expect.objectContaining({ method: "resolution_diagnostics", lagnaLons: [359.5, 0.7, 1.9], stepSeconds: 120 }),
    }));
  });

  it("Pranapada 第三宫中性不是吉或疑，null 月亮不假设位置", async () => {
    vi.mocked(invokeUniversalBackendRpc).mockResolvedValue({
      ResultCode: 0, completeRectificationAvailable: false,
      Result: { overall: "neutral", score: 0, fromLagna: { ref: "lagna", house: 3, verdict: "neutral" }, fromMoon: { ref: "moon", house: null, verdict: "unknown" }, neutralNote: "第 3 宫" },
    });
    render(<VedicRectificationRulesPanel />);
    mode("pranapada_verdict");
    fill("Pranapada 黄经", "60");
    fill("Pranapada 参考上升", "0");
    run();
    expect((await screen.findByLabelText("校时判据结果")).textContent).toContain("综合：neutral");
    expect(invokeUniversalBackendRpc).toHaveBeenCalledWith("india/rectification/rule", expect.objectContaining({
      method: "pranapada_verdict", pp: 60, lagna: 0, moon: null,
      params: expect.objectContaining({ method: "pranapada_verdict", pp: 60, lagna: 0, moon: null }),
    }));
  });

  it("候选 KP RP 自动自指剔除，变更原始判据清理旧报告", async () => {
    vi.mocked(invokeUniversalBackendRpc).mockResolvedValue({
      ResultCode: 0, completeRectificationAvailable: false,
      Result: { rpSource: "candidate", rpCompared: ["Rahu"], rpSelfExcluded: ["Mars"], hits: {}, score: 0, maxScore: 6 },
    });
    render(<VedicRectificationRulesPanel />);
    mode("rp_hit_score");
    fill("RP signLord", "Mars");
    fill("RP starLord", "Venus");
    fill("RP subLord", "Saturn");
    fill("RP 参照主星", "Mars,Rahu");
    fill("RP 来源", "candidate");
    run();
    expect((await screen.findByLabelText("校时判据结果")).textContent).toContain("评分：0 / 6");
    expect(invokeUniversalBackendRpc).toHaveBeenCalledWith("india/rectification/rule", expect.objectContaining({
      method: "rp_hit_score", rpSource: "candidate",
      candidateLords: { signLord: "Mars", starLord: "Venus", subLord: "Saturn" }, rpSet: ["Mars", "Rahu"],
      params: expect.objectContaining({ method: "rp_hit_score", rpSource: "candidate", candidateLords: { signLord: "Mars", starLord: "Venus", subLord: "Saturn" }, rpSet: ["Mars", "Rahu"] }),
    }));
    fill("RP 参照主星", "Mars,Venus");
    expect(screen.queryByLabelText("校时判据结果")).toBeNull();
  });

  it("Ishta 日出前分钟必按原版数算，不使用静态示例", async () => {
    vi.mocked(invokeUniversalBackendRpc).mockResolvedValue({
      ResultCode: 0, completeRectificationAvailable: false,
      Result: { totalMinutes: -25, ghati: -1, pala: -2.5, beforeSunrise: true },
    });
    render(<VedicRectificationRulesPanel />);
    mode("ishta_kaal");
    fill("日出分钟距", "-25");
    run();
    expect((await screen.findByLabelText("校时判据结果")).textContent).toContain("日出之前");
    expect(invokeUniversalBackendRpc).toHaveBeenCalledWith("india/rectification/rule", expect.objectContaining({
      method: "ishta_kaal", minutes: -25, params: expect.objectContaining({ method: "ishta_kaal", minutes: -25 }),
    }));
  });

  it("网页本地服务不可达或响应伪造完成不得显示校时成功", async () => {
    vi.mocked(invokeUniversalBackendRpc).mockRejectedValue(new Error("[TauriBridge] 本地预测服务不可达（india/rectification/rule）：Failed to fetch"));
    render(<VedicRectificationRulesPanel />);
    fill("上升黄经序列", "359,1");
    run();
    expect((await screen.findByRole("alert")).textContent).toContain("本地预测服务不可达");
    expect(invokeUniversalBackendRpc).toHaveBeenCalledWith("india/rectification/rule", expect.objectContaining({ method: "resolution_diagnostics" }));
  });

  it("关键算法响应缺字段必须拒绝显示完整判据", async () => {
    vi.mocked(invokeUniversalBackendRpc).mockResolvedValue({
      ResultCode: 0, completeRectificationAvailable: true,
      Result: { adequate: true, maxLagnaDeltaDeg: 0.2, suggestedStepSeconds: 60 },
    });
    render(<VedicRectificationRulesPanel />);
    fill("上升黄经序列", "0,0.5");
    run();
    await waitFor(() => expect(screen.getByRole("alert").textContent).toContain("校时判据计算结果不完整"));
    expect(screen.queryByLabelText("校时判据结果")).toBeNull();
  });
});

describe("真实瑞士星历出生时间扫描的移动端消费", () => {
  const fields = { date: "1987/9/4", time: "23:48:51", latitude: 19.076, longitude: 72.8777, indiaAyanamsa: "lahiri", hsys: 0 };
  const chartParams = { zone: "+05:30" };
  const candidate = {
    offsetSeconds: 0, time: "23:48:51", ascLon: 46.88, moonLon: 299.97, cuspMode: "placidus",
    lagnaSignLord: "Venus", lagnaStarLord: "Moon", lagnaSubLord: "Saturn",
    rp: { score: 6 }, pranapada: { overall: "neutral" }, events: [], score: { total: 12, parts: { pranapada: 0, rp: 6, events: 0 } },
  };
  const source = {
    available: true, anchorTime: "1987-09-04 23:48:51", windowMinutes: 1, stepSeconds: 60, candidates: 1, rpSource: "anchor",
    vara: { civil: "Venus", sunrise: "Venus" }, anchorRp: { set: ["Venus", "Moon"] }, criteriaActive: ["rp", "pranapada", "boundary"],
    resolution: { adequate: true, maxLagnaDeltaDeg: 0.2, suggestedStepSeconds: 60 },
    runs: { lagnaSubLord: [{ value: "Saturn", fromTime: "23:48:51", toTime: "23:48:51", count: 1 }] },
    top: [candidate], samples: [candidate], disclaimer: "半自动校时", elapsedMs: 1.7,
  };
  beforeEach(() => { vi.mocked(invokeUniversalBackendRpc).mockReset(); });
  const fill = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
  const clickScan = () => fireEvent.click(screen.getByRole("button", { name: "执行出生时间校正扫描" }));

  it("真实出生日期经纬时区、窗口/步长、KP 模式和 Top-K 传给 Rust", async () => {
    vi.mocked(invokeUniversalBackendRpc).mockResolvedValue({ ResultCode: 0, Result: source, completeRectificationAvailable: true });
    render(<VedicRectificationScanPanel fields={fields} chartParams={chartParams} />);
    fill("校时扫描窗口", "1");
    fill("校时扫描步长", "60");
    fill("校时 Top-K", "1");
    clickScan();
    const result = await screen.findByLabelText("出生时间校正扫描结果");
    expect(result.textContent).toContain("23:48:51");
    expect(result.textContent).toContain("KP 子主步长充分");
    expect(result.textContent).toContain("总分 12");
    expect(result.textContent).toContain("Saturn");
    expect(invokeUniversalBackendRpc).toHaveBeenCalledWith("india/rectification/scan", expect.objectContaining({
      date: "1987/9/4", time: "23:48:51", lat: 19.076, lon: 72.8777, zone: "+05:30", indiaAyanamsa: "lahiri",
      indiaHsys: 0, rectifyWindowMinutes: 1, rectifyStepSeconds: 60, rectifyTopK: 1, rectifyRpSource: "anchor", rectifyEvents: [],
    }));
  });

  it("历史事件和自定义 RP 组合真实透传，同时保留事件宫位", async () => {
    vi.mocked(invokeUniversalBackendRpc).mockResolvedValue({
      ResultCode: 0, Result: { ...source, rpSource: "custom", criteriaActive: [...source.criteriaActive, "events"] }, completeRectificationAvailable: true,
    });
    render(<VedicRectificationScanPanel fields={fields} chartParams={chartParams} />);
    fill("校时 RP 来源", "custom");
    fill("校时自定义 RP", "Moon,Mars");
    fireEvent.click(screen.getByRole("button", { name: "添加历史事件" }));
    fill("校时事件1类型", "custom");
    fill("校时事件1日期", "2010-08-09");
    fill("校时事件1宫位", "2,6,11");
    clickScan();
    await screen.findByLabelText("出生时间校正扫描结果");
    expect(invokeUniversalBackendRpc).toHaveBeenCalledWith("india/rectification/scan", expect.objectContaining({
      rectifyRpSource: "custom", rectifyCustomRp: "Moon,Mars", rectifyEvents: [{ kind: "custom", date: "2010-08-09", houses: [2, 6, 11] }],
    }));
  });

  it("更改扫描参数后抹除旧排名证据，不复用上次结果", async () => {
    vi.mocked(invokeUniversalBackendRpc).mockResolvedValue({ ResultCode: 0, Result: source, completeRectificationAvailable: true });
    render(<VedicRectificationScanPanel fields={fields} chartParams={chartParams} />);
    clickScan();
    await screen.findByLabelText("出生时间校正扫描结果");
    fill("校时扫描步长", "30");
    expect(screen.queryByLabelText("出生时间校正扫描结果")).toBeNull();
  });

  it("网页本地服务不可达时拒绝渲染伪造静态结果", async () => {
    vi.mocked(invokeUniversalBackendRpc).mockRejectedValue(new Error("[TauriBridge] 本地预测服务不可达（india/rectification/scan）：Failed to fetch"));
    render(<VedicRectificationScanPanel fields={fields} chartParams={chartParams} />);
    clickScan();
    expect((await screen.findByRole("alert")).textContent).toContain("本地预测服务不可达");
    expect(invokeUniversalBackendRpc).toHaveBeenCalledWith("india/rectification/scan", expect.any(Object));
  });

  it("缺任一候选依据时失败关闭，不把模型占位输出当成完整扫描", async () => {
    vi.mocked(invokeUniversalBackendRpc).mockResolvedValue({
      ResultCode: 0, Result: { ...source, top: [{ time: "23:48:51", score: { total: 1 } }] }, completeRectificationAvailable: true,
    });
    render(<VedicRectificationScanPanel fields={fields} chartParams={chartParams} />);
    clickScan();
    await waitFor(() => expect(screen.getByRole("alert").textContent).toContain("校时扫描未返回完整候选数据"));
    expect(screen.queryByLabelText("出生时间校正扫描结果")).toBeNull();
  });

  it("非法窗口与缺历史日期时不能提交", () => {
    render(<VedicRectificationScanPanel fields={fields} chartParams={chartParams} />);
    fill("校时扫描窗口", "241");
    expect(screen.getByRole("button", { name: "执行出生时间校正扫描" })).toHaveProperty("disabled", true);
    fill("校时扫描窗口", "10");
    fireEvent.click(screen.getByRole("button", { name: "添加历史事件" }));
    expect(screen.getByRole("button", { name: "执行出生时间校正扫描" })).toHaveProperty("disabled", true);
  });
});
