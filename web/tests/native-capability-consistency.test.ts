import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, render, renderHook, screen, within } from "@testing-library/react";
import { renderWorkspace } from "./helpers/render-workspace";

/**
 * T11 关键闸门：**能力表单一真值**的一致性测试（2026-10-18）
 *
 * 背景（docs/parity/2026-10-18-native-gap-inventory.md §3.2 D1~D7）：
 * 本仓库有过四张互不相干的能力表——Rust `allowedcharts`、前端 `OFFLINE_PORTED_KINDS`、
 * `NATIVE_PANEL_KINDS`、目录 `coverage`——各自漂移，产生过
 * ①「前端标可算而 Rust 无实现」（虚假能力声明）
 * ②「目录标 complete-core 却点不动」（死入口）
 * 而两张表当时都**没有运行时消费者**，所以错了也没人报错。
 *
 * 本文件是那条缺失的 CI 闸门。断言语义：**只允许从真值表派生，不允许任何人再手写第二份**；
 * 任何一处漂移都会红，并且失败信息直接指明是哪张表、哪个 kind、应该改哪里。
 *
 * 真值表：`web/src/platform/nativeCapabilities.ts`
 * Rust 镜像：`web/src-tauri/src/lib.rs` 的 `KIND_CAPABILITIES`（本文件逐行解析比对）
 */

const REPO = resolve(process.cwd(), "..");
const RUST_LIB = resolve(REPO, "web/src-tauri/src/lib.rs");
const WEB_SRC = resolve(process.cwd(), "src");

const mocks = vi.hoisted(() => ({
  nativeInvoke: vi.fn(async (_cmd: string, _args?: any): Promise<any> => ({ ResultCode: 0, Result: {} })),
  publicApi: vi.fn(async (): Promise<any> => ({ kind: "native", result: {} })),
}));
vi.mock("@tauri-apps/api/core", () => ({ invoke: mocks.nativeInvoke }));
vi.mock("../src/api", () => ({ publicApi: mocks.publicApi }));

import {
  CLIENT_ENGINE_KINDS as TABLE_CLIENT_ENGINE_KINDS,
  KIND_CAPABILITIES,
  NATIVE_BUILD_KINDS,
  NATIVE_PANEL_KINDS,
  NATIVE_SIDE_KIND_ROWS,
  OFFLINE_PORTED_KINDS,
  kindCapability,
  truthfulCoverage,
} from "../src/platform/nativeCapabilities";
import {
  CLIENT_ENGINE_KINDS as CLIENT_PANEL_ENGINE_KINDS,
  NATIVE_PANEL_KINDS as CLIENT_PANEL_KINDS,
  isClientComputedKind,
} from "../src/platform/clientPanels";
import {
  OFFLINE_PORTED_KINDS as ENGINE_OFFLINE_KINDS,
  allowedChartsOffline,
  calculateChartOffline,
} from "../src/platform/offlineCalculationEngine";
import { COMPLETE_MODULE_DIRECTORY } from "../src/components/moduleForm/completeModuleDirectory";
import {
  CLIENT_STANDALONE_MODULES,
  baseModules,
} from "../src/components/moduleForm/moduleConstants";
import { ModuleResults } from "../src/ModuleResults";
import { useTechniqueCalculation } from "../src/hooks/useTechniqueCalculation";
import * as backendHub from "../src/platform/pythonBackendHub";

/** 切换「原生端」环境（tauriBridge.isTauri() 读 window.__TAURI_INTERNALS__）。 */
function setNative(active: boolean) {
  if (active) (window as any).__TAURI_INTERNALS__ = {};
  else delete (window as any).__TAURI_INTERNALS__;
}

/** 解析 Rust 侧 `KIND_CAPABILITIES` 表（唯一真值的镜像）。 */
function parseRustKindTable(): Array<{
  kind: string;
  nativeBuild: boolean;
  endpoint: string;
  offline: boolean;
}> {
  const source = readFileSync(RUST_LIB, "utf8");
  const header = "const KIND_CAPABILITIES: &[(&str, bool, &str, bool)] = &[";
  const start = source.indexOf(header);
  expect(start, `web/src-tauri/src/lib.rs 找不到 KIND_CAPABILITIES 表头`).toBeGreaterThan(-1);
  const end = source.indexOf("\n];", start);
  expect(end, `KIND_CAPABILITIES 表没有闭合`).toBeGreaterThan(start);
  const body = source.slice(start + header.length, end);
  const rowPattern = /\(\s*"([a-z0-9\-_]+)"\s*,\s*(true|false)\s*,\s*"([^"]*)"\s*,\s*(true|false)\s*\)/g;
  const rows: Array<{ kind: string; nativeBuild: boolean; endpoint: string; offline: boolean }> = [];
  for (const match of body.matchAll(rowPattern)) {
    rows.push({
      kind: match[1],
      nativeBuild: match[2] === "true",
      endpoint: match[3],
      offline: match[4] === "true",
    });
  }
  expect(rows.length, "Rust KIND_CAPABILITIES 解析出 0 行（格式被改动？）").toBeGreaterThan(0);
  return rows;
}

/** 收集 web/src 下全部 ts/tsx 源码（跳过真值表自身与测试目录）。 */
function collectSourceFiles(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) {
      if (name === "node_modules") continue;
      collectSourceFiles(full, out);
    } else if (/\.(ts|tsx)$/.test(name)) {
      out.push(full);
    }
  }
  return out;
}

beforeEach(() => {
  setNative(false);
  mocks.nativeInvoke.mockClear();
  mocks.publicApi.mockClear();
  mocks.nativeInvoke.mockImplementation(async () => ({ ResultCode: 0, Result: {} }));
});
afterEach(() => {
  localStorage.removeItem("horosa.shusuan.settings.v1");
  setNative(false);
});

describe("T11 · 能力表单一真值：表本身自洽", () => {
  it("kind 唯一，且每行都写明真实来源或 fail-closed 原因（不许留占位）", () => {
    const seen = new Set<string>();
    for (const row of KIND_CAPABILITIES) {
      expect(seen.has(row.kind), `nativeCapabilities 重复登记 kind: ${row.kind}`).toBe(false);
      seen.add(row.kind);
      // 端点为空只允许三种情况：纯本地/纯前端实算（reason 必须写明来源）、
      // 纯历法引擎、本端无实现。原生建盘行的端点必须就是 calculate_chart。
      const emptyEndpointOk =
        row.nativeEntry === "none" ||
        row.nativeEntry === "client-engine" ||
        (row.endpoint === "" && /本地|本机|前端|推算|TS|移植|随包/.test(row.reason || ""));
      expect(
        row.endpoint.length > 0 || emptyEndpointOk,
        `${row.kind} 没有端点也没有说明「谁在算」（禁止无来源能力）`,
      ).toBe(true);
      if (row.nativeBuild === true) {
        expect(row.endpoint, `${row.kind} 走原生建盘，endpoint 必须是 calculate_chart`).toBe("calculate_chart");
      }
      if (row.nativeEntry === "none") {
        expect(row.reason && row.reason.length > 10, `${row.kind} 标了 none 却没有真实原因说明`).toBe(true);
      }
      if (row.reason) {
        expect(row.reason, `${row.kind} 的原因里出现占位词（严禁造假）`).not.toMatch(/TODO|FIXME|待补|占位|placeholder/);
      }
    }
  });

  it("原生侧行 = 建盘白名单(11) + 面板自算(15)，与 Rust 表逐行一致", () => {
    const rust = parseRustKindTable();
    const ts = NATIVE_SIDE_KIND_ROWS.map((row) => ({
      kind: row.kind,
      nativeBuild: row.nativeBuild === true,
      endpoint: row.endpoint,
      offline: row.offline,
    }));
    const key = (row: { kind: string }) => row.kind;
    const rustMap = new Map(rust.map((row) => [key(row), row]));
    const tsMap = new Map(ts.map((row) => [key(row), row]));

    const onlyRust = [...rustMap.keys()].filter((k) => !tsMap.has(k));
    const onlyTs = [...tsMap.keys()].filter((k) => !rustMap.has(k));
    expect(
      onlyRust,
      `这些 kind 只写在 Rust KIND_CAPABILITIES 里：${onlyRust.join(", ")}；请同步 web/src/platform/nativeCapabilities.ts`,
    ).toEqual([]);
    expect(
      onlyTs,
      `这些 kind 只写在前端 nativeCapabilities 里：${onlyTs.join(", ")}；请同步 web/src-tauri/src/lib.rs`,
    ).toEqual([]);

    for (const [kind, rustRow] of rustMap) {
      const tsRow = tsMap.get(kind)!;
      expect(
        { nativeBuild: tsRow.nativeBuild, endpoint: tsRow.endpoint, offline: tsRow.offline },
        `kind=${kind} 在 Rust 表与前端表不一致（Rust=${JSON.stringify(rustRow)} / TS=${JSON.stringify(tsRow)}）`,
      ).toEqual({
        nativeBuild: rustRow.nativeBuild,
        endpoint: rustRow.endpoint,
        offline: rustRow.offline,
      });
    }
  });

  it("建盘白名单必须正好是 calculate_chart 真实支持的 26 个 kind（含数算旧别名）", () => {
    expect([...NATIVE_BUILD_KINDS].sort()).toEqual(
      [
        "astrology",
        "bazi",
        "beiji",
        "canping",
        "chart3d",
        "chunzi",
        "fendjing",
        "fenzhi",
        "geomancy",
        "india",
        "jingjue",
        "jinkou",
        "lingqijing",
        "nanji",
        "natal",
        "pc-astro-natal",
        "qimen",
        "qizhengkin",
        "shenyishu",
        "shaozi",
        "shusuan",
        "tieban",
        "taixuan",
        "wangji",
        "wuzhao",
        "ziwei",
      ].sort(),
    );
  });

  it("非空 endpoint 必须能在 lib.rs 找到真实分支（禁止编写不存在的端点）", () => {
    const lib = readFileSync(RUST_LIB, "utf8");
    for (const row of KIND_CAPABILITIES) {
      const endpoint = row.endpoint;
      if (!endpoint) continue;
      if (endpoint === "calculate_chart") continue;
      const delegatedChart = /^calculate_chart\(([a-z0-9_-]+)\)$/.exec(endpoint);
      if (delegatedChart) {
        expect(lib, `${row.kind} 委托建盘但 calculate_chart 命令不存在`).toMatch(/fn\s+calculate_chart\s*\(/);
        expect(parseRustKindTable(), `${row.kind} 委托的 kind 未登记真实原生建盘`).toContainEqual(
          expect.objectContaining({ kind: delegatedChart[1], nativeBuild: true, endpoint: "calculate_chart" }),
        );
        continue;
      }
      const predictive = /^astro_predictive_native\(([a-z_]+)\)$/.exec(endpoint);
      if (predictive) {
        // 形式必须是 astro_predictive_native 真实支持的 method（lib.rs 的字符串白名单）
        expect(
          lib.includes(`"${predictive[1]}"`),
          `${row.kind} 的 method「${predictive[1]}」不在 astro_predictive_native 白名单里`,
        ).toBe(true);
        continue;
      }
      expect(
        lib.includes(`"${endpoint}"`),
        `${row.kind} 登记的端点「${endpoint}」在 web/src-tauri/src/lib.rs 里不存在（这会是虚假能力声明）`,
      ).toBe(true);
    }
  });
});

describe("T11 · D3/D4：离线表由真值表派生，且离线真的算得出来", () => {
  it("offlineCalculationEngine.OFFLINE_PORTED_KINDS 与真值表 offline 列完全一致", () => {
    expect([...ENGINE_OFFLINE_KINDS].sort(), "OFFLINE_PORTED_KINDS 与 nativeCapabilities.offline 列漂移").toEqual(
      [...OFFLINE_PORTED_KINDS].sort(),
    );
    expect([...OFFLINE_PORTED_KINDS].sort()).toEqual(
      ["bazi", "guazhan", "liureng-gods", "qimen", "taiyi", "ziwei"].sort(),
    );
  });

  it("offline 标 true 的 kind：离线引擎必须真的返回结果（不是夹具、不是近似）", () => {
    const payloads: Record<string, any> = {
      bazi: { date: "1990-01-01", time: "12:00:00", zone: "+08:00", gender: "male" },
      ziwei: { date: "1990-01-01", time: "12:00:00", zone: "+08:00", gender: "male" },
      qimen: {
        date: "2026-10-17", time: "12:00:00", zone: "+08:00",
        latitude: 30.0, longitude: 120.0, gender: "male",
      },
      guazhan: { castMode: "time", date: "2026-10-17", time: "12:00:00", zone: "+08:00", gender: "male" },
      taiyi: { style: 3, date: "2026-10-17", time: "12:00:00", zone: "+08:00", gender: "male" },
      "liureng-gods": { date: "2026-10-17", time: "12:00:00", zone: "+08:00", gender: "male" },
    };
    for (const kind of OFFLINE_PORTED_KINDS) {
      expect(payloads[kind], `缺少 ${kind} 的离线自算样例输入`).toBeTruthy();
      const out = calculateChartOffline({ kind, name: kind, params: payloads[kind] });
      expect(out.result, `${kind} 声称离线可算，但离线引擎没有产出结果`).toBeTruthy();
    }
  });

  it("Rust 独有能力不得混进离线表：离线调用必须 fail-closed（D4 的正确修法）", () => {
    for (const kind of ["canping", "fenzhi", "lingqijing", "chart3d", "india", "astrology"]) {
      expect(OFFLINE_PORTED_KINDS.includes(kind), `${kind} 只有原生 Rust 实现，不得进离线表`).toBe(false);
      expect(() =>
        calculateChartOffline({
          kind, name: kind,
          params: { date: "1990-01-01", time: "12:00:00", zone: "+08:00", latitude: 30, longitude: 120 },
        }),
        `${kind} 离线应 fail-closed（不得以近似/夹具冒充）`,
      ).toThrow();
    }
    // allowedcharts(离线) 与真值表同源，且不会出现「全 true」的虚假声明
    const offline = allowedChartsOffline().Result as Record<string, boolean>;
    expect(Object.keys(offline).sort()).toEqual([...OFFLINE_PORTED_KINDS].sort());
    expect(Object.values(offline).every((v) => v === true)).toBe(true);
  });
});

describe("T11 · D1/T3：clientPanels 两张集合由真值表派生", () => {
  it("NATIVE_PANEL_KINDS / CLIENT_ENGINE_KINDS 等于真值表对应列", () => {
    expect([...CLIENT_PANEL_KINDS].sort(), "clientPanels.NATIVE_PANEL_KINDS 与真值表 panel 行漂移").toEqual(
      [...NATIVE_PANEL_KINDS].sort(),
    );
    expect(
      [...CLIENT_PANEL_ENGINE_KINDS].sort(),
      "clientPanels.CLIENT_ENGINE_KINDS 与真值表 client-engine 行漂移",
    ).toEqual([...TABLE_CLIENT_ENGINE_KINDS].sort());
  });

  it("isClientComputedKind 同时遵守真值表与平台（已接入网页 RPC 的面板自算两端短路）", () => {
    for (const kind of ["heluo", "zhengchuan", "guice", "xiaoliuren", "feigong"]) {
      setNative(false);
      expect(isClientComputedKind(kind), `${kind} 网页端应建空壳盘由面板经真实 RPC 自算`).toBe(true);
      setNative(true);
      expect(isClientComputedKind(kind), `${kind} 在原生端应建空壳盘由面板自算`).toBe(true);
    }
    // 仍由正式后端建盘的 panel kind：网页端不得短路
    setNative(false);
    expect(isClientComputedKind("solararc")).toBe(false);
    for (const kind of ["bazi", "astrology", "canping", "chart3d", "shaozi", "shusuan", "tieban"]) {
      setNative(true);
      expect(isClientComputedKind(kind), `${kind} 走原生建盘，不得被客户端短路`).toBe(false);
    }
    for (const kind of CLIENT_STANDALONE_MODULES.map((m) => m.kind)) {
      setNative(false);
      expect(isClientComputedKind(kind), `客户端独立模块 ${kind} 两端都应自算`).toBe(true);
    }
  });
});

describe("T11 · D5/D6：目录 coverage 收口（不得「标 complete-core 却点不动」）", () => {
  const allModules = [...COMPLETE_MODULE_DIRECTORY, ...CLIENT_STANDALONE_MODULES, ...baseModules];

  it("complete-core ⇔ 原生端真的可达（真值表里有扣得住的实现）", () => {
    for (const module of allModules) {
      const row = kindCapability(module.kind);
      expect(row, `目录 kind ${module.kind} 未在能力真值表登记`).toBeTruthy();
      const reachable = Boolean(row && (row.nativeBuild === true || row.nativeEntry !== "none"));
      if (module.coverage === "complete-core") {
        expect(reachable, `${module.kind} 标 complete-core 但原生端不可达（死入口）`).toBe(true);
      }
      expect(
        module.coverage,
        `${module.kind} 的 coverage 未经真值表收口（应调用 withTruthfulCoverage）`,
      ).toBe(truthfulCoverage(module.kind, module.coverage));
    }
  });

  it("D5 四个未声明通用建盘入口的 kind 已降级且给出边界说明", () => {
    for (const kind of ["germany", "analysis", "synastry", "composite"]) {
      const module = COMPLETE_MODULE_DIRECTORY.find((m) => m.kind === kind);
      expect(module, kind).toBeTruthy();
      expect(module!.coverage, `${kind} 的通用入口未声明却标 ${module!.coverage}`).toBe("partial-core");
      expect(module!.coverageNote || "", `${kind} 缺少真实边界说明`).toMatch(/未接入|不可|无独立计算通道|无原生建盘/);
    }
  });

  it("D5 第五个（qizhengkin）：契约全段上线后走 calculate_chart 并标 complete-core", () => {
    const module = COMPLETE_MODULE_DIRECTORY.find((m) => m.kind === "qizhengkin");
    expect(module, "qizhengkin").toBeTruthy();
    // 不再由面板自调 qizheng/natal；与其余契约技法同走 calculate_chart。
    expect(NATIVE_PANEL_KINDS.has("qizhengkin"), "qizhengkin 已改为契约建盘").toBe(false);
    expect(kindCapability("qizhengkin")?.endpoint).toBe("calculate_chart");
    setNative(true);
    expect(isClientComputedKind("qizhengkin"), "原生端走正式建盘链路").toBe(false);
    setNative(false);
    expect(isClientComputedKind("qizhengkin"), "网页端走正式后端链路").toBe(false);
    expect(module!.coverage).toBe("complete-core");
    expect(module!.coverageNote || "").toMatch(/12\/12|金标|神煞|大运/);
    expect(module!.coverageNote || "").toMatch(/真实排盘结果|真实结果呈现/);
  });

  it("不可达 kind 的 coverageNote 必须写明缺什么（不得只写「尚未取得」）", () => {
    for (const module of allModules) {
      if (module.coverage === "complete-core") continue;
      const row = kindCapability(module.kind);
      if (!row || row.nativeEntry !== "none") continue;
      expect(
        (module.coverageNote || "").length,
        `${module.kind} 本端无实现，却没有任何边界说明`,
      ).toBeGreaterThan(20);
    }
  });
});

describe("T4 · 数算入口：能自算的打通，不能自算的继续显式拒绝", () => {
  const birthChart = (kind: string) =>
    ({
      kind,
      name: kind,
      params: {
        date: "2003-11-28", time: "16:30:25", zone: "+08:00",
        latitude: 28.66, longitude: 121.43, gender: "male",
      },
      coreVersion: "client-interactive-1.0",
      calculatedAt: "2026-10-18",
      result: {},
    }) as any;

  it("主邵子、数算旧别名与铁板两端都走真实建盘", () => {
    for (const kind of ["shaozi", "shusuan", "tieban"]) {
      expect(NATIVE_PANEL_KINDS.has(kind)).toBe(false);
      expect(NATIVE_BUILD_KINDS.has(kind)).toBe(true);
      setNative(true); expect(isClientComputedKind(kind)).toBe(false);
      setNative(false); expect(isClientComputedKind(kind)).toBe(false);
    }
  });

  it("ModuleResults 为 shusuan / tieban 渲出真实 ShuSuanBoard（不是通用兜底）", async () => {
    for (const kind of ["shusuan", "tieban"]) {
      const { container, unmount } = await renderWorkspace(
        React.createElement(ModuleResults, { chart: birthChart(kind) }),
      );
      expect(
        container.querySelector(".shusuan-page-root"),
        `${kind} 没有渲出 ShuSuanBoard（仍是通用结果块）`,
      ).toBeTruthy();
      // 九技法 Rail 真实存在
      expect(within(screen.getByRole("navigation", { name: "数算技法导航" })).getAllByRole("tab").length, kind).toBe(9);
      unmount();
    }
  });

  it("shusuan：默认主邵子，无结果时明确未取数", async () => {
    await renderWorkspace(React.createElement(ModuleResults, { chart: birthChart("shusuan") }));
    expect(screen.getByRole("tab", { name: "邵子神数" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByLabelText("邵子神数盘面")).toBeVisible();
  });

  it("tieban：有真实生辰时由本地金标历法推导四柱，无生辰时显式「未取数」，均不造条文", async () => {
    const { unmount } = await renderWorkspace(React.createElement(ModuleResults, { chart: birthChart("tieban") }));
    const panel = screen.getByLabelText("铁板神数框架层");
    expect(panel).toBeVisible();
    // 出生时间齐全 → offlineBazi 金标历法推导真实四柱（不再因空壳 result 永远未取数）。
    expect(panel.textContent).toMatch(/四柱来源：本地八字历法引擎换算/);
    expect(panel.textContent).not.toMatch(/兄弟八人|父年\s*\d|4165|5165/);
    unmount();

    const noBirth = birthChart("tieban");
    noBirth.params = { gender: "male" };
    await renderWorkspace(React.createElement(ModuleResults, { chart: noBirth }));
    const emptyPanel = screen.getByLabelText("铁板神数框架层");
    expect(emptyPanel.textContent).toMatch(/未取数/);
    expect(emptyPanel.textContent).not.toMatch(/兄弟八人|父年\s*\d|4165|5165/);
  });

  it("建盘闸：shusuan/tieban 实际提交出生建盘请求", async () => {
    const openResult = vi.fn();
    const { result } = renderHook(() =>
      useTechniqueCalculation({
        modules: COMPLETE_MODULE_DIRECTORY,
        chart: null as any,
        activeProfile: {
          date: "2003-11-28", time: "16:30:25", zone: "+08:00",
          latitude: 28.66, longitude: 121.43, gender: "male", name: "甲", cityName: "台州",
        } as any,
        setKind: vi.fn(), setMobileView: vi.fn(), setShowTimeEdit: vi.fn(),
        setCoordinatesCollapsed: vi.fn(), setWorkspaceWide: vi.fn(),
        setNotice: vi.fn(), openResult,
      }),
    );
    setNative(true);
    act(() => result.current.triggerTechnique("shusuan"));
    act(() => result.current.triggerTechnique("tieban"));
    await act(async () => {});
    for (const kind of ["shusuan", "tieban"]) expect(mocks.publicApi).toHaveBeenCalledWith("/charts/calculate", "POST", expect.objectContaining({kind, params:expect.objectContaining({date:"2003-11-28"})}));
  });

  it("四个 kinastro 派别已进入原生建盘白名单，目录标 complete-core", () => {
    for (const kind of ["fendjing", "beiji", "nanji", "chunzi"]) {
      expect(NATIVE_PANEL_KINDS.has(kind), `${kind} 走 calculate-chart，不是 panel-only`).toBe(false);
      setNative(true);
      expect(isClientComputedKind(kind), `${kind} 不得伪装成本地客户端引擎`).toBe(false);
      const row = kindCapability(kind);
      expect(row?.nativeBuild, kind).toBe(true);
      expect(row?.nativeEntry, kind).toBe("calculate-chart");
      expect(row?.endpoint, kind).toBe("calculate_chart");
      const module = COMPLETE_MODULE_DIRECTORY.find((m) => m.kind === kind)!;
      expect(module.coverageNote || "", kind).toMatch(/真实结果呈现|实算/);
      expect(module.coverage, kind).toBe("complete-core");
    }
  });

  it("四个派别结果缺段时在 ShuSuanBoard 内显式未取数，不出示例盘", async () => {
    await renderWorkspace(React.createElement(ModuleResults, { chart: birthChart("fendjing") }));
    expect(screen.getByText(/鬼谷分定经原生结果未取数/)).toBeVisible();
    expect(screen.queryByText(/白玉离垢格|癸甲/)).toBeNull();
  });
});

describe("T7 · 塔罗 internal 端点：剩余孤儿不得「看起来能用」", () => {
  const INTERNAL = [
    "tarot/etteilla-reading",
    "tarot/oracle52-reading",
    "tarot/oracle36-reading",
    "tarot/marseille-pairs",
    "tarot/reading-core",
    "tarot/spread-draw",
  ];
  const CONSUMED = [
    "tarot/complete-core-reading",
    "tarot/bota-full-report",
    "tarot/etteilla-full-report",
    "tarot/oracle36-full-report",
    "tarot/oracle52-full-report",
    "tarot/historical-full-report",
    "tarot/card-meaning",
    "tarot/verdict",
    "tarot/timing",
    "tarot/opening-of-key",
  ];

  it("Rust 侧把它们登记进 INTERNAL_TAROT_ENDPOINTS 并经 get_backend_info 自报", () => {
    const source = readFileSync(RUST_LIB, "utf8");
    const header = "const INTERNAL_TAROT_ENDPOINTS: &[&str] = &[";
    const start = source.indexOf(header);
    expect(start, "lib.rs 缺少 INTERNAL_TAROT_ENDPOINTS 登记").toBeGreaterThan(-1);
    const end = source.indexOf("\n];", start);
    const body = source.slice(start, end);
    for (const endpoint of INTERNAL) {
      expect(body.includes(`"${endpoint}"`), `${endpoint} 未登记为 internal`).toBe(true);
    }
    expect(source.includes('"internalEndpoints": INTERNAL_TAROT_ENDPOINTS'), "get_backend_info 未自报 internal 端点").toBe(true);
  });

  it("剩余 internal 端点在 web/src 里零消费者（真值表自身除外）", () => {
    const files = collectSourceFiles(WEB_SRC).filter(
      (file) => !file.endsWith(join("platform", "nativeCapabilities.ts")),
    );
    for (const endpoint of INTERNAL) {
      const hits = files.filter((file) => readFileSync(file, "utf8").includes(endpoint));
      expect(hits.map((f) => f.replace(REPO, "")), `${endpoint} 已有前端消费者，请从 INTERNAL 列表移除并接线`).toEqual([]);
    }
  });

  it("前端真正消费的端点各有真实调用处，且与剩余 internal 列表不重叠", () => {
    const fullReport = readFileSync(
      resolve(WEB_SRC, "renderers/tarot/starqueNativeContract.ts"),
      "utf8",
    );
    const fineGrained = readFileSync(
      resolve(WEB_SRC, "platform/tarot/nativeFineGrained.ts"),
      "utf8",
    );
    const fullReportEndpoints = CONSUMED.slice(0, 6);
    const fineGrainedEndpoints = CONSUMED.slice(6);
    for (const endpoint of fullReportEndpoints) {
      expect(fullReport.includes(`"${endpoint}"`), `${endpoint} 是前端真实消费端点，不得删除`).toBe(true);
    }
    for (const endpoint of fineGrainedEndpoints) {
      expect(fineGrained.includes(`"${endpoint}"`), `${endpoint} 应由细分端点适配器真实调用`).toBe(true);
    }
    for (const endpoint of CONSUMED) {
      expect(INTERNAL.includes(endpoint), `${endpoint} 不得同时被登记为 internal`).toBe(false);
    }
  });

  it("fixtures_engine 只在测试里编译（潜伏造假引信已摘除）", () => {
    const lib = readFileSync(RUST_LIB, "utf8");
    expect(
      /#\[cfg\(test\)\]\s*(#\[[^\]]+\]\s*)*pub mod fixtures_engine;/.test(lib),
      "fixtures_engine 必须带 #[cfg(test)]，否则会把录制夹具编进生产二进制",
    ).toBe(true);
    const rustSources = readdirSync(resolve(REPO, "web/src-tauri/src")).filter((n) => n.endsWith(".rs"));
    const referencing = rustSources.filter((name) => {
      const text = readFileSync(resolve(REPO, "web/src-tauri/src", name), "utf8");
      return name !== "fixtures_engine.rs" && /fixtures_engine::/.test(text);
    });
    expect(referencing.sort(), "fixtures_engine 只允许被测试文件引用").toEqual(["tests.rs"]);
  });
});

describe("T12 · 死扇出已删除；能力登记 API 保留且 fail-closed", () => {
  it("pythonBackendHub 不再导出 universalPost / setGlobalBackendMode / serviceHandlers", () => {
    const exported = backendHub as unknown as Record<string, unknown>;
    for (const dead of ["universalPost", "setGlobalBackendMode", "serviceHandlers", "getGlobalBackendMode"]) {
      expect(dead in exported, `${dead} 是零调用死代码，应已删除`).toBe(false);
    }
    for (const kept of ["getAllowedChartKinds", "inspectUniversalHub", "describeCapabilityRegistry"]) {
      expect(typeof exported[kept], `能力登记 API ${kept} 必须保留`).toBe("function");
    }
  });

  it("getAllowedChartKinds：网页端返回离线真值表，不与原生能力混淆", async () => {
    setNative(false);
    const table = await backendHub.getAllowedChartKinds();
    expect(Object.keys(table).sort()).toEqual([...OFFLINE_PORTED_KINDS].sort());
    expect(table.natal, "网页端不得声称能算 natal").not.toBe(true);
  });

  it("getAllowedChartKinds：原生端调真实 allowedcharts，失败时抛错而不回落到离线表", async () => {
    setNative(true);
    mocks.nativeInvoke.mockImplementationOnce(async (cmd: string, args: any) => {
      expect(cmd).toBe("chart_rpc");
      expect(args?.action).toBe("allowedcharts");
      return { ResultCode: 0, Result: { natal: true, bazi: true } };
    });
    await expect(backendHub.getAllowedChartKinds()).resolves.toEqual({ natal: true, bazi: true });

    setNative(true);
    mocks.nativeInvoke.mockImplementationOnce(async () => ({ err: "native unavailable" }));
    await expect(
      backendHub.getAllowedChartKinds(),
      "原生能力表取不到时必须抛错——回落到离线表就是把「本机算不了」伪装成「算得了」",
    ).rejects.toThrow(/allowedcharts|原生/);
  });

  it("inspectUniversalHub 的能力清单全部派生自真值表（没有第二份手写清单）", async () => {
    const status = await backendHub.inspectUniversalHub();
    expect([...status.nativeBuildKinds].sort()).toEqual([...NATIVE_BUILD_KINDS].sort());
    expect([...status.nativePanelKinds].sort()).toEqual([...NATIVE_PANEL_KINDS].sort());
    expect([...status.offlineKinds].sort()).toEqual([...OFFLINE_PORTED_KINDS].sort());
    expect(status.registeredEndpoints).toContain("allowedcharts");
  });
});

it("数算首次建盘使用白名单偏好并隔离另一技法的同名选项", async () => {
 localStorage.setItem("horosa.shusuan.settings.v1",JSON.stringify({version:1,values:{tiebanMethod:"suanpan",tiebanDayunSteps:12,zhengchuanSchool:"xinyi",siblingsInfo:"不得跨盘复用"}}));
 const openResult=vi.fn();
 const {result}=renderHook(()=>useTechniqueCalculation({modules:COMPLETE_MODULE_DIRECTORY,
 chart:{kind:"bazi",name:"来源",params:{date:"1990-01-01",time:"12:00:00",zone:"+08:00",gender:"male",latitude:30,longitude:120,options:{method:"来自其它技法",siblingsInfo:"上一人"}},result:{}} as any,
 activeProfile:{date:"1990-01-01",time:"12:00:00",zone:"+08:00",latitude:30,longitude:120,gender:"male",name:"合成"} as any,
 setKind:vi.fn(),setMobileView:vi.fn(),setShowTimeEdit:vi.fn(),setCoordinatesCollapsed:vi.fn(),setWorkspaceWide:vi.fn(),setNotice:vi.fn(),openResult}));
 await act(async()=>result.current.triggerTechnique("tieban"));
 const body=(mocks.publicApi.mock.calls as any[]).at(-1)?.[2] as any;
 expect(body.params.options).toMatchObject({method:"suanpan",dayunSteps:12});
 expect(body.params.options).not.toHaveProperty("siblingsInfo");
 localStorage.removeItem("horosa.shusuan.settings.v1");
});
