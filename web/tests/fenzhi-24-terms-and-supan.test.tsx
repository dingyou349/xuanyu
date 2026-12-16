import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { FenZhiJieQiBoard } from "../src/renderers/fenzhi/FenZhiJieQiBoard";
import { invokeUniversalBackendRpc, invokeRustBackend, isTauri } from "../src/platform/tauriBridge";
import { clearJieqiYearCache } from "../src/platform/jieqiYear";
import { __resetTechniqueSnapshots, loadTechniqueSnapshot } from "../src/ai/techniqueSnapshots";
import { buildAiExportDocument } from "../src/platform/aiExport";
import { chooseOpenOption, chooseSelectOption } from "./helpers/select";
import referenceYear from "./fixtures/fenzhi-reference-year-fuzhou.json";

vi.mock("../src/platform/tauriBridge", () => ({
  invokeUniversalBackendRpc: vi.fn(),
  invokeRustBackend: vi.fn(),
  calculateChartNative: vi.fn(),
  isTauri: vi.fn(),
}));
vi.mock("../src/renderers/astro/AstroWheel", () => ({
  AstroWheel: () => <div data-testid="real-astro-wheel" />,
}));
vi.mock("../src/SpaceChart", () => ({ SpaceChart: () => <div data-testid="real-3d-wheel" /> }));

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-11-20T00:00:00Z"));
  clearJieqiYearCache();
  __resetTechniqueSnapshots();
  vi.resetAllMocks();
  localStorage.clear();
  vi.mocked(isTauri).mockReturnValue(true);
  vi.mocked(invokeUniversalBackendRpc).mockImplementation(async (cmd: string, parameters: any) => {
    if (cmd === "jieqi/year") {
      return { ResultCode: 0, Result: { jieqi24: referenceYear.rows } } as any;
    }
    if (cmd === "jieqi/season-real-swiss") {
      return {
        ResultCode: 0,
        Result: {
          nativeSwiss: true,
          result: { chart: { objects: [{ id: "Sun", name: "Sun", lon: 315 }], houses: [] } },
          params: { hsys: parameters?.hsys, zodiacal: parameters?.zodiacal },
        },
        completeOriginalJieqiAvailable: false,
      } as any;
    }
    throw Error("unexpected live Rust op " + cmd);
  });
});
afterEach(() => vi.useRealTimers());

describe("分至 24 节气盘与宿盘诚实状态", () => {
  it("二分二至可直接起盘，切换宫制复用同一份年表", async () => {
    render(<FenZhiJieQiBoard />);
    fireEvent.click(await screen.findByRole("button", { name: "打开春分星盘" }));
    await screen.findByTestId("real-astro-wheel");
    expect(invokeUniversalBackendRpc).toHaveBeenCalledWith("jieqi/season-real-swiss", expect.objectContaining({
      term: "春分", include3d: false,
    }));
    fireEvent.click(screen.getByRole("button", { name: "打开分至时空与星盘参数" }));
    chooseSelectOption("分宫制", "Campanus");
    await waitFor(() => expect(invokeUniversalBackendRpc).toHaveBeenCalledWith("jieqi/season-real-swiss", expect.objectContaining({
      term: "春分", hsys: 10,
    })));
    expect(vi.mocked(invokeUniversalBackendRpc).mock.calls.filter(([endpoint]) => endpoint === "jieqi/year")).toHaveLength(1);
  });

  it("总览与整年 AI 导出使用同一次参考口径计算的节气四柱", async () => {
    vi.mocked(invokeUniversalBackendRpc).mockResolvedValue({
      ResultCode: 0,
      Result: { jieqi24: referenceYear.rows },
    });
    const readRows = () => Array.from(
      screen.getByRole("region", { name: "二十四节气交节时刻与四柱纳音" }).querySelectorAll("article"),
      (card) => ({
        jieqi: card.querySelector("h4")?.textContent,
        time: card.querySelector(".term-card-time")?.textContent,
        pillars: Array.from(card.querySelectorAll(".pillar-col"), (column) => ({
          ganzi: column.querySelector(".pillar-gz")?.textContent,
          naying: column.querySelector(".pillar-ny")?.textContent,
        })),
      }),
    );
    const expected = referenceYear.rows.map(({ jieqi, time, bazi }) => ({
      jieqi, time,
      pillars: Object.values(bazi.fourColumns),
    }));
    const first = render(<FenZhiJieQiBoard />);
    await waitFor(() => expect(readRows()).toEqual(expected));
    expect(invokeUniversalBackendRpc).toHaveBeenCalledExactlyOnceWith("jieqi/year", referenceYear.input);
    const exported = buildAiExportDocument({ kind: "fenzhi" });
    expect(exported.hasSnapshot).toBe(true);
    for (const { jieqi, time, pillars } of expected) {
      expect(exported.text).toContain(
        `| ${jieqi} | ${time} | ${pillars.map((pillar) => pillar.ganzi).join(" | ")} |`,
      );
    }
    first.unmount();
    render(<FenZhiJieQiBoard />);
    await waitFor(() => expect(readRows()).toEqual(expected));
    expect(invokeUniversalBackendRpc).toHaveBeenCalledTimes(1);
  });

  it("缺少四柱的节气回包不显示、不写入当前快照，可直接重试", async () => {
    const incomplete = referenceYear.rows.map((row, i) => i ? row : { ...row, bazi: {} });
    vi.mocked(invokeUniversalBackendRpc).mockResolvedValueOnce({
      ResultCode: 0, Result: { jieqi24: incomplete },
    });
    render(<FenZhiJieQiBoard />);
    expect(await screen.findByText("本地节气交节时刻或四柱纳音不完整")).toBeTruthy();
    expect(screen.queryByRole("heading", { name: "小寒" })).toBeNull();
    expect(loadTechniqueSnapshot("jieqi")).toBeNull();
    expect(buildAiExportDocument({ kind: "fenzhi" }).hasSnapshot).toBe(false);
    fireEvent.click(screen.getByRole("button", { name: "重试年表" }));
    expect(await screen.findByRole("heading", { name: "小寒" })).toBeTruthy();
    expect(invokeUniversalBackendRpc).toHaveBeenCalledTimes(2);
  });

  it("桌面分至导航可用方向键切换并关联当前盘面", async () => {
    render(<FenZhiJieQiBoard />);
    const overview = screen.getByRole("tab", { name: "总览" });
    const next = screen.getByRole("tab", { name: "星盘" });
    overview.focus();
    fireEvent.keyDown(overview, { key: "ArrowRight" });
    await waitFor(() => expect(next.getAttribute("aria-selected")).toBe("true"));
    expect(document.activeElement).toBe(next);
    const panel = document.getElementById(next.getAttribute("aria-controls") || "");
    expect(panel?.getAttribute("role")).toBe("tabpanel");
    expect(panel?.getAttribute("aria-labelledby")).toBe(next.id);
  });

  it("24 节气 × 3 盘全部可选，并真实按节气名请求原生 Swiss", async () => {
    render(<FenZhiJieQiBoard />);
    await waitFor(() =>
      expect(invokeUniversalBackendRpc).toHaveBeenCalledWith("jieqi/year", referenceYear.input),
    );
    fireEvent.click(screen.getByRole("combobox", { name: "选择节气" }));
    expect(screen.getAllByRole("option")).toHaveLength(24);
    chooseOpenOption("立春");
    await waitFor(() => expect(screen.getByTestId("real-astro-wheel")).toBeTruthy());
    expect(
      vi
        .mocked(invokeUniversalBackendRpc)
        .mock.calls.some(
          ([cmd, p]) => cmd === "jieqi/season-real-swiss" && (p as any)?.term === "立春",
        ),
    ).toBe(true);
  });

  it("网页经白名单代理取得并渲染真实交节时刻", async () => {
    vi.mocked(isTauri).mockReturnValue(false);
    render(<FenZhiJieQiBoard />);
    await waitFor(() =>
      expect(invokeUniversalBackendRpc).toHaveBeenCalledWith("jieqi/year", referenceYear.input),
    );
    expect(await screen.findByText("2026-02-04 04:02:08")).toBeTruthy();
    expect(screen.queryByText(/需要原生Swiss星历/)).toBeNull();
    expect(screen.queryByText(/网页预览/)).toBeNull();
    expect(screen.getByText(/真实星历交节时刻/)).toBeTruthy();
  });

  it("宿盘不再以七政盘冒充：节气盘缺真实时刻/经纬度时显式未取数（参数齐备时的真取数见 fenzhi-supan-real）", async () => {
    // 本用例的 season 返回**没有** params.date/time/经纬度（旧 mock 形态）→ 宿盘必须显式
    // 「未取数」而不是拿七政盘或占位宿名冒充；真实参数下的取数链路由 fenzhi-supan-real.test.tsx 覆盖。
    const { container } = render(<FenZhiJieQiBoard />);
    await waitFor(() => expect(invokeUniversalBackendRpc).toHaveBeenCalled());
    chooseSelectOption("选择节气", "立春");
    fireEvent.click(screen.getByRole("tab", { name: "宿盘" }));
    await waitFor(() =>
      expect(screen.getAllByRole("status").some((el) => /暂无数据/.test(el.textContent || ""))).toBe(true),
    );
    expect(vi.mocked(invokeRustBackend).mock.calls.some(([cmd]: any[]) => cmd === "astro_predictive_native")).toBe(false);
    expect(container.querySelector("svg.suzhan-board-svg")).toBeNull();
    expect(container.querySelectorAll("[data-suzhan-mansion]").length).toBe(0);
    expect(screen.queryByText(/宿占.*尚未移植/)).toBeNull();
    expect(screen.queryByTestId("surrogate-mansion-wheel")).toBeNull();
  });
});
