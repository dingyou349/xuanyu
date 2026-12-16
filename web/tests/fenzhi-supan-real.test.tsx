import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, fireEvent, waitFor, within } from "@testing-library/react";
import { FenZhiJieQiBoard } from "../src/renderers/fenzhi/FenZhiJieQiBoard";
import { loadTechniqueSnapshot } from "../src/ai/techniqueSnapshots";
import { clearJieqiYearCache } from "../src/platform/jieqiYear";
import { resetStudioPreferencesForTest } from "../src/hooks/useStudioPreferences";
import referenceYear from "./fixtures/fenzhi-reference-year-fuzhou.json";
import { invokeUniversalBackendRpc, invokeRustBackend, calculateChartNative, isTauri } from "../src/platform/tauriBridge";
import { Su28 } from "../src/platform/suzhan/Su28Helper.js";
import { chooseSelectOption } from "./helpers/select";

vi.mock("../src/platform/tauriBridge", () => ({
  isTauri: vi.fn(),
  invokeUniversalBackendRpc: vi.fn(),
  invokeRustBackend: vi.fn(),
  calculateChartNative: vi.fn(),
}));
vi.mock("../src/renderers/astro/AstroWheel", () => ({ AstroWheel: () => <div data-testid="real-astro-wheel" /> }));
vi.mock("../src/SpaceChart", () => ({ SpaceChart: () => <div data-testid="real-3d-wheel" /> }));

/** 分至节气盘（原生 Swiss）真实返回：params 带交节时刻 + 经纬度。 */
function seasonResponse(term: string) {
  return {
    ResultCode: 0,
    Result: {
      nativeSwiss: true,
      result: { chart: { objects: [{ id: "Sun", name: "Sun", lon: 315 }], houses: [] } },
      params: {
        date: "2026-02-04", time: "04:01:00", zone: "+08:00",
        longitude: 119.31666666666666, latitude: 26.066666666666666,
        hsys: "Alcabitus", zodiacal: "回归黄道",
      },
      term,
    },
    completeOriginalJieqiAvailable: false,
  };
}

function nativeResponse() {
  const step = 360 / 28;
  const fixedStarSu28 = Su28.map((name: string, i: number) => ({ name, ra: i * step, lon: i * step }));
  const signsRA = ["Aries", "Taurus", "Gemini", "Cancer", "Leo", "Virgo", "Libra", "Scorpio", "Sagittarius", "Capricorn", "Aquarius", "Pisces"]
    .map((id, i) => ({ id, ra: i * 30, decl: 0 }));
  const objects = ([["Sun", 100.5], ["Moon", 210.25], ["Mars", 12.25]] as Array<[string, number]>).map(([id, ra]) => ({
    id, name: id, ra, lon: ra, signlon: ra % 30, sign: "Aries", lonspeed: 1,
    su28: fixedStarSu28[Math.min(27, Math.floor(ra / step))].name, house: "House1",
  }));
  return { chart: { chart: { objects, houses: [], fixedStarSu28, signsRA, nongli: { bazi: { time: { branch: { cell: "寅" } } } } }, aspects: {}, lots: [] } };
}

function baziResponse() {
  const pillar = (ganzi: string) => ({ ganzi, naying: "白蜡金", branch: { cell: ganzi.slice(1) } });
  return {
    result: {
      bazi: {
        nongli: { year: "二〇二六", month: "正月", day: "初七", leap: false, birth: "2026-02-04 03:52:11", solarTime: "2026-02-04 03:52:11" },
        fourColumns: { year: pillar("丙午"), month: pillar("庚寅"), day: pillar("己酉"), time: pillar("丙寅") },
      },
    },
  };
}

beforeEach(() => {
  clearJieqiYearCache();
  resetStudioPreferencesForTest();
  vi.resetAllMocks();
  localStorage.clear();
  vi.mocked(isTauri).mockReturnValue(true);
  vi.mocked(calculateChartNative).mockImplementation(async (request: any) => request.kind === "bazi"
    ? baziResponse() as any : { result: nativeResponse().chart } as any);
  vi.mocked(invokeRustBackend).mockImplementation(async (cmd: string) => {
    if (cmd !== "astro_predictive_native") throw Error("unexpected native op " + cmd);
    return nativeResponse() as any;
  });
  vi.mocked(invokeUniversalBackendRpc).mockImplementation(async (cmd: string, parameters: any) => {
    if (cmd === "jieqi/year") {
      return { ResultCode: 0, Result: { jieqi24: referenceYear.rows } } as any;
    }
    if (cmd === "jieqi/season-real-swiss") return seasonResponse(`${parameters?.term ?? ""}`) as any;
    // 网页宿盘通道：与桌面同一端点/同一 method，返回同一引擎响应
    if (cmd === "astro_predictive_native") return nativeResponse() as any;
    throw Error("unexpected live Rust op " + cmd);
  });
});
afterEach(() => vi.unstubAllGlobals());

describe("分至宿盘 · 以节气盘真实时刻/经纬度驱动真实宿盘", () => {
  it("点开宿盘页签即用该节气真实交节时刻与经纬度请求原生宿占引擎，并画出二十八宿", async () => {
    const { container } = render(<FenZhiJieQiBoard />);
    await waitFor(() => expect(invokeUniversalBackendRpc).toHaveBeenCalledWith("jieqi/year", referenceYear.input));
    chooseSelectOption("选择节气", "立春");
    fireEvent.click(screen.getByRole("tab", { name: "宿盘" }));
    await waitFor(() =>
      expect(vi.mocked(calculateChartNative).mock.calls.some(([request]: any[]) =>
        request.kind === "astrology" && request.fullAstrology === true
        && request.params?.date === "2026-02-04" && request.params?.time === "04:01:00"
        && request.params?.zone === "+08:00"
        && Math.abs(Number(request.params?.lon) - 119.31666666666666) < 1e-9
        && Math.abs(Number(request.params?.lat) - 26.066666666666666) < 1e-9,
      )).toBe(true),
    );
    await waitFor(() => expect(container.querySelectorAll("[data-suzhan-mansion]").length).toBe(28));
    await waitFor(() => expect(container.querySelector("svg.suzhan-board-svg")?.textContent).toContain("角"));
    // 占位文案与七政冒充均已消失
    expect(screen.queryByText(/宿占.*尚未移植/)).toBeNull();
    expect(container.querySelector('[data-testid="surrogate-mansion-wheel"]')).toBeNull();
  });

  it("宿盘页签的快照来自该节气盘真实盘面（非占位固定文案）", async () => {
    const { container } = render(<FenZhiJieQiBoard />);
    await waitFor(() => expect(invokeUniversalBackendRpc).toHaveBeenCalled());
    chooseSelectOption("选择节气", "立春");
    fireEvent.click(screen.getByRole("tab", { name: "宿盘" }));
    await waitFor(() => expect(container.querySelectorAll("[data-suzhan-mansion]").length).toBe(28));
    const snap = container.querySelector('[data-testid="suzhan-snapshot"]')?.textContent || "";
    expect(snap).toContain("[起盘信息]");
    expect(snap).toContain("日期：2026-02-04 04:01:00");
    expect(snap).toContain("经纬度：119.31666666666666 26.066666666666666");
    await waitFor(() => expect(loadTechniqueSnapshot("jieqi_current")?.content).toContain("[立春宿盘]"));
    expect(loadTechniqueSnapshot("jieqi_current")?.content).toContain("日期：2026-02-04 04:01:00");
  });

  it("圆形盘坐标可读，快照保留未舍入的实际经纬度", async () => {
    const { container } = render(<FenZhiJieQiBoard />);
    chooseSelectOption("选择节气", "立春");
    fireEvent.click(screen.getByRole("tab", { name: "宿盘" }));
    await waitFor(() => expect(container.querySelectorAll("[data-suzhan-mansion]").length).toBe(28));
    chooseSelectOption("宿盘盘型", "圆形盘");
    await waitFor(() => expect(container.querySelector("svg.suzhan-board-svg")?.textContent).toContain("经度：119.3167， 纬度：26.0667"));
    expect(container.querySelector('[data-testid="suzhan-snapshot"]')?.textContent).toContain("经纬度：119.31666666666666 26.066666666666666");
  });

  it("网页环境也使用完整星盘请求并显示宿盘", async () => {
    vi.mocked(isTauri).mockReturnValue(false);
    const { container } = render(<FenZhiJieQiBoard />);
    await waitFor(() => expect(screen.getByRole("tab", { name: "宿盘" })).toBeTruthy());
    chooseSelectOption("选择节气", "立春");
    fireEvent.click(screen.getByRole("tab", { name: "宿盘" }));
    await waitFor(() => expect(container.querySelectorAll("[data-suzhan-mansion]").length).toBe(28));
    expect(vi.mocked(calculateChartNative).mock.calls.some(([request]: any[]) => request.kind === "astrology" && request.fullAstrology === true)).toBe(true);
    await waitFor(() => expect(container.querySelector("svg.suzhan-board-svg")?.textContent).toContain("角"));
    // 桌面原生命令在网页模式下不应被用于宿盘
    expect(vi.mocked(invokeRustBackend).mock.calls.some(([cmd]) => cmd === "astro_predictive_native")).toBe(false);
  });

  it("桌面端宿盘采用左满幅单行选项条 + 右双模式独立资料舱（简明四象卡 / 专业四页签）", async () => {
    const { container } = render(<FenZhiJieQiBoard />);
    await waitFor(() => expect(invokeUniversalBackendRpc).toHaveBeenCalled());
    chooseSelectOption("选择节气", "立春");
    fireEvent.click(screen.getByRole("tab", { name: "宿盘" }));

    await waitFor(() => expect(container.querySelectorAll("[data-suzhan-mansion]").length).toBe(28));
    // 左栏舞台直接显示单行选项条，不再嵌套旧的垂直折叠 <details>
    const stageCol = container.querySelector(".fenzhi-studio-stage-col")!;
    expect(stageCol.querySelector(".suzhan-stage-toolbar")).toBeTruthy();
    expect(stageCol.querySelector("details.suzhan-embedded-options")).toBeNull();
    expect(stageCol.querySelector("details.suzhan-embedded-details")).toBeNull();

    // 默认简明节气：右侧呈现四象 28 宿气象卡与可折叠快照
    const plainDeck = screen.getByTestId("fenzhi-plain-suzhan-deck");
    expect(plainDeck.closest(".fenzhi-inspector")).toBeTruthy();
    expect(plainDeck.textContent).toContain("东方苍龙");
    expect(plainDeck.textContent).toContain("北方玄武");
    expect(plainDeck.textContent).toContain("西方白虎");
    expect(plainDeck.textContent).toContain("南方朱雀");

    // 切换专业分至：右侧切换为 4 页签专业宿盘资料舱
    fireEvent.click(screen.getByRole("radio", { name: "专业分至" }));
    const proTabs = within(screen.getByRole("tablist", { name: "宿盘专业资料页签" }));
    expect(proTabs.getByRole("tab", { name: "概览" })).toBeTruthy();
    expect(proTabs.getByRole("tab", { name: "二十八宿" })).toBeTruthy();
    expect(proTabs.getByRole("tab", { name: "宫宿落度" })).toBeTruthy();
    expect(proTabs.getByRole("tab", { name: "神煞快照" })).toBeTruthy();

    fireEvent.click(proTabs.getByRole("tab", { name: "二十八宿" }));
    expect(container.querySelectorAll("[data-suzhan-mansion]").length).toBe(28);
    fireEvent.click(proTabs.getByRole("tab", { name: "神煞快照" }));
    expect(container.querySelector('[data-testid="suzhan-snapshot"]')?.textContent).toContain("日期：2026-02-04 04:01:00");
  });

  it("手机嵌入宿盘默认适合屏幕、可一键放大横向查看，盘下摘要条与抽屉直达二十八宿资料", async () => {
    vi.stubGlobal("matchMedia", (query: string) => ({ media: query, matches: query === "(max-width: 767px)", addEventListener: vi.fn(), removeEventListener: vi.fn() }));
    const { container } = render(<FenZhiJieQiBoard />);
    fireEvent.click(screen.getByRole("button", { name: "分至视图" }));
    chooseSelectOption("选择节气", "立春");
    fireEvent.click(screen.getByRole("tab", { name: "宿盘" }));
    fireEvent.click(screen.getByRole("button", { name: "查看盘面" }));

    await waitFor(() => expect(container.querySelector("svg.suzhan-board-svg")?.textContent).toContain("角"));
    // 手机默认适合屏幕，点「放大盘面」才进入可横向滑动大盘
    const zoomBtn = screen.getByRole("button", { name: "放大盘面" });
    expect(zoomBtn).toBeVisible();
    fireEvent.click(zoomBtn);
    expect(screen.getByRole("button", { name: "适合屏幕" })).toBeVisible();
    expect(screen.getByRole("region", { name: "宿盘盘面，可横向查看" })).toHaveAttribute("tabindex", "0");
    // 单行选项条直接可用，不再隐藏于旧 details 折叠区
    expect(screen.getByRole("combobox", { name: "宿盘盘型" })).toBeVisible();
    // 盘下紧凑摘要条可一键打开抽屉查看完整 28 宿
    const summary = screen.getByLabelText("宿盘精要摘要");
    expect(summary).toBeVisible();
    fireEvent.click(within(summary).getByRole("button", { name: "展开宿盘资料" }));
    const sheet = screen.getByRole("dialog", { name: "分至视图与资料" });
    await waitFor(() => expect(sheet.querySelectorAll("[data-suzhan-mansion]").length).toBe(28));
  });
});
