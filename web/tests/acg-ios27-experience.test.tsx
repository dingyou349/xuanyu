import React from "react";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import oracle from "./fixtures/acg-original-source-oracle.json";
import { AcgPanel } from "../src/renderers/acg/AcgPanel";
import {
  ACG_THEME_PRESETS,
  filterAcgLinesByTheme,
  recommendCitiesForTheme,
  searchAcgCities,
} from "../src/renderers/acg/acgThemePresets";
import {
  consumePendingRelocationPlace,
  peekPendingRelocationPlace,
} from "../src/renderers/acg/acgRelocationBridge";
import { getAllLines } from "../src/platform/acg";
import { __resetAiSnapshots } from "../src/ai/snapshotRegistry";

const { rpc, mapZoom } = vi.hoisted(() => ({
  rpc: vi.fn(),
  mapZoom: { scaleBy: vi.fn(), transform: vi.fn(), on: vi.fn() },
}));

vi.mock("../src/platform/tauriBridge", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../src/platform/tauriBridge")>()),
  invokeUniversalBackendRpc: rpc,
}));

vi.mock("../src/platform/acg/AcgD3Map.jsx", async () => {
  const ReactMod = await import("react");
  return {
    STYLES: { classic: { name: "标准" }, minimal: { name: "简约" } },
    acgColors: () => ({}),
    default: ReactMod.forwardRef(({ value, lines, projection, globeRotate, onMapClick }: any, ref) => {
      const svg = ReactMod.useRef<SVGSVGElement>(null);
      ReactMod.useImperativeHandle(ref, () => ({
        svgRef: svg,
        zoomBehavior: mapZoom,
        projection: ([lon, lat]: [number, number]) => [480 + lon * 2, 240 - lat * 2],
        size: { w: 960, h: 480 },
      }));
      return (
        <div
          data-testid="acg-hud-map"
          data-line-count={lines ? lines.size : 0}
          data-projection={projection}
          data-globe-lon={globeRotate ? Math.round(globeRotate[0]) : ""}
          data-ready={Boolean(value)}
        >
          <svg ref={svg}><g className="acg-zoom" /></svg>
          <button type="button" onClick={() => onMapClick(35.6762, 139.6503)}>点击东京坐标</button>
        </div>
      );
    }),
  };
});

const FULL_DATA: any = (oracle as any).acgBackend.full[0].data;
const INPUT = {
  chart: { kind: "astrology", params: { ad: 1, cityName: "杭州" } },
  dateStr: "1990-01-01",
  timeStr: "12:00:00",
  zone: "+08:00",
  lat: 30.27,
  lon: 120.15,
};

afterEach(() => {
  cleanup();
  consumePendingRelocationPlace();
  localStorage.removeItem("horosa.acg.settings.v1");
  __resetAiSnapshots();
});

describe("占星地图 iOS 27 主题筛线与实算城市匹配算法", () => {
  it("精选主星与主题预设正确筛减走线且不破坏全集", () => {
    const all = new Set<string>(getAllLines() as string[]);
    expect(all.size).toBe(60);
    const core = filterAcgLinesByTheme(all, "core");
    expect(core.size).toBe(20);
    expect(core.has("Sun:Asc")).toBe(true);
    expect(core.has("Jupiter:MC")).toBe(true);
    expect(core.has("Pluto:MC")).toBe(false);

    const love = filterAcgLinesByTheme(all, "love");
    expect(love.has("Venus:Desc")).toBe(true);
    expect(love.size).toBeLessThan(core.size);
    expect(ACG_THEME_PRESETS.length).toBe(7);
  });

  it("支持中文、英文与拼音搜索全球城市，并按真实星历曲线匹配推荐城市", () => {
    expect(searchAcgCities("东京")[0]?.name).toBe("东京");
    expect(searchAcgCities("tokyo")[0]?.name).toBe("东京");
    expect(searchAcgCities("shang hai")[0]?.name).toBe("上海");

    const all = new Set<string>(getAllLines() as string[]);
    const recs = recommendCitiesForTheme(FULL_DATA, "all", all, "all", 6);
    expect(recs.length).toBeGreaterThan(0);
    expect(recs[0].topHit.orbDeg).toBeLessThanOrEqual(3.0);
    expect(recs[0].topHit.distKm).toBeGreaterThanOrEqual(0);
  });
});

describe("占星地图 Apple Maps 交互闭环（搜索 / 主题 / 3D / 右侧同步 / 重置盘跳转）", () => {
  beforeEach(() => {
    localStorage.removeItem("horosa.acg.settings.v1");
    rpc.mockReset().mockImplementation(async (endpoint: string, payload: any) => {
      if (endpoint === "/location/acg") return { Result: FULL_DATA };
      if (endpoint === "/location/acgpoint") {
        return {
          Result: {
            lat: payload.clickLat,
            lon: payload.clickLon,
            orb: payload.orb ?? 2,
            hits: [{ planet: "Jupiter", angle: "MC", orb: 0.42 }],
            relocAngles: { Asc: 120.5, MC: 28.4, Desc: 300.5, IC: 208.4 },
          },
        };
      }
      throw new Error(`unexpected endpoint: ${endpoint}`);
    });
  });

  it("简明模式默认显示精选主星 20 条线，可一键切换主题、3D 地球、搜索城市并联动右侧落点与重置盘", async () => {
    render(<AcgPanel {...INPUT} referenceLayout />);
    const map = await screen.findByTestId("acg-hud-map");
    await waitFor(() => expect(map).toHaveAttribute("data-ready", "true"));

    // 1. 简明模式默认精选主星 20 条线，点击「感情人缘」立刻降噪
    expect(map).toHaveAttribute("data-line-count", "20");
    fireEvent.click(screen.getByRole("radio", { name: "感情人缘" }));
    expect(map).toHaveAttribute("data-line-count", "7");

    // 2. 切换 3D 地球并旋转半球
    fireEvent.click(screen.getByRole("button", { name: "切换到 3D 地球" }));
    expect(map).toHaveAttribute("data-projection", "orthographic");
    fireEvent.click(screen.getByRole("button", { name: "欧洲" }));
    expect(map).toHaveAttribute("data-globe-lon", "-12");

    // 3. 搜索城市「东京」并选中 → 请求真实落点并在右侧探索舱同步渲染
    const searchInput = screen.getByRole("combobox", { name: "搜索城市定位落点" });
    fireEvent.focus(searchInput);
    fireEvent.change(searchInput, { target: { value: "东京" } });
    const listbox = screen.getByRole("listbox", { name: "城市搜索建议" });
    fireEvent.click(within(listbox).getByRole("option", { name: /东京/ }));

    await waitFor(() =>
      expect(rpc).toHaveBeenCalledWith(
        "/location/acgpoint",
        expect.objectContaining({ clickLat: 35.6762, clickLon: 139.6503 }),
      ),
    );
    const deck = screen.getByTestId("aux-acg-plain-deck");
    expect(await within(deck).findByText("木星中天线")).toBeInTheDocument();
    expect(within(deck).getByText(/极强带/)).toBeInTheDocument();

    // 4. 点击「去重置盘看十二宫」将坐标写入交接桥
    fireEvent.click(within(deck).getByRole("button", { name: /去重置盘看十二宫/ }));
    expect(peekPendingRelocationPlace()).toEqual({
      lat: 35.6762,
      lon: 139.6503,
      name: "东京",
    });
  });

  it("acg-ios27.css 与 acg-explore-deck.css 遵循设计令牌、悬停隔离与减弱动效规范", () => {
    const roots = [process.cwd(), resolve(process.cwd(), "web")];
    for (const rel of ["src/renderers/acg/acg-ios27.css", "src/renderers/acg/acg-explore-deck.css"]) {
      const cssPath = roots.map((r) => resolve(r, rel)).find((p) => existsSync(p));
      expect(cssPath, rel).toBeTruthy();
      const css = readFileSync(cssPath!, "utf8");
      expect(css.split(/\r?\n/).length, rel).toBeLessThanOrEqual(500);
      expect(css).toContain("@layer components");
      expect(css).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
      expect(css).not.toContain("!important");
      expect(css).toContain("@media (hover: hover) and (pointer: fine)");
      expect(css).toContain("@media (prefers-reduced-motion: no-preference)");
      expect(css).toContain("@media (prefers-reduced-motion: reduce)");
    }
  });
});
