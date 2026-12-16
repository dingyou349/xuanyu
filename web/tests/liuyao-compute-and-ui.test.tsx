import { chooseSelectValue } from "./helpers/select";
import React from "react";
import { beforeEach, describe, expect, it, afterEach, vi } from "vitest";
import { writeStudioPinnedSidebar, writeStudioViewMode } from "../src/hooks/useStudioPreferences";
import { stubLiuyaoDesktop } from "./helpers/liuyaoDesktop";
beforeEach(() => { stubLiuyaoDesktop(); });
afterEach(() => { vi.unstubAllGlobals(); });
beforeEach(() => { writeStudioViewMode("liuyao", "pro"); writeStudioPinnedSidebar("liuyao", true); });
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { computeLiuyaoCase } from "../src/platform/liuyao/compute";
import { castByNumber, castLiuyao } from "../src/platform/liuyao/adapter";
import { LiuYaoNativeBoard } from "../src/renderers/liuyao/LiuYaoNativeBoard";
import oracle from "./fixtures/liuyao-original-source-oracle.json";

/**
 * 六爻端到端：起卦 → 原版引擎分析 → 真实工作台渲染。
 * 引擎与金标见 liuyao-original-source-parity.test.ts（1088 组原版全字段）。
 */
const timeSample = (oracle.timeCasting as any[])[0].nongli;

describe("六爻计算入口", () => {
  it("时间卦：使用原版 nongli 时与 buildTimeGua 金标一致，并输出完整装卦", () => {
    const expected = (oracle.timeCasting as any[])[0];
    const computed = computeLiuyaoCase({
      date: "2026-10-17",
      time: "12:00:00",
      nongli: timeSample,
      castMode: "time",
    });
    expect(computed.ok).toBe(true);
    expect(computed.cast?.lines).toEqual(expected.lines);
    expect(computed.cast?.moving).toEqual([expected.moving]);
    expect(computed.analysis!.yaos).toHaveLength(6);
    expect(computed.analysis!.palaceType!.palace).toBeTruthy();
    expect(computed.analysis!.yongShen).toBeTruthy();
  });

  it("摇卦/蓍草/数字/手动均走同一原版引擎", () => {
    const coins = computeLiuyaoCase({
      date: "2026-10-17", time: "12:00:00", castMode: "coins",
      coinFaces: "111,001,100,110,100,000",
    });
    expect(coins.ok).toBe(true);
    // 111=老阳(动) 001=少阳 100=少阳 110=少阴 100=少阳 000=老阴(动) → 水天需
    expect(coins.cast?.lines).toEqual([1, 1, 1, 0, 1, 0]);
    expect(coins.cast?.moving).toEqual([1, 6]);
    expect(coins.cast?.guaName).toBe("水天需");
    expect(coins.analysis!.yaos).toHaveLength(6);

    const manual = computeLiuyaoCase({
      date: "2026-10-17", time: "12:00:00", castMode: "manual",
      lines: "1,1,1,0,0,0", moving: "2",
    });
    expect(manual.ok).toBe(true);
    expect(manual.cast?.guaName).toBe("地天泰");

    const number = computeLiuyaoCase({ date: "2026-10-17", time: "12:00:00", castMode: "number", numberValue: 123456 });
    expect(number.ok).toBe(true);
    // 原版默认 numGuaDongYao=-1（附加时辰动爻）：(6+15+时支序6+1)%6-1=3 → 第 4 爻
    expect(number.cast?.moving).toEqual([4]);
    // 纯数字公式（不附加时辰）：21%6-1=2 → 第 3 爻
    expect(castByNumber(123456).moving).toEqual([3]);
  });

  it("缺少起课时间时明确拒绝，不返回示例盘", () => {
    const computed = computeLiuyaoCase({ castMode: "time" });
    expect(computed.ok).toBe(false);
    expect(computed.error).toMatch(/需要真实出生\/起课时间/);
    expect(computed.analysis).toBeUndefined();
  });

  it("表单目录选项写进 params.options，引擎与面板同口径读取", () => {
    const computed = computeLiuyaoCase({
      date: "2026-10-17",
      time: "12:00:00",
      options: { castMode: "manual", lines: "1,1,1,0,0,0", moving: "2" },
    });
    expect(computed.ok).toBe(true);
    expect(computed.cast?.mode).toBe("manual");
    expect(computed.cast?.guaName).toBe("地天泰");
    expect(computed.cast?.moving).toEqual([2]);
  });
});

describe("六爻 fail-closed：起卦输入缺失/非法一律报错，绝不静默随机", () => {
  it("蓍草缺 6 个有效余数时返回明确错误，不随机成卦", () => {
    const missing = computeLiuyaoCase({ date: "2026-10-17", time: "12:00:00", castMode: "yarrow" });
    expect(missing.ok).toBe(false);
    expect(missing.error).toBe("蓍草六次余数必须为 6 个有效数值");
    expect(missing.cast).toBeUndefined();
    expect(missing.analysis).toBeUndefined();

    const short = computeLiuyaoCase({ date: "2026-10-17", time: "12:00:00", castMode: "yarrow", yarrowRolls: "1,4,8" });
    expect(short.ok).toBe(false);
    expect(short.error).toBe("蓍草六次余数必须为 6 个有效数值");
    expect(short.analysis).toBeUndefined();

    const notNumber = computeLiuyaoCase({ date: "2026-10-17", time: "12:00:00", castMode: "yarrow", yarrowRolls: "1,4,8,13,x,2" });
    expect(notNumber.ok).toBe(false);
    expect(notNumber.error).toBe("蓍草六次余数必须为 6 个有效数值");

    expect(castLiuyao({ mode: "yarrow" }).ok).toBe(false);
    expect(castLiuyao({ mode: "yarrow", yarrowRolls: [1, 2, 3] }).ok).toBe(false);
    expect(castLiuyao({ mode: "yarrow", yarrowRolls: [1, 2, 3, 4, 5, 6] }).ok).toBe(true);
    expect(castLiuyao({ mode: "yarrow", yarrowRolls: [1, 2, 3, 4, 5, 6] }).error).toBeUndefined();
  });

  it("蓍草余数合法时结果确定（同输入两次同盘），与 0-15 概率表一致", () => {
    const input = { date: "2026-10-17", time: "12:00:00", castMode: "yarrow" as const, yarrowRolls: "1,4,8,13,2,7" };
    const first = computeLiuyaoCase(input);
    const second = computeLiuyaoCase(input);
    expect(first.ok).toBe(true);
    expect(first.cast?.lines).toEqual([1, 1, 0, 0, 1, 1]);
    expect(first.cast?.moving).toEqual([1, 5]);
    expect(second.cast?.lines).toEqual(first.cast?.lines);
    expect(second.cast?.moving).toEqual(first.cast?.moving);
    expect(second.analysis!.yaos).toHaveLength(6);
  });
});

describe("六爻真实工作台", () => {
  const chart = {
    kind: "guazhan",
    name: "六爻",
    params: { date: "2026-10-17", time: "12:00:00", zone: "+08:00", castMode: "manual", lines: "1,1,1,0,0,0", moving: "2" },
    result: {},
  };

  /** 右栏六页签（概览/装卦/断诀/占类/参考/卦辞）：原版 6 个 TabPane 同名同序，移动端一次只渲当前页。 */
  const openPanel = (label: string) => fireEvent.click(screen.getByRole("tab", { name: label }));

  it("右栏为六页签，且与原版 TabPane 同名同序", async () => {
    render(<LiuYaoNativeBoard chart={chart} />);
    const tablist = await screen.findByRole("tablist", { name: "六爻页签" });
    const labels = Array.from(tablist.querySelectorAll('[role="tab"]')).map((el) => el.textContent || "");
    expect(labels).toEqual(["概览", "装卦", "断诀", "占类", "参考", "卦辞"]);
  });

  it("渲染卦名、装卦表（六神/纳甲/六亲/世应）、用神与断诀", async () => {
    render(<LiuYaoNativeBoard chart={chart} />);
    // 默认「概览」：卦名 + 用神 + 世应/六亲汇总
    expect(await screen.findAllByText(/地天泰/)).not.toHaveLength(0);
    const yong = screen.getByRole("region", { name: "用神、原神、忌神与仇神" });
    expect(yong).toHaveTextContent(/自身\/综合运势（世）.*取 3 爻/);
    expect(screen.getByLabelText("六爻概览汇总")).toBeTruthy();
    openPanel("装卦");
    const table = await screen.findByRole("table", { name: "六爻装卦表" });
    expect(table.querySelectorAll("tbody tr")).toHaveLength(6);
    expect(screen.getAllByText(/世|应/).length).toBeGreaterThan(0);
    // 初爻为阳（乾下），上爻为阴（坤上）：表格按上→初排列
    const rows = Array.from(table.querySelectorAll("tbody tr")).map((tr) => tr.textContent || "");
    expect(rows[5]).toMatch(/阳/);
    expect(rows[0]).toMatch(/阴/);
    openPanel("断诀");
    expect(screen.getByText(/断诀：/)).toBeTruthy();
  });

  it("切换起卦方式为摇卦后，按输入铜钱重算并显示动爻", async () => {
    render(<LiuYaoNativeBoard chart={{ ...chart, params: { date: "2026-10-17", time: "12:00:00", zone: "+08:00" } }} />);
    await screen.findByRole("tablist", { name: "六爻页签" });
    chooseSelectValue("六爻起卦方式", "coins");
    const coinsInput = screen.getByLabelText("六爻铜钱背面");
    fireEvent.change(coinsInput, { target: { value: "111,001,100,110,100,000" } });
    await waitFor(() => expect(screen.getByRole("region", { name: "六爻概览汇总" }))
      .toHaveTextContent(/2 爻发动 · 第 1、6 爻/));
    expect(screen.getAllByText(/水天需/).length).toBeGreaterThan(0);
  });

  it("缺时间时不渲染任何盘面，只显示明确原因", async () => {
    render(<LiuYaoNativeBoard chart={{ kind: "guazhan", params: {} }} />);
    expect(await screen.findByRole("alert")).toHaveTextContent(/需要真实出生\/起课时间/);
    expect(screen.queryByRole("table", { name: "六爻装卦表" })).toBeNull();
    expect(screen.queryByText(/地天泰/)).toBeNull();
  });

  it("表单目录选项（params.options）在面板上生效：起卦方式与报数均按表单", async () => {
    render(
      <LiuYaoNativeBoard
        chart={{
          kind: "guazhan",
          params: { date: "2026-10-17", time: "12:00:00", zone: "+08:00", options: { castMode: "number", numberValue: "123456" } },
        }}
      />,
    );
    expect(screen.getByLabelText("六爻起卦方式")).toHaveAttribute("data-value", "number");
    expect((screen.getByLabelText("六爻报数") as HTMLInputElement).value).toBe("123456");
    // 数字卦附加时辰动爻：(6+15+时支序6+1)%6-1=3 → 第 4 爻
    expect(await screen.findByRole("region", { name: "六爻概览汇总" }))
      .toHaveTextContent(/1 爻发动 · 第 4 爻/);
  });

  it("面板内交互仍可覆盖表单 options（不被旧选项回灌）", async () => {
    render(
      <LiuYaoNativeBoard
        chart={{
          kind: "guazhan",
          params: { date: "2026-10-17", time: "12:00:00", zone: "+08:00", options: { castMode: "manual", lines: "1,1,1,0,0,0", moving: "2" } },
        }}
      />,
    );
    await screen.findAllByText(/地天泰/);
    expect(screen.getAllByText(/地天泰/).length).toBeGreaterThan(0);
    fireEvent.change(screen.getByLabelText("六爻线值"), { target: { value: "1,0,1,0,1,0" } });
    await waitFor(() => expect(screen.getAllByText(/水火既济/).length).toBeGreaterThan(0));
    expect(screen.queryByText(/地天泰/)).toBeNull();
  });

  it("蓍草 options 但无余数时面板明确报错，不随机出卦", async () => {
    render(
      <LiuYaoNativeBoard
        chart={{
          kind: "guazhan",
          params: { date: "2026-10-17", time: "12:00:00", zone: "+08:00", options: { castMode: "yarrow" } },
        }}
      />,
    );
    expect(screen.getByLabelText("六爻起卦方式")).toHaveAttribute("data-value", "yarrow");
    expect(await screen.findByRole("alert")).toHaveTextContent(/蓍草六次余数必须为 6 个有效数值/);
    expect(screen.queryByRole("table", { name: "六爻装卦表" })).toBeNull();
  });

  it("摇卦铜钱输入非法（数量/格式不对）时明确报错，不改盘不猜卦", async () => {
    render(<LiuYaoNativeBoard chart={{ ...chart, params: { date: "2026-10-17", time: "12:00:00", zone: "+08:00" } }} />);
    await screen.findByRole("tablist", { name: "六爻页签" });
    chooseSelectValue("六爻起卦方式", "coins");
    fireEvent.change(screen.getByLabelText("六爻铜钱背面"), { target: { value: "111,001" } });
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent(/摇卦需要 6 爻，每爻 3 枚铜钱/));
    expect(screen.queryByRole("table", { name: "六爻装卦表" })).toBeNull();
  });
});
