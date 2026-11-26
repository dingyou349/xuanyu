import { beforeEach, describe, expect, it, vi } from "vitest";

const tauri = vi.hoisted(() => ({ active: false }));
vi.mock("../src/platform/tauriBridge", () => ({ isTauri: () => tauri.active }));

import { isClientComputedKind, NATIVE_PANEL_KINDS } from "../src/platform/clientPanels";

/**
 * 「面板自算」路由：
 * 河洛理数 / 神数正传 / 皇极 / 飞宫等已有验收过的 Rust RPC，但未接入
 * calculate_chart 建盘白名单；原生端与已接入网页 RPC 的 kind 都必须建空壳 Chart，
 * 让面板调用自身 RPC，否则已完成的算法永远不可达。
 * 太阳弧等仍由正式后端建盘的 panel kind 在浏览器端不短路。
 */
describe("技法路由：客户端面板自算", () => {
  beforeEach(() => {
    tauri.active = false;
  });

  it("客户端独立模块在两端都走面板自算", () => {
    expect(isClientComputedKind("tarot")).toBe(true);
    expect(isClientComputedKind("fengshui")).toBe(true);
    expect(isClientComputedKind("guazhan")).toBe(true);
    expect(isClientComputedKind("taiyi")).toBe(true);
    expect(isClientComputedKind("liureng-gods")).toBe(true);
  });

  it("主邵子、数算别名与主铁板两端都取得真实建盘结果", () => {
    for(const active of [false,true]) {
      tauri.active=active;
      for(const kind of ["shaozi","shusuan","tieban"]) {
        expect(NATIVE_PANEL_KINDS.has(kind),kind).toBe(false);
        expect(isClientComputedKind(kind),kind).toBe(false);
      }
    }
  });

  it("河洛/正传/皇极/飞宫网页端同样建壳", () => {
    for (const kind of ["heluo", "zhengchuan", "guice", "xiaoliuren", "feigong"]) {
      expect(NATIVE_PANEL_KINDS.has(kind), kind).toBe(true);
      expect(isClientComputedKind(kind), `${kind} 网页端应建壳`).toBe(true);
      tauri.active = true;
      expect(isClientComputedKind(kind), `${kind} 原生端应建壳`).toBe(true);
      tauri.active = false;
    }
    // 仍由正式后端建盘的 panel kind 在浏览器端不短路
    expect(isClientComputedKind("solararc")).toBe(false);
    expect(isClientComputedKind("bazi")).toBe(false);
    expect(isClientComputedKind("astrology")).toBe(false);
    expect(isClientComputedKind("canping")).toBe(false);
  });
});
