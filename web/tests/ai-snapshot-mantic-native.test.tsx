import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";

/**
 * 卜术族快照 · feigong（飞宫小奇门，task-17）。
 *
 * 该键的快照文本由 **Rust 侧`buildFeiGongSnapshotText` 的逐字端口**生成，面板经
 * `cnyibu/feigong-original-native` 的 `snapshot` family 取回，并与盘面共用同一冻结起支。
 * 因此本文件用原生 RPC mock 走「真实结果 → 落库」链路；另行覆盖「非原生环境不落库」，
 * 证明不落任何示例/半截文本。
 *
 * 独立成文件的原因：本文件需要 mock `platform/tauriBridge`，若与 mantic 主测试同文件，
 * 会把 TaiYiSourceDerivedPanel 等依赖 tauriBridge 的面板一起改道，污染其他用例。
 */
vi.mock("../src/platform/tauriBridge", () => ({
  isTauri: vi.fn(),
  invokeUniversalBackendRpc: vi.fn(),
}));

import { FeiGongNativePanel } from "../src/renderers/FeiGongNativePanel";
import { isTauri, invokeUniversalBackendRpc } from "../src/platform/tauriBridge";
import { __resetTechniqueSnapshots, loadTechniqueSnapshot, techniqueSnapshotAvailability } from "../src/ai/techniqueSnapshots";
import { __resetAiSnapshots } from "../src/ai/snapshotRegistry";

const rpc = vi.mocked(invokeUniversalBackendRpc);
const SNAPSHOT = "[问事]\n所问:求财\n\n[起局]\n起支:午 · 冬至后阳遁\n\n[宫位]\n九宫十全：坎一宫 青龙·建星·杜门";

const row = {
  qiZhi: "午",
  longGong: 9,
  jianZhi: "申",
  dayGan: "甲",
  dayZhi: "子",
  tianGan: { zhongGong: ["戊", "癸"] },
  baMen: { menGong: { 休: 2 }, gongMen: { "1": "杜" } },
  yuanShen: { 子: "青龙" },
  tianXing: { 子: "建" },
};

afterEach(() => {
  vi.unstubAllGlobals();
});
beforeEach(() => {
  vi.resetAllMocks();
  localStorage.clear();
  __resetTechniqueSnapshots();
  __resetAiSnapshots();
  vi.mocked(isTauri).mockReturnValue(true);
  rpc.mockImplementation(async (method, req) => {
    expect(method).toBe("cnyibu/feigong-original-native");
    const { family, method: fn, args } = req as any;
    let result: any;
    switch (`${family}/${fn}`) {
      case "ju/resolveQiZhi":
        result = "午";
        break;
      case "ju/buildJu":
        result = { ...row, qiZhi: args[0].zhi, dayGan: args[0].dayGan, dayZhi: args[0].dayZhi };
        break;
      case "ju/mingGong":
        result = { gong: 8, adjusted: 23, digit: 8, flags: [] };
        break;
      case "ju/liuNian":
        result = Array.from({ length: 12 }, (_, i) => ({ age: i + 1, zhi: "子", gong: 1, shen: "青龙", xing: "建", men: "杜" }));
        break;
      case "ju/liuYue":
        result = { monthNum: args[0].monthNum, zhi: "寅", gong: 8, shen: "天刑", xing: "满", men: "景" };
        break;
      case "duan/zhuKe":
        result = { zhuGong: 9, keGong: 1, text: "主客" };
        break;
      case "duan/yingQi":
        result = { zhongGong: ["戊", "癸"], shi: "定时", note: "中宫戊癸合" };
        break;
      case "duan/shiXiangKey":
        result = { hint: "求财看金匮" };
        break;
      case "duan/xingDuan":
        result = { xing: args[0], alias: args[1] === "yi" ? "贵人" : "河魁", text: "逐字原文" };
        break;
      case "duan/gongDuan":
        result = {
          gong: args[1],
          gua: "坎",
          wuxing: "水",
          gan: ["甲"],
          men: "杜",
          menDuan: { ti: "诸事不利", ge: "只宜逃避" },
          zhis: [{ zhi: "子", shen: "青龙", xing: "建", shenDuan: { text: "喜庆" }, xingDuan: { text: "建星" }, he: "丑", chong: "午" }],
        };
        break;
      case "snapshot/buildFeiGongSnapshotText":
        result = SNAPSHOT;
        break;
      default:
        throw new Error(`unexpected original FeiGong Rust function ${family}/${fn}`);
    }
    return { ResultCode: 0, Result: result, completeModuleAvailable: false } as any;
  });
});

describe("卜术族快照 · feigong（飞宫小奇门）", () => {
  it("真实整盘完成后落库：键=feigong，正文=Rust 快照端口输出（逐字）", async () => {
    render(<FeiGongNativePanel />);
    fireEvent.change(screen.getByLabelText("飞宫起局方法"), { target: { value: "manualNum" } });
    fireEvent.click(screen.getByRole("button", { name: "起局与排全盘" }));
    await waitFor(() => expect(loadTechniqueSnapshot("feigong")).toBeTruthy());
    const record = loadTechniqueSnapshot("feigong")!;
    expect(record.content).toBe(SNAPSHOT); // 与 Rust 端口输出逐字一致，面板不另排版
    expect(record.meta).toEqual({ tab: "飞宫盘" });
  });

  it("网页本地服务失败时不落库：显式未取数，且没有任何快照", async () => {
    vi.mocked(isTauri).mockReturnValue(false);
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("connect ECONNREFUSED")));
    render(<FeiGongNativePanel />);
    fireEvent.click(screen.getByRole("button", { name: "起局与排全盘" }));
    await waitFor(() => expect(screen.getByText(/未取数/)).toBeTruthy());
    expect(loadTechniqueSnapshot("feigong")).toBeNull();
    expect(techniqueSnapshotAvailability("feigong")).toBe("missing");
    expect(rpc).not.toHaveBeenCalled();
  });
});
