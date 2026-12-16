import { describe, expect, it, vi, beforeEach } from "vitest";
import { act, render, screen, waitFor, fireEvent, cleanup, within } from "@testing-library/react";
import { chooseSelectOption } from "./helpers/select";

/**
 * 辅助菜单·十二串宫（原版 commtools/CuanGong12.js 的说明页 + 查询页）。
 *
 * 数据与算法来自 Rust 里逐函数移植的原版 Java Gong12Helper（金标由真实 JDK 执行原版
 * Java 代码导出，见 src-tauri/test-data/gong12-oracle.json 与 auxiliary_gong12 的 5 项测试）。
 * 本文件核销移动端的接线口径：
 * - 未连接原生后端时**必须**显式说明并把算法归因讲清楚，绝不显示示意表；
 * - 连接后按原版的「太岁基点」22 个入参查询，四列（干/支/干苏/支苏）与说明页两张原版表都渲染；
 * - 请求参数沿用原版字段名「干支」。
 */
const native = {
  active: false,
  rpc: vi.fn(),
};

vi.mock("../src/platform/tauriBridge", () => ({
  isTauri: () => native.active,
  invokeUniversalBackendRpc: (...args: any[]) => native.rpc(...args),
}));

import { Gong12Board } from "../src/renderers/auxiliary/Gong12Board";
import { GONG12_INPUTS } from "../src/renderers/auxiliary/gong12";

const CATALOG = {
  stars: [
    { name: "太岁", event: "主无论好坏，问题放大化。" },
    { name: "太阳", event: "主吉庆，吉利，喜庆。" },
    { name: "丧门", event: "主死丧，泛指一切不顺利。" },
  ],
  starSu: [
    { name: "太岁土", event: "太岁压运非福即祸。", mind: "稳重老练，城府较深。" },
    { name: "青龙木", event: "青龙是喜神。", mind: "仁慈善良，温和亲善。" },
    { name: "丧门土", event: "丧门是哭星。", mind: "倔强固执，木讷小性。" },
  ],
  starTypeSu: { 命硬星: "白虎，大耗，丧门，吊客", 走马星: "青龙" },
  gods: [{ zhi: "寅", gods: ["太岁", "伏尸", "剑锋"], star: "天柱星", gua: "艮-土-东北" }],
  ganTongZi: { 甲: "寅", 乙: "卯", 丙: "巳" },
};

const QUERY = {
  basis: "午",
  干: [{ name: "紫微", event: "泛指一切吉庆。" }],
  支: [{ name: "大耗", event: "主失财、耗损。" }],
  干苏: [{ name: "贵神土", event: "贵神压运事吉祥。", mind: "雍容华贵。" }],
  支苏: [{ name: "白虎金", event: "白虎当头坐，无灾也有祸。", mind: "暴躁急性。" }],
};

describe("十二串宫（辅助菜单）接线", () => {
  beforeEach(() => {
    cleanup();
    native.active = false;
    native.rpc.mockReset();
  });

  it("本地服务不可达时如实报错，不渲染任何串宫表", async () => {
    native.rpc.mockRejectedValue(new Error("本地预测服务不可达（common/gong12gods）"));
    render(<Gong12Board chart={{ params: {} }} />);
    await waitFor(() => expect(screen.getByText(/本地预测服务不可达/)).toBeTruthy());
    expect(screen.queryByText("太岁土")).toBeNull();
    expect(native.rpc).toHaveBeenCalledWith("common/gong12gods", {});
  });

  it("说明页渲染原版两张表（苏国圣串宫星 + 星类 + 金镖门串宫星）", async () => {
    native.active = true;
    native.rpc.mockImplementation(async (endpoint: string) => {
      if (endpoint === "common/gong12gods") return { ResultCode: 0, Result: CATALOG };
      throw new Error(`未预期的端点 ${endpoint}`);
    });
    render(<Gong12Board chart={{ params: {} }} />);

    await waitFor(() => expect(screen.getByText("苏国圣十二串宫")).toBeTruthy());
    expect(native.rpc).toHaveBeenCalledWith("common/gong12gods", {});
    expect(screen.getByText("太岁土：")).toBeTruthy();
    expect(screen.getByText(/太岁压运非福即祸/)).toBeTruthy();
    expect(screen.getByText("命硬星：")).toBeTruthy();
    expect(screen.getByText("金镖门十二串宫")).toBeTruthy();
    expect(screen.getByText("太岁：")).toBeTruthy();
    // 额外的宫位神煞与卦位仍可展开查看
    fireEvent.click(screen.getByText("宫位神煞与卦位"));
    expect(screen.getByText(/天柱星/)).toBeTruthy();
  });

  it("查询页以 22 个原版基点查询，并把「干支」字段与四列结果如实呈现", async () => {
    native.active = true;
    native.rpc.mockImplementation(async (endpoint: string, payload: any) => {
      if (endpoint === "common/gong12gods") return { ResultCode: 0, Result: CATALOG };
      if (endpoint === "common/gong12") {
        expect(payload).toEqual({ 干支: "午" });
        return { ResultCode: 0, Result: { gong12: QUERY } };
      }
      throw new Error(`未预期的端点 ${endpoint}`);
    });

    render(<Gong12Board chart={{ params: {} }} />);
    await waitFor(() => expect(screen.getByText("苏国圣十二串宫")).toBeTruthy());

    fireEvent.click(screen.getByRole("tab", { name: "查询" }));
    expect(GONG12_INPUTS).toHaveLength(22);
    expect(GONG12_INPUTS).toEqual([
      ...Array.from("子丑寅卯辰巳午未申酉戌亥"),
      ...Array.from("甲乙丙丁戊己庚辛壬癸"),
    ]);

    chooseSelectOption("太岁基点", "午");
    await waitFor(() => expect(screen.getByText("紫微")).toBeTruthy());

    // 四列结果：干/支（金镖门）与干苏/支苏（苏国圣）
    expect(screen.getByText("紫微")).toBeTruthy();
    expect(screen.getByText("大耗")).toBeTruthy();
    expect(screen.getByText("贵神土")).toBeTruthy();
    expect(screen.getByText("白虎金")).toBeTruthy();

    // 星曜旁的浮层完整显示苏国圣的事件与性情断语。
    const star = screen.getByRole("button", { name: /子：\s*白虎金/ });
    fireEvent.click(star);
    const reading = await screen.findByRole("dialog", { name: "白虎金" });
    expect(within(reading).getByText("白虎当头坐，无灾也有祸。")).toBeTruthy();
    expect(within(reading).getByText("暴躁急性。")).toBeTruthy();
    expect(star).toHaveAttribute("aria-expanded", "true");
  });

  it("基点连续变化时只显示最新查询结果", async () => {
    const pending: Record<string, (value: unknown) => void> = {};
    native.rpc.mockImplementation((endpoint: string, payload: { 干支?: string }) => {
      if (endpoint === "common/gong12gods") return Promise.resolve({ ResultCode: 0, Result: CATALOG });
      return new Promise((resolve) => { pending[payload.干支!] = resolve; });
    });
    render(<Gong12Board chart={{ params: {} }} />);
    fireEvent.click(screen.getByRole("tab", { name: "查询" }));
    chooseSelectOption("太岁基点", "子");
    chooseSelectOption("太岁基点", "午");
    await act(async () => pending["午"]({ ResultCode: 0, Result: { gong12: QUERY } }));
    expect(screen.getByText("紫微")).toBeTruthy();
    await act(async () => pending["子"]({ ResultCode: 0, Result: { gong12: { ...QUERY, 干: [{ name: "过期结果", event: "" }] } } }));
    expect(screen.queryByText("过期结果")).toBeNull();
    expect(screen.getByText("紫微")).toBeTruthy();
  });

  it("原生返回异常时不静默，局面保持为空并报错", async () => {
    native.active = true;
    native.rpc.mockImplementation(async (endpoint: string) => {
      if (endpoint === "common/gong12gods") return { ResultCode: 0, Result: CATALOG };
      return { ResultCode: 1 };
    });
    render(<Gong12Board chart={{ params: {} }} />);
    await waitFor(() => expect(screen.getByText("苏国圣十二串宫")).toBeTruthy());

    fireEvent.click(screen.getByRole("tab", { name: "查询" }));
    chooseSelectOption("太岁基点", "子");
    await waitFor(() => expect(screen.getByText(/十二串宫查询暂未完成/)).toBeTruthy());
    expect(screen.queryByText("紫微")).toBeNull();
  });
});
