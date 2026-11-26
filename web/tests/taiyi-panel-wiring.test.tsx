import fs from "node:fs";
import path from "node:path";
import React from "react";
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { TaiYiNativeBoard } from "../src/renderers/taiyi/TaiYiNativeBoard";
import { computeTaiyiPan } from "../src/platform/taiyi/compute";

// 网页通道：面板不再因 `isTauri()` 硬门停用，而是经 invokeUniversalBackendRpc
// 走 /api/v1/predict/native。测试锁定生产信封（ResultCode/Result/可信标记）。
vi.mock("../src/platform/tauriBridge", () => ({
  isTauri: () => false,
  invokeUniversalBackendRpc: vi.fn(async (_endpoint: string, payload: any) => {
    if (payload?.method === "computeTaiyiNayin") {
      return { ResultCode: 0, completeTechniqueAvailable: false,
        Result: { pillar: "年", ganzhi: "甲子", nayin: "海中金", element: "金" } };
    }
    if (payload?.method === "computeGeju") {
      return { ResultCode: 0, completeTechniqueAvailable: false, Result: [] };
    }
    if (payload?.method === "computeTaiyiShuli") {
      return { ResultCode: 0, completeTechniqueAvailable: false,
        Result: { yinYang: "阳", home: ["长数"], away: ["长数"], set: ["长数"] } };
    }
    return { ResultCode: -1, message: "unexpected method" };
  }),
}));

/**
 * 太乙「孤儿面板」定案护栏（报告 Top3）。
 *
 * 定案＝①接线 + ②删除死壳：
 * - `TaiYiSourceDerivedPanel`（原版太乙核 Rust 对验）此前只被 `renderers/TaiYiBoard.tsx` 引用，
 *   而 `kind==="taiyi"` 只走 `TaiYiNativeBoard` → 该段从未出现在界面上。现已接进工作台。
 * - `renderers/TaiYiBoard.tsx` 删除：它的字段（主算/客算/十六宫/干支）全部与工作台重复，
 *   且 `hostGuestRule`（「格局定论」banner）全仓没有任何生产者，`chart.result` 也不是
 *   `kind==="taiyi"` 的数据通路 → 无真实数据源可接，留着只会误导。
 */

const CHART = { kind: "taiyi", name: "太乙", params: { date: "2026-10-17", time: "12:00:00", style: 3, tn: 0 } };

describe("太乙工作台 · 孤儿面板接线", () => {
  it("工作台渲染「太乙概览」段，读数为本盘真实结果（与 computeTaiyiPan 同值）", async () => {
    const expected = computeTaiyiPan({ date: "2026-10-17", time: "12:00:00", style: 3, tn: 0 });
    expect(expected.ok).toBe(true);
    const pan = expected.pan as any;

    render(<TaiYiNativeBoard chart={CHART} />);
    const overview = await screen.findByLabelText("太乙概览");
    const text = overview.textContent || "";

    const row = (label: string) => within(overview).getByText(label, { selector: "dt" }).parentElement;
    expect(row("局式")).toHaveTextContent(pan.kook.text);
    expect(row("太乙落宫")).toHaveTextContent(pan.taiyiPalace);
    expect(row("文昌")).toHaveTextContent(pan.skyeyes);
    expect(row("主算")).toHaveTextContent(String(pan.homeCal));
    expect(row("客算")).toHaveTextContent(String(pan.awayCal));
    expect(row("定算")).toHaveTextContent(String(pan.setCal));
    expect(row("主大将 / 客大将 / 定大将")).toHaveTextContent(`${pan.homeGeneral} / ${pan.awayGeneral} / ${pan.setGeneral}`);
    // 不写死任何读数：换盘读数随之变化
    expect(text).not.toMatch(/示例|示意|待补/);
  });

  it("来源派生段（原版太乙核 Rust 对验）真实挂在工作台里，而非只在死代码里", async () => {
    render(<TaiYiNativeBoard chart={CHART} />);
    expect(screen.queryByLabelText("太乙纳音、数理与格局详解")).toBeNull();
    fireEvent.click(screen.getByRole("tab", { name: "断法" }));
    const detail = await screen.findByLabelText("太乙纳音、数理与格局详解");
    expect(detail).not.toHaveTextContent(/原生内核|ResultCode|字段实算/);
    // 网页通道经生产信封取到真实内核结果（不再因无 Tauri 而停用）。
    expect((await screen.findByLabelText("太乙纳音")).textContent).toContain("海中金");
  });

  it("断法/数理两段仍在（十六宫、三垣、数理、格局、纳音均为原版核输出）", async () => {
    render(<TaiYiNativeBoard chart={CHART} />);
    fireEvent.click(screen.getByRole("tab", { name: "十六宫" }));
    expect(await screen.findByRole("table", { name: "太乙十六宫" })).toBeTruthy();
    fireEvent.click(screen.getByRole("tab", { name: "断法" }));
    expect(screen.getByLabelText("太乙断法")).toBeTruthy();
    expect(screen.getByLabelText("太乙数理格局")).toBeTruthy();
  });

  it("死壳已删除：TaiYiBoard.tsx 不存在，且全仓无任何 import/export 引用", () => {
    const webRoot = path.resolve(__dirname, "..");
    expect(fs.existsSync(path.join(webRoot, "src/renderers/TaiYiBoard.tsx"))).toBe(false);

    const offenders: string[] = [];
    const walk = (dir: string) => {
      fs.readdirSync(dir, { withFileTypes: true }).forEach((entry) => {
        if (entry.name === "node_modules" || entry.name === "dist" || entry.name.startsWith(".")) return;
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          walk(full);
          return;
        }
        if (!/\.(ts|tsx|js|jsx)$/.test(entry.name)) return;
        const text = fs.readFileSync(full, "utf8");
        if (/from\s+["'][^"']*\/TaiYiBoard["']/.test(text)) {
          offenders.push(path.relative(webRoot, full));
        }
      });
    };
    walk(path.join(webRoot, "src"));
    walk(path.join(webRoot, "tests"));
    expect(offenders).toEqual([]);
  });
});
