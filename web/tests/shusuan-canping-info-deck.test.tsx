import React from "react";
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { ShuSuanInfoDeck } from "../src/renderers/shusuan/ShuSuanInfoDeck";
import source from "../../rust/horosa-shusuan/test-data/shusuan-canping-source-oracle.json";
import annual from "../../rust/horosa-shusuan/test-data/shusuan-canping-annual-source-oracle.json";

/**
 * 参评右栏（P3 缺口 3）：
 *  - 「大运」页签读原生 canping.dayun 数组，不再只有通用文案；
 *  - 「流年」页签挂载 CanpingAnnualNativePanel（真实 Rust 逐岁序列）；
 *  - 无数据时显式「未取数」，不重算、不造数。
 */
const fixture = source.cases[4]!;
const data = fixture.expected as any;

const baseProps = {
  dateStr: "2003-11-28",
  timeStr: "16:30:25",
  gender: "male" as const,
  ke: "初刻",
  useKey: true,
  pillars: [] as Array<{ key: string; label: string; ganzhi: string }>,
  shaozi: {},
  tieban: {},
  fendjing: {},
  heluo: {},
  setActiveTab: () => {},
};

afterEach(cleanup);

describe("参评右栏 · 大运 / 流年", () => {
  it("大运页签渲染真实 canping.dayun 数组与条文", () => {
    render(
      <ShuSuanInfoDeck
        {...baseProps}
        activeSchool="canping"
        activeTab="dayun"
        canping={data}
        canpingRequest={fixture.request}
        pillarSourceLabel="原生盘四柱"
      />,
    );
    const table = screen.getByLabelText("参评原生大运表");
    expect(table.querySelectorAll("tbody tr")).toHaveLength(data.dayun.length);
    const first = data.dayun[0];
    expect(table.textContent).toContain(`${first.ageStart}-${first.ageEnd}`);
    expect(table.textContent).toContain(first.branch);
    expect(screen.getByText(String(first.numShun))).toBeDefined();
    expect(screen.getByText(first.verses.textShun)).toBeDefined();
    expect(screen.getByText(first.verses.textNi)).toBeDefined();
    // 不再显示通用占位文案
    expect(screen.queryByText(/大运每十年一步/)).toBeNull();
  });

  it("大运无数组时显式未取数", () => {
    render(
      <ShuSuanInfoDeck
        {...baseProps}
        activeSchool="canping"
        activeTab="dayun"
        canping={{}}
        canpingRequest={fixture.request}
      />,
    );
    expect(screen.getByRole("status").textContent).toContain("未取数");
    expect(screen.queryByLabelText("参评原生大运表")).toBeNull();
  });

  it("流年页签挂载真实逐岁流年面板（原生 RPC）", () => {
    render(
      <ShuSuanInfoDeck
        {...baseProps}
        activeSchool="canping"
        activeTab="liunian"
        canping={data}
        canpingRequest={annual.cases[0]!.request}
      />,
    );
    expect(screen.getByLabelText("邵子参评原生逐岁流年")).toBeDefined();
    expect(screen.getByRole("button", { name: "计算逐岁流年" })).toBeDefined();
  });

  it("流年缺少原生入参时显式未取数，不发起请求", () => {
    render(
      <ShuSuanInfoDeck
        {...baseProps}
        activeSchool="canping"
        activeTab="liunian"
        canping={{}}
      />,
    );
    expect(screen.getByRole("status").textContent).toContain("未取数");
    expect(screen.queryByRole("button", { name: "计算逐岁流年" })).toBeNull();
  });

  it("四柱来源如实回显（原生 / 本地历法 / 覆写）", () => {
    render(
      <ShuSuanInfoDeck
        {...baseProps}
        activeSchool="canping"
        activeTab="overview"
        canping={data}
        pillarSourceLabel="本地八字历法引擎换算（offlineBazi 样本校验）"
      />,
    );
    expect(screen.getByText("本地八字历法引擎换算（offlineBazi 样本校验）")).toBeDefined();
  });
});
