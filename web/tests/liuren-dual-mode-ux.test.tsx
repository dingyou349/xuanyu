import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import {
  LIUREN_PINNED_SIDEBAR_STORAGE_KEY,
  LIUREN_VIEW_MODE_STORAGE_KEY,
  LIUREN_WUXING_TINT_STORAGE_KEY,
  LiuRenStudio,
} from "../src/renderers/liuren/LiuRenStudio";
import { calculateChartNative } from "../src/platform/tauriBridge";

vi.mock("../src/platform/tauriBridge", () => ({ calculateChartNative: vi.fn() }));

const liureng = {
  nongli: {
    year: "己巳",
    monthGanZi: "丙子",
    dayGanZi: "丙寅",
    time: "甲午",
    solarTime: "1990-01-01 11:53:54",
  },
  fourColumns: {
    year: { ganzi: "己巳" },
    month: { ganzi: "丙子" },
    day: { ganzi: "丙寅" },
    time: { ganzi: "甲午" },
  },
  xun: { 旬首: "甲子", 旬空: "戌亥" },
  gods: {},
  godsYear: { taisui1: {} },
  godsMonth: {},
  godsGan: {},
  godsZi: {},
};

const astro = {
  isDiurnal: true,
  objects: [
    { id: "Sun", sign: "Sagittarius", lon: 267, lonspeed: 1 },
    { id: "Moon", sign: "Taurus", lon: 42, lonspeed: 13 },
    { id: "Mercury", sign: "Sagittarius", lon: 250, lonspeed: -0.2 },
    { id: "Venus", sign: "Scorpio", lon: 231, lonspeed: 1.2 },
    { id: "Mars", sign: "Cancer", lon: 99, lonspeed: 0.5 },
    { id: "Jupiter", sign: "Gemini", lon: 78, lonspeed: -0.1 },
    { id: "Saturn", sign: "Capricorn", lon: 275, lonspeed: 0.1 },
  ],
};

const chart = {
  kind: "liureng-gods",
  name: "六壬",
  params: {
    date: "1990-01-01",
    time: "12:00:00",
    zone: "+08:00",
    latitude: 26.0666667,
    longitude: 119.3166667,
    gender: "male",
  },
};

beforeEach(() => {
  window.localStorage.clear();
  vi.mocked(calculateChartNative).mockReset();
  vi.mocked(calculateChartNative).mockImplementation(async ({ kind }: any) =>
    kind === "astrology" ? { result: { chart: astro } } : { result: { liureng } },
  );
});

describe("大六壬双视角工作台（简明断事 + 专业研课）", () => {
  it("默认进入简明断事：呈现传课独立台、带地盘微标的十二宫式盘，并支持快捷问事切换与六壬速识", async () => {
    render(<LiuRenStudio chart={chart as any} />);
    const board = await screen.findByRole("region", { name: "六壬方盘" });

    // 四课与三传独立台
    const sike = screen.getByLabelText("四课");
    expect(sike).toHaveTextContent("我之表");
    expect(sike).toHaveTextContent("事之表");
    expect(sike.textContent).toMatch(/下贼上|上克下/);

    const sanchuan = screen.getByLabelText("三传");
    expect(sanchuan).toHaveTextContent("发用");
    expect(sanchuan).toHaveTextContent("空戌");

    // 中庭朱印与地盘微标
    expect(board).toHaveTextContent("重审");
    expect(board).toHaveTextContent("寅将加午");
    expect(within(board).getByTitle("地盘 午")).toHaveTextContent("午");

    // 右栏课象直断快捷切换占事类型
    expect(screen.getByRole("tab", { name: "课象直断" })).toHaveAttribute("aria-selected", "true");
    fireEvent.click(screen.getByRole("button", { name: "财运" }));
    expect(screen.getByRole("tabpanel")).toHaveTextContent("财运 · 断事要点");
    expect(screen.getByRole("tabpanel")).toHaveTextContent("主用神");

    // 切至「六壬速识」并点击天将卡片反亮盘面
    fireEvent.click(screen.getByRole("tab", { name: "六壬速识" }));
    const guidePanel = screen.getByRole("tabpanel");
    expect(guidePanel).toHaveTextContent("一分钟看懂大六壬");
    fireEvent.click(within(guidePanel).getByRole("button", { name: /青龙/ }));
    expect(screen.getByTestId("liuren-inspector-card")).toHaveTextContent("青龙");
  });

  it("全盘默认直接可点（无需先开取象），点击宫位或三传均弹出含神将古义的宫神精判卡并联动冲合宫位", async () => {
    render(<LiuRenStudio chart={chart as any} />);
    const board = await screen.findByRole("region", { name: "六壬方盘" });

    // 直接点击地盘午（天盘寅）
    const house = within(board).getByRole("button", { name: /地盘午，天盘寅/ });
    expect(house).not.toBeDisabled();
    fireEvent.click(house);

    // 精判卡呈现神将临盘古义与类象
    const inspector = screen.getByTestId("liuren-inspector-card");
    expect(inspector).toHaveTextContent("天盘 寅");
    expect(inspector).toHaveTextContent("功曹");
    expect(inspector).toHaveTextContent("神将临盘古义");
    expect(inspector).toHaveTextContent("类象与断用");

    // 关联宫位（寅申相冲）在式盘上联动标出「冲」
    const chongHouse = within(board).getByRole("button", { name: /天盘申/ });
    expect(chongHouse.className).toContain("is-related");
    expect(chongHouse).toHaveTextContent("冲");
  });

  it("专业研课持久化、一键固定参数栏、五行染色及 5 组专业主栏完整覆盖原 8 面板真值", async () => {
    render(<LiuRenStudio chart={chart as any} />);
    await screen.findByRole("region", { name: "六壬方盘" });

    // 切至专业研课并持久化
    fireEvent.click(screen.getByRole("radio", { name: "专业研课" }));
    expect(localStorage.getItem(LIUREN_VIEW_MODE_STORAGE_KEY)).toBe("pro");

    // 一键固定参数栏切三栏 & 分类筛选
    fireEvent.click(screen.getByRole("button", { name: "固定参数栏" }));
    expect(localStorage.getItem(LIUREN_PINNED_SIDEBAR_STORAGE_KEY)).toBe("1");
    expect(screen.getAllByRole("button", { name: "收起参数栏" }).length).toBeGreaterThan(0);

    fireEvent.click(screen.getByRole("button", { name: "口径" }));
    expect(screen.getByRole("combobox", { name: "贵人体系" })).toBeInTheDocument();
    expect(screen.getByRole("combobox", { name: "涉害取舍" })).toBeInTheDocument();

    // 五行色开关
    fireEvent.click(screen.getByRole("button", { name: "五行色" }));
    expect(localStorage.getItem(LIUREN_WUXING_TINT_STORAGE_KEY)).toBe("1");

    // 专业 5 组主栏切换与神煞反亮盘面
    const proTabs = within(screen.getByRole("tablist", { name: "六壬右栏面板" })).getAllByRole("tab");
    expect(proTabs.map((t) => t.textContent)).toEqual([
      "课格·毕法",
      "占断·应期",
      "神煞·空遁",
      "取象·传系",
      "详参·七政",
    ]);

    fireEvent.click(screen.getByRole("tab", { name: "神煞·空遁" }));
    const shenshaPanel = screen.getByRole("tabpanel");
    expect(shenshaPanel).toHaveTextContent("三传旺衰");
    expect(shenshaPanel).toHaveTextContent("空亡真假与落空");
    expect(shenshaPanel).toHaveTextContent("常用神煞");

    // 点击神煞方块反亮盘面并触发精判卡
    const firstGod = within(shenshaPanel).getAllByRole("button", { name: /驿马|日禄|天马/ })[0];
    if (firstGod) {
      fireEvent.click(firstGod);
      expect(screen.getByTestId("liuren-inspector-card")).toBeInTheDocument();
    }
  });
});
