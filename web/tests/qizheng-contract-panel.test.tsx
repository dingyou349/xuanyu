import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";

/**
 * 七政本命 UI 消费 `qizhengkin` 契约全段：
 * - 本命 chart/planets/houses 驱动盘面；
 * - 年限(dasha)/流时(transit)/择日(electional)/断语(zhangguo)/神煞(shensha)/
 *   宿度(mansions)/契约全段(sections+snapshot) 显示契约真实字段；
 * - 回退 qizheng/natal 时明确提示「盘面数据不完整」，不补造缺段。
 */
const mocks = vi.hoisted(() => ({
  invoke: vi.fn(async (_cmd: string, _args?: any): Promise<any> => ({ ResultCode: 0, Result: {} })),
  saveSnapshot: vi.fn(),
}));

vi.mock("@tauri-apps/api/core", () => ({ invoke: mocks.invoke }));
vi.mock("../src/ai/techniqueSnapshots", () => ({ saveTechniqueSnapshot: mocks.saveSnapshot, invalidateTechniqueSnapshot: vi.fn() }));

import { QiZhengMoiraPanel } from "../src/renderers/qizheng/QiZhengMoiraPanel";
import { QiZhengStudio } from "../src/renderers/qizheng/QiZhengStudio";
import { sourceSignature } from "../src/ai/sourceIdentity";

const PARAMS = {
  date: "1990-01-01",
  time: "12:00:00",
  zone: "+08:00",
  latitude: 39.9,
  longitude: 116.4,
  gender: "male",
};

const CONTRACT_PAN = {
  source: "kinastro",
  engine: "kinastro-qizheng",
  technique: "qizheng",
  title: "七政四余",
  dateStr: "1990-01-01",
  timeStr: "12:00:00",
  gender: "男",
  timezone: 8,
  timezoneText: "UTC+8",
  location: "星阙地点",
  qizheng: {
    chart: {
      julianDay: 2447892.6666666665,
      ascendant: 11.823856520568034,
      ascendantText: "11.82°",
      midheaven: 276.38214038055395,
      midheavenText: "276.38°",
      liming: 342.7785445906367,
      limingText: "342.78°",
      solarMonth: 11,
      hourBranch: 6,
      hourBranchName: "午",
      mingGongBranch: 10,
      mingGongBranchName: "戌",
    },
    bazi: {
      year_pillar: "庚午",
      month_pillar: "戊子",
      day_pillar: "丙寅",
      hour_pillar: "甲午",
    },
    planets: [
      {
        name: "太阳",
        longitude: 280.47443215639436,
        longitudeText: "280.47°",
        latitude: -0.000000144563732,
        latitudeText: "-0.00°",
        signWestern: "摩羯",
        signChinese: "丑宫(星纪)",
        signDegree: 10.474432156394357,
        signDegreeText: "10.47°",
        element: "日",
        retrograde: false,
        status: "顺行",
        palaceIndex: 9,
        mansionName: "室",
        mansionDegree: 0.2969321563943481,
        mansionText: "室0.30°",
        signElement: "土",
        isQidu: true,
        altitude: 26.9,
        altitudeText: "26.90°",
      },
    ],
    houses: [
      {
        index: 0,
        name: "命宫",
        branch: 10,
        branchName: "戌",
        cusp: 0,
        cuspText: "0.00°",
        signWestern: "白羊",
        signChinese: "戌宫(降娄)",
        planets: [],
        shensha: ["岁驾"],
      },
    ],
    shensha: {
      items: [
        { name: "岁驾", branch: 6, category: "中", source: "地支", branchName: "午" },
        { name: "天乙", branch: 10, category: "吉", source: "地支", branchName: "戌" },
      ],
      branchMap: { 午: ["岁驾"], 戌: ["天乙"] },
    },
    dasha: {
      periods: [
        {
          palace_index: 0,
          branch: 10,
          branch_name: "戌",
          palace_name: "命宫",
          lord: "火星",
          years: 7,
          start_age: 0,
          end_age: 6,
          start_year: 1990,
          end_year: 1996,
        },
        {
          palace_index: 1,
          branch: 9,
          branch_name: "酉",
          palace_name: "财帛宫",
          lord: "金星",
          years: 15,
          start_age: 7,
          end_age: 21,
          start_year: 1997,
          end_year: 2011,
        },
      ],
      currentIndex: 1,
      current: {
        palace_index: 1,
        branch: 9,
        branch_name: "酉",
        palace_name: "财帛宫",
        lord: "金星",
        years: 15,
        start_age: 7,
        end_age: 21,
        start_year: 1997,
        end_year: 2011,
      },
      currentAge: 36,
      flowYearBranch: 6,
      flowYearBranchName: "午",
      flowYearPalace: "命宫",
    },
    transit: {
      year: 2026,
      month: 10,
      day: 8,
      hour: 12,
      minute: 0,
      timezone: 8,
      julianDay: 2461300.0,
      planets: [
        {
          name: "太阳",
          longitude: 194.5,
          signChinese: "辰宫(寿星)",
          signDegreeText: "14.50°",
          mansionText: "角1.00°",
          status: "顺行",
        },
      ],
    },
    electional: {
      startDate: "1990-01-01",
      endDate: "1990-01-30",
      criteria: "general",
      criteriaName: "通用",
      bestDate: "1990-01-13",
      ratedDates: [
        {
          date: "1990-01-13",
          weekday: "周日",
          stemBranch: "戊寅",
          score: 75,
          auspiciousStars: ["天德", "月德", "天喜"],
          inauspiciousStars: ["月煞"],
          suitableFor: ["通用"],
          avoid: ["动土"],
        },
      ],
    },
    zhangguo: {
      readings: [
        {
          entry_id: 396,
          star: "月",
          branch: "子",
          gender: "both",
          reading_type: "合格",
          description: "月在子宫，月明斗府，主文章冠世，官居翰苑。",
          note: "补遗格局",
        },
      ],
      patternCount: 128,
      patternsByCategory: {
        日月: [
          {
            pattern_id: 1,
            name: "日居日位",
            pattern_type: "合格",
            category: "日月",
            condition: "太阳在午宫",
            note: "太阳居垣，大贵格",
          },
        ],
      },
    },
    mansions: [
      {
        label: "今制",
        boundaries: [{ name: "角木", animal: "蛟", group: "东方青龙", position: "01°36'16" }],
        planets: [
          {
            name: "太阳",
            element: "日",
            mansion: "室",
            mansionElement: "火",
            mansionDegree: "10°28'28",
            zodiacPosition: "10°28'28",
            altitude: "26.9°",
            status: "顺行",
          },
        ],
      },
      {
        label: "古制",
        boundaries: [{ name: "角木", animal: "蛟", group: "东方青龙", position: "02°10'00" }],
        planets: [
          {
            name: "太阳",
            element: "日",
            mansion: "室",
            mansionElement: "火",
            mansionDegree: "10°10'10",
            zodiacPosition: "10°10'10",
            altitude: "26.9°",
            status: "顺行",
          },
        ],
      },
    ],
    mingGong: { branch: "戌", house: "命宫", planets: [], items: [] },
  },
  sections: [
    { title: "起盘", rows: [{ label: "命宫地支", value: "戌" }, { label: "立命", value: "342.78°" }] },
    { title: "年限", rows: [{ label: "当前年龄", value: 36 }, { label: "流年", value: "午｜命宫" }] },
  ],
  snapshot: "[起盘]\n命宫地支：戌\n立命：342.78°\n\n[年限]\n当前年龄：36\n流年：午｜命宫",
};

const NATAL_FALLBACK = {
  source: "swiss-ephemeris",
  chart: {
    julianDay: 2447892.66,
    ascendant: 11.82,
    ascendantText: "11.82°",
    liming: 342.77,
    limingText: "342.78°",
    mingGongBranchName: "戌",
  },
  planets: [
    {
      id: "Sun",
      name: "太陽",
      label: "日",
      fullName: "太阳",
      longitude: 152.3456,
      mansion: "翼火 12.34°",
      speed: 1.0146,
      mansionName: "翼",
      mansionDegree: 12.34,
    },
  ],
  houses: [],
  qizhengkinContract: {
    mode: "natal-only",
    endpoint: "/charts/calculate",
    fallbackEndpoint: "qizheng/natal",
    reason: "契约端点尚未迁移（HTTP 501：qizhengkin not migrated）",
  },
};

function renderPanel(rootValue: any) {
  return render(
    <QiZhengMoiraPanel
      rootValue={rootValue}
      value={rootValue}
      params={PARAMS}
      snapshotSourceSignature={sourceSignature({ params: PARAMS })}
      transitParams={{ date: "2026-10-08", time: "12:00:00" }}
    />,
  );
}

beforeEach(() => {
  mocks.invoke.mockReset();
  mocks.saveSnapshot.mockReset();
  delete (window as any).__TAURI_INTERNALS__;
});

describe("七政面板 · 契约全段消费", () => {
  it("概览不显示契约口径块，契约数据仍全量消费并写入 snapshot", async () => {
    renderPanel(CONTRACT_PAN);

    // 星阙端没有「契约全段口径」块：界面不输出工程口径。
    expect(screen.queryByLabelText("七政契约全段口径")).toBeNull();
    expect(screen.queryByText(/本命主盘 · 契约全段口径/)).toBeNull();

    // 契约全段可用时不重复请求 qizheng/natal。
    expect(mocks.invoke).not.toHaveBeenCalled();
    await waitFor(() => expect(mocks.saveSnapshot).toHaveBeenCalledWith(
      "qizhengkin",
      expect.stringContaining(CONTRACT_PAN.snapshot),
      expect.objectContaining({ endpoint: "/charts/calculate", tab: "qizhengkin-contract" }),
    ));
  });

  it("年限页显示契约 dasha 12 限结构（当前限/流年/年龄/起止）", () => {
    renderPanel(CONTRACT_PAN);
    fireEvent.click(screen.getByRole("tab", { name: "宫限流年" }));
    fireEvent.click(screen.getByRole("tab", { name: "年限" }));

    const dasha = screen.getByLabelText("大限");
    expect(dasha.textContent).toContain("36");
    expect(dasha.textContent).toContain("财帛宫");
    expect(dasha.textContent).toContain("主 金星");
    expect(dasha.textContent).toContain("午｜命宫");
    expect(dasha.textContent).toContain("1990 ~ 1996");
    expect(within(dasha).getAllByText("命宫").length).toBeGreaterThan(0);
  });

  it("流时页显示契约 transit 真实星曜字段", () => {
    renderPanel(CONTRACT_PAN);
    fireEvent.click(screen.getByRole("tab", { name: "宫限流年" }));
    fireEvent.click(screen.getByRole("tab", { name: "流时" }));

    const transit = within(screen.getByRole("tabpanel", { name: "流时" })).getByLabelText("流时");
    expect(transit.textContent).toContain("2026-10-8 12:0");
    expect(transit.textContent).toContain("太阳");
    expect(transit.textContent).toContain("辰宫(寿星)");
    expect(transit.textContent).toContain("14.50°");
    expect(transit.textContent).toContain("角1.00°");
    expect(transit.textContent).toContain("顺行");
    expect(mocks.invoke).not.toHaveBeenCalled();
  });

  it("择日判据页显示契约 electional 候选日期与吉忌", () => {
    renderPanel(CONTRACT_PAN);
    fireEvent.click(screen.getByRole("tab", { name: "古历择日" }));
    fireEvent.click(screen.getByRole("tab", { name: "择日判据" }));

    const election = screen.getByLabelText("择日");
    expect(election.textContent).toContain("通用");
    expect(election.textContent).toContain("1990-01-13");
    expect(election.textContent).toContain("戊寅");
    expect(election.textContent).toContain("75");
    expect(election.textContent).toContain("天德");
    expect(election.textContent).toContain("月煞");
    expect(election.textContent).toContain("动土");
  });

  it("断语页显示契约 zhangguo 断语与格局计数", () => {
    renderPanel(CONTRACT_PAN);
    fireEvent.click(screen.getByRole("tab", { name: "古历择日" }));
    fireEvent.click(screen.getByRole("tab", { name: "断语" }));

    const zhangguo = screen.getByLabelText("张果断语");
    expect(zhangguo.textContent).toContain("张果星宗断语");
    expect(zhangguo.textContent).toContain("月临子");
    expect(zhangguo.textContent).toContain("合格");
    expect(zhangguo.textContent).toContain("月在子宫");
    expect(zhangguo.textContent).toContain("128");
    expect(zhangguo.textContent).toContain("日居日位");
  });

  it("神煞页显示契约 shensha 按宫支分组", () => {
    renderPanel(CONTRACT_PAN);
    fireEvent.click(screen.getByRole("tab", { name: "神煞宿度" }));
    fireEvent.click(screen.getByRole("tab", { name: "神煞" }));

    const shensha = within(screen.getByRole("tabpanel", { name: "神煞" })).getByLabelText("神煞");
    expect(shensha.textContent).toContain("神煞全表");
    expect(shensha.textContent).toContain("午支（1）");
    expect(shensha.textContent).toContain("岁驾");
    expect(shensha.textContent).toContain("戌支（1）");
    expect(shensha.textContent).toContain("天乙");
  });

  it("宿度页显示契约今制/古制宿界与入宿字段", () => {
    renderPanel(CONTRACT_PAN);
    fireEvent.click(screen.getByRole("tab", { name: "神煞宿度" }));
    fireEvent.click(screen.getByRole("tab", { name: "宿度" }));

    const systems = within(screen.getByRole("tabpanel", { name: "宿度" })).getAllByLabelText("宿度");
    expect(systems).toHaveLength(2);
    expect(systems[0].textContent).toContain("今制");
    expect(systems[0].textContent).toContain("角木 01°36'16");
    expect(systems[0].textContent).toContain("10°28'28");
    expect(systems[0].textContent).toContain("26.9°");
    expect(systems[1].textContent).toContain("古制");
    expect(systems[1].textContent).toContain("02°10'00");
  });

  it("契约全段页签已移除（不向用户展示接口口径）", () => {
    renderPanel(CONTRACT_PAN);
    expect(screen.queryByRole("button", { name: "契约全段" })).toBeNull();
    expect(screen.queryByLabelText("契约段")).toBeNull();
    expect(screen.queryByLabelText("契约快照")).toBeNull();
  });
});

describe("七政面板 · 契约回退路径", () => {
  it("回退本命盘：明确提示盘面数据不完整，本命星曜仍驱动盘面，缺段不伪造", () => {
    renderPanel(NATAL_FALLBACK);

    const banner = screen.getByLabelText("七政盘面数据不完整");
    expect(banner.textContent).toContain("部分盘面数据暂缺");
    expect(banner.textContent).toContain("缺失项显示「暂无数据」");
    // hook 已写入真实本命盘 → 面板不再重复请求，但仍走原 buildQizhengkinSections 落快照。
    expect(mocks.invoke).not.toHaveBeenCalled();
    expect(mocks.saveSnapshot).toHaveBeenCalledWith(
      "qizhengkin",
      expect.any(String),
      expect.objectContaining({ endpoint: "qizheng/natal", tab: "qizhengkin-natal" }),
    );

    fireEvent.click(screen.getByRole("tab", { name: "星度" }));
    const stars = document.querySelector(".qizheng-data-table") as HTMLElement;
    expect(stars.textContent).toContain("152.35");
    expect(stars.textContent).toContain("翼火 12.34°");

    fireEvent.click(screen.getByRole("tab", { name: "宫限流年" }));
    fireEvent.click(screen.getByRole("tab", { name: "年限" }));
    expect(screen.queryByLabelText("契约大限")).toBeNull();
    expect(screen.getByText(/年限 ·/)).toBeTruthy();

    expect(screen.queryByRole("button", { name: "契约全段" })).toBeNull();
  });

  it("契约 snapshot 为空时不写快照（不覆盖旧快照）", () => {
    renderPanel({ ...CONTRACT_PAN, snapshot: "" });
    expect(mocks.saveSnapshot).not.toHaveBeenCalled();
  });
});

describe("七政 Studio · 契约全段", () => {
  it("坚七政在各自的判读页签显示契约字段，AI 快照沿用同一份结果", () => {
    const result = {
      ...CONTRACT_PAN,
      sections: [
        ...CONTRACT_PAN.sections,
        { title: "神煞", rows: [{ label: "午", value: ["岁驾"] }] },
        { title: "张果断语", rows: [{ label: "月临子", value: "合格｜月在子宫，月明斗府" }] },
        { title: "流时", rows: [
          { label: "流时", value: "2026-10-8 12:0" },
          { label: "太阳", value: "星次：辰宫(寿星)；宿度：角1.00°" },
        ] },
        { title: "择日", rows: [{ label: "首选日期", value: "1990-01-13" }] },
        { title: "今制宿度", rows: [{ label: "宿界", value: "角木 01°36′16″" }] },
      ],
    };
    render(
      <QiZhengStudio
        chart={{ kind: "qizhengkin", params: { ...PARAMS, chartStyle: "qizhengkin" }, result } as any}
        result={result}
      />,
    );

    expect(screen.queryByRole("button", { name: "格局档位" })).toBeNull();
    for (const [group, subTab, expected] of [
      ["宫煞", "神煞", "岁驾"],
      ["断语", null, "月在子宫，月明斗府"],
      ["总览", "流时", "2026-10-08 12:00"],
      ["择日", null, "1990-01-13"],
      ["星宿", "宿度", "角木 01°36′16″"],
    ] as const) {
      fireEvent.click(screen.getByRole("tab", { name: group }));
      if (subTab) {
        fireEvent.click(screen.getByRole("tab", { name: subTab }));
      }
      const panelName = subTab ?? group;
      expect(screen.getByRole("tabpanel", { name: panelName })).toHaveTextContent(expected);
      if (subTab === "流时") {
        const panel = within(screen.getByRole("tabpanel", { name: "流时" }));
        expect(panel.getByText("星次", { selector: "dt" })).toBeVisible();
        expect(panel.getByText("辰宫(寿星)")).toBeVisible();
        expect(panel.getByText("角1.00°")).toBeVisible();
      }
    }
    expect(mocks.saveSnapshot).toHaveBeenCalledWith(
      "qizhengkin", result.snapshot, expect.objectContaining({ endpoint: "/charts/calculate" }),
    );
  });
});
