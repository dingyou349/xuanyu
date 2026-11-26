import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { collectMountedAiSnapshots, __resetAiSnapshots } from "../src/ai/snapshotRegistry";
import { ZiweiZeriPanel } from "../src/renderers/zeri/ZiweiZeriPanel";
import { LiurengZeriPanel } from "../src/renderers/zeri/LiurengZeriPanel";
import { SanshiZeriPanel } from "../src/renderers/zeri/SanshiZeriPanel";
import { QizhengZeriPanel } from "../src/renderers/zeri/QizhengZeriPanel";
import { IndiaZeriPanel } from "../src/renderers/zeri/IndiaZeriPanel";
import * as ZWSE from "../src/platform/zeri/ziweiZeriScanEngine.js";
import * as LRSE from "../src/platform/zeri/liurengZeriScanEngine.js";
import * as SSSE from "../src/platform/zeri/sanshiZeriScanEngine.js";
import * as QMSE from "../src/platform/zeri/qimenScanEngine.js";
import { isTauri, invokeUniversalBackendRpc } from "../src/platform/tauriBridge";
import { publicApi } from "../src/api";

vi.mock("../src/platform/tauriBridge", () => ({
  isTauri: vi.fn(),
  invokeUniversalBackendRpc: vi.fn(),
}));
vi.mock("../src/api", () => ({ publicApi: vi.fn() }));

/**
 * 第二批五个择日分册面板（紫微/六壬/三式/七政/印度）：
 *  · 紫微/六壬/三式：真实值来自 platform/zeri 逐字随包本地引擎（本测试用同函数现算对拍）；
 *  · 七政：原生 Swiss 星历经 universal_backend_rpc qizheng/election/{explain-at,scan-partial}
 *    （mock 桥验证「送真参 → 展示真值」；未连接原生/缺经纬度/缺时刻一律 fail-closed）；
 *  · 印度：显示盘=原生 Rust india/chart（五支/须臾）；命中扫描=indiaelectionscan 原生移植
 *    （mock 桥验证「送真参 → 展示真区间」；失败/缺经纬度仍 fail-closed）；
 *  · AI 快照 id `zeri.scan`：只有面板拿到真实结果才注册（builder 无结果返回空）。
 */

beforeEach(() => {
  __resetAiSnapshots();
  vi.resetAllMocks();
});

const DT = { dateStr: "2026-10-17", timeStr: "09:20", zone: "+08:00" };

const ZHI12 = ["子", "丑", "寅", "卯", "辰", "巳", "午", "未", "申", "酉", "戌", "亥"];

describe("紫微择日面板", () => {
  it("真实值：命宫/五行局/生年四化/十二宫来自 computeZiweiScanPan 现算值；快照 id=zeri.scan", () => {
    const expected: any = ZWSE.computeZiweiScanPan(
      { zone: "+08:00", ad: 1 },
      { timeAlg: 1, yearBoundary: "lunar_1_1", lateZi: "zi_chu", gender: 1 },
      "2026-10-17",
      "09:20:00",
    );
    expect(expected).toBeTruthy();
    const view = render(<ZiweiZeriPanel {...DT} />);
    const text = view.container.textContent || "";
    expect(text).toContain(expected.wuxingJuText);
    expect(text).toContain(`命宫${ZHI12[expected.lifeHouseIndex]}`);
    expect(text).toContain(expected.lifeMaster);
    expect(text).toContain(expected.birthSihua.禄);
    expect(text).toContain(expected.birthSihua.忌);
    const dayGz = expected.fourColumns.day.ganzi || expected.fourColumns.day.ganZhi;
    expect(text).toContain(dayGz);
    const lifeHouse = expected.houses[expected.lifeHouseIndex];
    expect(text).toContain(lifeHouse.ganzi);
    expect(text).toContain((lifeHouse.starsMain || []).map((s: any) => s.name).join(""));

    const snaps = collectMountedAiSnapshots();
    expect(snaps).toHaveLength(1);
    expect(snaps[0].id).toBe("zeri.scan");
    expect(snaps[0].title).toContain("紫微");
    expect(snaps[0].text).toContain(expected.wuxingJuText);
    expect(snaps[0].text).toContain(expected.birthSihua.禄);
  });

  it("缺 dateStr/timeStr：显式未取数且不注册快照", () => {
    const view = render(<ZiweiZeriPanel />);
    expect(view.container.textContent).toContain("未取数");
    expect(view.container.textContent).toContain("缺 dateStr/timeStr");
    expect(collectMountedAiSnapshots()).toHaveLength(0);
  });
});

describe("六壬择日面板", () => {
  it("真实值：课名/三传/四柱/月将来自 computeLiurengScanPan 现算值；快照 id=zeri.scan", () => {
    const expected: any = LRSE.computeLiurengScanPan(
      { zone: "+08:00", ad: 1 },
      { guirengType: 2, yueMode: "zhongqi", yinyangSystem: "danmu", after23NewDay: 1, lateZiHourUseNextDay: 1 },
      "2026-10-17",
      "09:20:00",
    );
    expect(expected).toBeTruthy();
    const view = render(<LiurengZeriPanel {...DT} />);
    const text = view.container.textContent || "";
    expect(text).toContain(expected.sanChuan.name);
    expect(text).toContain(expected.sanChuan.cuang.join("→"));
    const dayGz = expected.fourColumns.day.ganzi || expected.fourColumns.day.ganZhi;
    expect(text).toContain(dayGz);
    expect(text).toContain(expected.yue);
    const snaps = collectMountedAiSnapshots();
    expect(snaps).toHaveLength(1);
    expect(snaps[0].id).toBe("zeri.scan");
    expect(snaps[0].title).toContain("六壬");
    expect(snaps[0].text).toContain(expected.sanChuan.name);
    expect(snaps[0].text).toContain(expected.sanChuan.cuang.join("→"));
  });

  it("缺 dateStr/timeStr：显式未取数且不注册快照", () => {
    const view = render(<LiurengZeriPanel />);
    expect(view.container.textContent).toContain("未取数");
    expect(view.container.textContent).toContain("缺 dateStr/timeStr");
    expect(collectMountedAiSnapshots()).toHaveLength(0);
  });
});

describe("三式择日面板", () => {
  it("真实值：三家盘面（六壬课/奇门局/太乙局）来自 computeSanshiScanPan 现算值；快照 id=zeri.scan", () => {
    const seeds = QMSE.buildQimenScanSeeds(2026, 2026, "+08:00");
    const expected: any = SSSE.computeSanshiScanPan(
      { seeds, natal: null },
      { zone: "+08:00", ad: 1 },
      {
        guirengType: 2, yueMode: "zhongqi", taiyiAccum: 0,
        paiPanType: 3, qijuMethod: "zhirun", school: "转盘",
        timeAlg: 1, after23NewDay: 1, lateZiHourUseNextDay: 1,
      },
      "2026-10-17",
      "09:20:00",
    );
    expect(expected).toBeTruthy();
    expect(expected.qimen && expected.taiyi && expected.liureng).toBeTruthy();
    const view = render(<SanshiZeriPanel {...DT} />);
    const text = view.container.textContent || "";
    expect(text).toContain(expected.qimen.juText);
    expect(text).toContain(expected.taiyi.kook.text);
    expect(text).toContain(expected.liureng.sanChuan.name);
    expect(text).toContain(expected.liureng.sanChuan.cuang.join("→"));
    const snaps = collectMountedAiSnapshots();
    expect(snaps).toHaveLength(1);
    expect(snaps[0].id).toBe("zeri.scan");
    expect(snaps[0].title).toContain("三式");
    expect(snaps[0].text).toContain(expected.qimen.juText);
    expect(snaps[0].text).toContain(expected.taiyi.kook.text);
  });

  it("缺 dateStr/timeStr：显式未取数且不注册快照", () => {
    const view = render(<SanshiZeriPanel />);
    expect(view.container.textContent).toContain("未取数");
    expect(view.container.textContent).toContain("缺 dateStr/timeStr");
    expect(collectMountedAiSnapshots()).toHaveLength(0);
  });
});

describe("七政择日面板（原生 Swiss 星历链路）", () => {
  const chartWithGeo = { params: { latitude: 39.9, longitude: 116.4 } } as any;

  it("逐叶判读：送真参（jd/经纬/时区/宿制/原版编译条件树）到 explain-at，展示原生逐叶实值并注册快照", async () => {
    vi.mocked(isTauri).mockReturnValue(true);
    vi.mocked(invokeUniversalBackendRpc).mockResolvedValue({
      ResultCode: 0,
      completeQizhengElectionScanAvailable: false,
      Result: {
        tree: { kind: "leaf", type: "body_in_gong", pass: true, actual: "月:午宫·角宿·速+0.500" },
        stats: { leafCount: 1, evalPoints: 1, suMode: 2 },
        scope: "native-real-Swiss-explain-original-source-60s-window",
      },
    } as any);
    const view = render(<QizhengZeriPanel {...DT} chart={chartWithGeo} />);
    fireEvent.click(screen.getByText("逐叶判读"));
    await waitFor(() => expect(invokeUniversalBackendRpc).toHaveBeenCalledTimes(1));
    const zoneMinutes = 8 * 60;
    const expectedJd = (Date.UTC(2026, 9, 17, 9, 20) - zoneMinutes * 60000) / 86400000 + 2440587.5;
    expect(invokeUniversalBackendRpc).toHaveBeenCalledWith("qizheng/election/explain-at", expect.objectContaining({
      jd: expectedJd,
      gpsLat: 39.9,
      gpsLon: 116.4,
      zone: "+08:00",
      su28Mode: 2,
      conditions: { type: "body_in_gong", params: { body: "月", values: ["午"] } },
    }));
    await waitFor(() => expect(view.container.textContent).toContain("月:午宫·角宿·速+0.500"));
    expect(view.container.textContent).toContain("命中");
    const snaps = collectMountedAiSnapshots();
    expect(snaps).toHaveLength(1);
    expect(snaps[0].id).toBe("zeri.scan");
    expect(snaps[0].title).toContain("七政");
    expect(snaps[0].text).toContain("月:午宫·角宿·速+0.500");
  });

  it("区间扫描：送 startJd/endJd 到 scan-partial，展示原生命中窗与候选时刻", async () => {
    vi.mocked(isTauri).mockReturnValue(true);
    vi.mocked(invokeUniversalBackendRpc).mockResolvedValue({
      ResultCode: 0,
      completeQizhengElectionScanAvailable: false,
      Result: {
        intervals: [[2461300.1, 2461300.2]],
        minuteRows: [{ start: "2026-10-17 09:21", end: "2026-10-18 09:20", pick: "2026-10-17 09:22" }],
        truncated: false,
        stats: { evalPoints: 44, leafCount: 1, suMode: 2 },
      },
    } as any);
    const view = render(<QizhengZeriPanel {...DT} chart={chartWithGeo} />);
    fireEvent.change(screen.getByLabelText("七政扫描结束日期"), { target: { value: "2026-10-18" } });
    fireEvent.change(screen.getByLabelText("七政扫描结束时刻"), { target: { value: "09:20" } });
    fireEvent.click(screen.getByText("区间扫描"));
    await waitFor(() => expect(invokeUniversalBackendRpc).toHaveBeenCalledTimes(1));
    const zoneMinutes = 8 * 60;
    const startJd = (Date.UTC(2026, 9, 17, 9, 20) - zoneMinutes * 60000) / 86400000 + 2440587.5;
    const endJd = (Date.UTC(2026, 9, 18, 9, 20) - zoneMinutes * 60000) / 86400000 + 2440587.5;
    expect(invokeUniversalBackendRpc).toHaveBeenCalledWith("qizheng/election/scan-partial", expect.objectContaining({
      startJd,
      endJd,
      gpsLat: 39.9,
      gpsLon: 116.4,
      zone: "+08:00",
      su28Mode: 2,
      conditions: { type: "body_in_gong", params: { body: "月", values: ["午"] } },
    }));
    await waitFor(() => expect(view.container.textContent).toContain("2026-10-17 09:21"));
    expect(view.container.textContent).toContain("候选时刻 2026-10-17 09:22");
    const snaps = collectMountedAiSnapshots();
    expect(snaps).toHaveLength(1);
    expect(snaps[0].text).toContain("2026-10-17 09:21");
  });

  it("网页端（非 Tauri）同样发起 qizheng/election/explain-at 真算；失败如实上屏且不注册快照", async () => {
    vi.mocked(isTauri).mockReturnValue(false);
    vi.mocked(invokeUniversalBackendRpc).mockRejectedValue(new Error("无法连接服务，请检查网络后重试"));
    const view = render(<QizhengZeriPanel {...DT} chart={chartWithGeo} />);
    expect(view.container.textContent).toContain("explain-at");
    fireEvent.click(screen.getByText("逐叶判读"));
    await waitFor(() => expect(view.container.textContent).toContain("无法连接服务"));
    expect(invokeUniversalBackendRpc).toHaveBeenCalled();
    expect(collectMountedAiSnapshots()).toHaveLength(0);
  });

  it("实算后改动输入：旧结果显示「上一次实算」警示（原版 resultsStale 同律），快照带警示行", async () => {
    vi.mocked(isTauri).mockReturnValue(true);
    vi.mocked(invokeUniversalBackendRpc).mockResolvedValue({
      ResultCode: 0,
      completeQizhengElectionScanAvailable: false,
      Result: { tree: { kind: "leaf", type: "body_in_gong", pass: true, actual: "月:午宫·角宿·速+0.500" }, stats: { leafCount: 1, evalPoints: 1, suMode: 2 } },
    } as any);
    const view = render(<QizhengZeriPanel {...DT} chart={chartWithGeo} />);
    fireEvent.click(screen.getByText("逐叶判读"));
    await waitFor(() => expect(view.container.textContent).toContain("月:午宫·角宿·速+0.500"));
    expect(view.container.textContent).not.toContain("上一次实算");
    // 改宿制 → 结果相对输入过期
    fireEvent.click(screen.getByText("宿制·回归今宿"));
    const suMode = await screen.findByRole("option", { name: "宿制·开禧古制" });
    fireEvent.pointerDown(suMode, { pointerType: "mouse" });
    fireEvent.click(suMode);
    expect(view.container.textContent).toContain("上一次实算");
    const snaps = collectMountedAiSnapshots();
    expect(snaps).toHaveLength(1);
    expect(snaps[0].text).toContain("当前输入已更改");
  });

  it("缺经纬度：显式未取数（需实测经纬度），点击不发起请求", () => {
    vi.mocked(isTauri).mockReturnValue(true);
    const view = render(<QizhengZeriPanel {...DT} />);
    expect(view.container.textContent).toContain("未取数");
    expect(view.container.textContent).toContain("实测经纬度");
    fireEvent.click(screen.getByText("逐叶判读"));
    expect(invokeUniversalBackendRpc).not.toHaveBeenCalled();
    expect(collectMountedAiSnapshots()).toHaveLength(0);
  });

  it("缺 dateStr/timeStr：显式未取数；原生返回错误如实上屏且不注册快照", async () => {
    vi.mocked(isTauri).mockReturnValue(true);
    const bare = render(<QizhengZeriPanel chart={chartWithGeo} />);
    expect(bare.container.textContent).toContain("未取数");
    expect(bare.container.textContent).toContain("缺 dateStr/timeStr");
    bare.unmount();

    vi.mocked(invokeUniversalBackendRpc).mockRejectedValue(new Error("Swiss scan requires valid JD within original 93 days"));
    const view = render(<QizhengZeriPanel {...DT} chart={chartWithGeo} />);
    fireEvent.click(screen.getByText("逐叶判读"));
    await waitFor(() => expect(view.container.textContent).toContain("Swiss scan requires valid JD"));
    expect(collectMountedAiSnapshots()).toHaveLength(0);
  });
});

describe("印度择日面板", () => {
  const chartWithGeo = { params: { latitude: 39.9, longitude: 116.4 } } as any;
  const panchangaReply = {
    result: {
      jyotish: {
        panchanga: {
          vara: { index: 6, name: "Saturday", label: "星期六", lord: { id: "Saturn", label: "土星" } },
          tithi: { index: 23, name: "Ashtami", paksha: "Krishna", angle: 264.5, progress: 0.37 },
          nakshatra: { index: 5, name: "Mrigashira", label: "觜宿", lord: "Mars", pada: 2 },
          yoga: { index: 22, name: "Sadhya", progress: 0.5 },
          karana: { index: 45, name: "Bava" },
          sunrise: "2026-10-17 06:23",
        },
        muhurta: {
          sunrise: "2026-10-17 06:23", sunset: "2026-10-17 17:31",
          birthMuhurta: { index: 5, name: "Rudra", nameEn: "Rudra", lord: "Rudra", nature: "inauspicious", period: "day", isAbhijit: false },
          panchaka: { remainder: 6, isPanchaka: true, type: "Chora", typeLabel: "盗忌", note: "…" },
          abhijit: { muhurtaIndex: 8, auspicious: true, note: "第 8 昼须臾…" },
        },
      },
    },
  };

  it("按时刻排盘：送 date/time/zone/经纬/岁差制到原生 india/chart，展示真实五支与须臾并注册快照", async () => {
    vi.mocked(publicApi).mockResolvedValue(panchangaReply as any);
    const view = render(<IndiaZeriPanel {...DT} chart={chartWithGeo} />);
    fireEvent.click(screen.getByText("按时刻排盘（原生 india/chart）"));
    await waitFor(() => expect(publicApi).toHaveBeenCalledTimes(1));
    expect(publicApi).toHaveBeenCalledWith("/charts/calculate", "POST", expect.objectContaining({
      kind: "india",
      params: expect.objectContaining({
        date: "2026-10-17", time: "09:20:00", zone: "+08:00",
        latitude: 39.9, longitude: 116.4, lat: 39.9, lon: 116.4,
        indiaAyanamsa: "lahiri", nodeType: "mean",
      }),
    }));
    await waitFor(() => expect(view.container.textContent).toContain("Ashtami"));
    const text = view.container.textContent || "";
    expect(text).toContain("Krishna");
    expect(text).toContain("Mrigashira");
    expect(text).toContain("星期六");
    expect(text).toContain("Sadhya");
    expect(text).toContain("Bava");
    expect(text).toContain("Rudra");
    expect(text).toContain("盗忌");
    const snaps = collectMountedAiSnapshots();
    expect(snaps).toHaveLength(1);
    expect(snaps[0].id).toBe("zeri.scan");
    expect(snaps[0].title).toContain("印度");
    expect(snaps[0].text).toContain("Ashtami");
    expect(snaps[0].text).toContain("Rudra");
  });

  it("实算后改动输入：旧盘显示「上一次实算」警示（原版 resultsStale 同律）", async () => {
    vi.mocked(publicApi).mockResolvedValue(panchangaReply as any);
    const view = render(<IndiaZeriPanel {...DT} chart={chartWithGeo} />);
    fireEvent.click(screen.getByText("按时刻排盘（原生 india/chart）"));
    await waitFor(() => expect(view.container.textContent).toContain("Ashtami"));
    expect(view.container.textContent).not.toContain("上一次实算");
    // 改岁差制 → 旧盘相对输入过期
    fireEvent.click(screen.getByText("岁差制·Lahiri"));
    const ayanamsa = await screen.findByRole("option", { name: "岁差制·Raman" });
    fireEvent.pointerDown(ayanamsa, { pointerType: "mouse" });
    fireEvent.click(ayanamsa);
    expect(view.container.textContent).toContain("上一次实算");
    const snaps = collectMountedAiSnapshots();
    expect(snaps).toHaveLength(1);
    expect(snaps[0].text).toContain("上一次实算");
  });

  it("命中时段扫描走 indiaelectionscan 原生端点并展示真实区间", async () => {
    vi.mocked(invokeUniversalBackendRpc).mockResolvedValue({
      ResultCode: 0,
      completeIndiaElectionScanAvailable: false,
      Result: {
        intervals: [{ start: "2026-10-17 09:21", end: "2026-10-17 10:08", pick: "2026-10-17 09:30" }],
        truncated: false,
        stats: { evalPoints: 48, ayanamsa: "lahiri" },
      },
    } as any);
    vi.mocked(publicApi).mockResolvedValue(panchangaReply as any);
    const view = render(<IndiaZeriPanel {...DT} chart={chartWithGeo} />);
    fireEvent.click(screen.getByText("按时刻排盘（原生 india/chart）"));
    await waitFor(() => expect(view.container.textContent).toContain("Ashtami"));
    expect(view.container.textContent).toContain("扫描命中时段（原生 Muhurta）");
    fireEvent.click(screen.getByText("扫描命中时段（原生 Muhurta）"));
    await waitFor(() => expect(view.container.textContent).toContain("2026-10-17 10:08"));
    expect(view.container.textContent).toContain("2026-10-17 09:30");
    expect(invokeUniversalBackendRpc).toHaveBeenCalledWith(
      "indiaelectionscan/scan",
      expect.objectContaining({ startDate: "2026-10-17", endDate: "2026-11-16", gpsLat: 39.9, gpsLon: 116.4 }),
    );
    await waitFor(() => expect(collectMountedAiSnapshots()).toHaveLength(1));
  });

  it("缺经纬度：显式未取数，点击不发起请求、不注册快照", () => {
    const view = render(<IndiaZeriPanel {...DT} />);
    expect(view.container.textContent).toContain("未取数");
    expect(view.container.textContent).toContain("实测经纬度");
    fireEvent.click(screen.getByText("按时刻排盘（原生 india/chart）"));
    expect(publicApi).not.toHaveBeenCalled();
    expect(collectMountedAiSnapshots()).toHaveLength(0);
  });

  it("缺 dateStr/timeStr：显式未取数；原生链路报错如实上屏且不注册快照", async () => {
    const bare = render(<IndiaZeriPanel chart={chartWithGeo} />);
    expect(bare.container.textContent).toContain("未取数");
    expect(bare.container.textContent).toContain("缺 dateStr/timeStr");
    bare.unmount();

    vi.mocked(publicApi).mockRejectedValue(new Error("印度占星已由原生 Rust 实现，离线近似一律拒绝"));
    const view = render(<IndiaZeriPanel {...DT} chart={chartWithGeo} />);
    fireEvent.click(screen.getByText("按时刻排盘（原生 india/chart）"));
    await waitFor(() => expect(view.container.textContent).toContain("离线近似一律拒绝"));
    expect(collectMountedAiSnapshots()).toHaveLength(0);
  });

  it("返回结构不含 jyotish.panchanga：显式未取数（不以示例值顶替）且不注册快照", async () => {
    vi.mocked(publicApi).mockResolvedValue({ result: { chart: { objects: [] } } } as any);
    const view = render(<IndiaZeriPanel {...DT} chart={chartWithGeo} />);
    fireEvent.click(screen.getByText("按时刻排盘（原生 india/chart）"));
    await waitFor(() => expect(view.container.textContent).toContain("jyotish.panchanga"));
    expect(view.container.textContent).toContain("未取数");
    expect(collectMountedAiSnapshots()).toHaveLength(0);
  });
});

