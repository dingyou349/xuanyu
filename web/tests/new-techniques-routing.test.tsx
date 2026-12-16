import { renderWorkspace } from "./helpers/render-workspace";
import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";

const tauri = vi.hoisted(() => ({ active: true }));
vi.mock("../src/platform/tauriBridge", () => ({
  isTauri: () => tauri.active,
  invokeUniversalBackendRpc: vi.fn(async () => ({ ResultCode: 0, Result: {} })),
  calculateChartNative: vi.fn(async () => ({})),
}));
vi.mock("../src/platform/publicApi", () => ({
  fetchChartKinds: vi.fn(async () => []),
}));

import { ModuleResults } from "../src/ModuleResults";
import { isClientComputedKind } from "../src/platform/clientPanels";
import { CLIENT_STANDALONE_MODULES } from "../src/components/module-form/moduleConstants";
import { COMPLETE_MODULE_DIRECTORY } from "../src/components/module-form/completeModuleDirectory";
import { METAPHYSICAL_REALMS } from "../src/domainRegistry";
import { TECHNIQUE_MENU } from "../src/design/techniqueMenu";

/**
 * 新移植技法的菜单可达性：统摄法 / 小成图（「卜·其他」cnyibu 下）
 * 必须注册成客户端独立模块（原生端建空壳盘、面板本地自算），并被 ModuleResults 真实路由。
 * 未接线时：CLIENT_STANDALONE 无该 kind（列表里搜不到）且 ModuleResults 落到通用兜底。
 */
const KINDS = ["tongshefa", "xiaochengtu", "yizhangjing", "suzhan", "sanshi", "zeri"] as const;
// 仅周易六爻与古筮簇内的四法（三式/择日各有自己的簇）
const ICHING_KINDS = ["tongshefa", "xiaochengtu", "yizhangjing", "suzhan"] as const;

beforeEach(() => {
  tauri.active = true;
});

describe("卜 · 其他子技法使用共享工作台", () => {
  const entries = TECHNIQUE_MENU.find(item => item.id === "cnyibu")!.subtabs!;

  it.each(entries)("$label 在桌面挂载填满容器的共享工作台", async ({ kind }) => {
    const result = kind === "geomancy" ? { reading: { figures16: Array.from({ length: 16 }, () => ({ nameZh: "道路", dots: [1, 1, 1, 1] })) } } :
      kind === "jinkou" ? { rows: [{ ganZhi: "甲子" }] } : {};
    const { container } = await renderWorkspace(<ModuleResults chart={{ kind, name: "布局样例",
      params: { date: "1990-01-01", time: "12:00:00", zone: "+08:00", latitude: 30, longitude: 120 }, result } as any}
      onRecalculate={vi.fn()} />);
    expect(container.querySelector('.xy-workbench[data-workbench-height="fill"]')).toBeInTheDocument();
  });
});

describe("其他卜三法：皇极轨策 / 小六壬 / 飞宫小奇门", () => {
  const EXTRA_KINDS = ["guice", "xiaoliuren", "feigong"] as const;

  it("三法均登记为原生面板自算，并带真实来源说明", () => {
    for (const kind of EXTRA_KINDS) {
      expect(isClientComputedKind(kind), kind).toBe(true);
      const entry = COMPLETE_MODULE_DIRECTORY.find((m) => m.kind === kind);
      expect(entry, kind).toBeTruthy();
      expect(entry!.coverage, kind).toBe("partial-core");
      expect(entry!.coverageNote || "", kind).toMatch(/已支持|真实结果呈现/);
    }
  });

  it("ModuleResults 分别路由到三块真实面板（不再落入通用兜底）", async () => {
    const { unmount } = await renderWorkspace(<ModuleResults chart={{ kind: "guice", params: {}, result: {} } as any} />);
    expect(screen.getByLabelText("皇极轨策结果")).toBeTruthy();
    expect(screen.getByLabelText("轨策设置")).toBeTruthy();
    unmount();

    await renderWorkspace(<ModuleResults chart={{ kind: "xiaoliuren", params: {}, result: {} } as any} />);
    expect(screen.getByLabelText("小六壬结果")).toBeTruthy();
    expect(screen.getByLabelText("小六壬流派")).toBeTruthy();
  });

  it("飞宫小奇门路由到完整工作台", async () => {
    await renderWorkspace(<ModuleResults chart={{ kind: "feigong", params: {}, result: {} } as any} />);
    expect(screen.getByLabelText("飞宫小奇门结果")).toBeTruthy();
    expect(screen.getByLabelText("飞宫起支")).toBeTruthy();
  });
});

describe("统摄法 / 小成图路由与目录", () => {
  it("两个新技法都在客户端独立模块目录中（原生端建空壳盘自算）", () => {
    for (const kind of KINDS) {
      const entry = CLIENT_STANDALONE_MODULES.find((m) => m.kind === kind);
      expect(entry, kind).toBeTruthy();
      expect(entry!.label.length, kind).toBeGreaterThan(0);
      expect(entry!.coverageNote?.length, kind).toBeGreaterThan(0);
      expect(isClientComputedKind(kind), kind).toBe(true);
    }
  });

  it("统摄法：ModuleResults 渲染真实盘面（非通用兜底）", async () => {
    const { container } = await renderWorkspace(
      <ModuleResults chart={{ kind: "tongshefa", params: {}, result: {} } as any} />,
    );
    expect(container.querySelector('[aria-label="统摄法真实排盘"]')).toBeTruthy();
  });

  it("小成图：ModuleResults 渲染真实面板（非通用兜底）", async () => {
    await renderWorkspace(<ModuleResults chart={{ kind: "xiaochengtu", params: {}, result: {} } as any} />);
    expect(screen.getByLabelText("小成图工作台")).toBeTruthy();
    expect(screen.getByLabelText("起卦法")).toBeTruthy();
  });

  it("演禽：ModuleResults 渲染真实圆形演禽盘（本地纯历法引擎）", async () => {
    const { container } = await renderWorkspace(
      <ModuleResults chart={{ kind: "xianqin", params: { date: "2008-01-01", time: "12:30:00" }, result: {} } as any} />,
    );
    expect(container.querySelector('[aria-label="圆形演禽盘"]')).toBeTruthy();
  });

  it("一掌经：ModuleResults 渲染真实面板（非通用兜底）", async () => {
    await renderWorkspace(<ModuleResults chart={{ kind: "yizhangjing", params: { date: "1985-06-20", time: "08:00:00" }, result: {} } as any} />);
    expect(screen.getByTestId("yizhangjing-panel")).toBeTruthy();
  });

  it("宿占：ModuleResults 渲染真实宿盘（非通用兜底）", async () => {
    await renderWorkspace(
      <ModuleResults
        chart={{ kind: "suzhan", params: { date: "2003-11-28", time: "16:30:25", zone: "+08:00", longitude: 121.25, latitude: 20.65 }, result: {} } as any}
      />,
    );
    expect(screen.getByLabelText("宿盘（宿占）")).toBeTruthy();
  });

  it("三式合一：ModuleResults 渲染真实三式面板", async () => {
    await renderWorkspace(
      <ModuleResults
        chart={{ kind: "sanshi", params: { date: "2026-10-17", time: "12:00:00", zone: "+08:00", latitude: 31.23, longitude: 121.47 }, result: {} } as any}
      />,
    );
    expect(screen.getByLabelText("三式合一")).toBeTruthy();
  });

  it.each([
    ["tianxing", "天星择日工作台"], ["qimenzeri", "奇门择日工作台"],
    ["huanglizeri", "黄历择日工作台"], ["bazizeri", "八字择日工作台"],
    ["taiyizeri", "太乙择日工作台"], ["ziweizeri", "紫微择日工作台"],
    ["liurengzeri", "六壬择日工作台"], ["sanshizeri", "三式择日工作台"],
    ["qizhengzeri", "七政择日工作台"], ["indiazeri", "印度择日工作台"],
  ])("择日：宿主选择 %s 时挂载对应的真实工作台", async (variant, workspace) => {
    await renderWorkspace(
      <ModuleResults
        chart={{ kind: "zeri", params: { date: "2026-10-17", time: "12:00:00", zone: "+08:00" }, result: {} } as any}
        variant={variant}
      />,
    );
    expect(screen.getByLabelText(workspace)).toBeTruthy();
    expect(screen.queryByText(/尚未支持|尚未移植/)).toBeNull();
  });

  it("择日挂在「时宪历法与真日」簇", () => {
    const cosmos = (METAPHYSICAL_REALMS as any[]).find((d) => d.id === "cosmos");
    const almanac = (cosmos?.clusters || []).find((c: any) => c.id === "almanac");
    expect(almanac.kinds).toContain("zeri");
  });

  it("三式合一在「上古三式绝学」簇", () => {
    const oracle = (METAPHYSICAL_REALMS as any[]).find((d) => d.id === "oracle");
    const sanshiCluster = (oracle?.clusters || []).find((c: any) => c.id === "sanshi");
    expect(sanshiCluster.kinds).toContain("sanshi");
  });

  it("四技法在领域导航（周易六爻与古筮 cluster）可达", () => {
    const oracle = (METAPHYSICAL_REALMS as any[]).find((d) => d.id === "oracle");
    const iching = (oracle?.clusters || []).find((c: any) => c.id === "iching");
    expect(iching).toBeTruthy();
    for (const kind of ICHING_KINDS) {
      expect(iching.kinds, kind).toContain(kind);
    }
  });
});
