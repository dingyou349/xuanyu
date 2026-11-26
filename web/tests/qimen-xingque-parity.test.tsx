import { afterEach, describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent, within } from "@testing-library/react";
import React from "react";
import { QiMenNinePalaceBoard } from "../src/renderers/QiMenNinePalaceBoard";
import { QiMenHeroStrip } from "../src/renderers/qimen/QiMenHeroStrip";
import { computeQimenFull } from "../src/platform/qimen/qimenAdapter";
import { buildQimenBaGongPanelData, buildQimenOverviewSummary } from "../src/platform/qimen/DunJiaBaGongRules";

// 完全复刻用户截图 media_1791623773654_763fe0cb.png 中的标准测试盘
const XINGQUE_DUNJIA_SCREENSHOT_CHART = {
  kind: "qimen",
  params: {
    date: "2026-10-04",
    time: "18:36",
    realSunTime: "18:45",
    options: {
      qimenMode: "时家奇门",
      school: "转盘(排山)",
      qijuMethod: "zhirun",
    },
  },
  result: {
    qijuMethod: "zhirun",
    dateStr: "2026-10-04",
    timeStr: "18:36",
    realSunTime: "18:45",
    modeLabel: "时家·转盘 (置闰)",
    ju: "阴遁六局 上元",
    selected: {
      "排局": "阴遁六局 上元",
      "節氣": "寒露",
      "旬首": "壬",
      "干支": "丙午年 丁酉月 辛亥日 丁酉时",
      "值符值使": {
        "值符星宮": ["天冲", "离"],
        "值使門宮": ["伤门", "离"],
      },
      "旬空": { "日空": "寅卯", "时空": "辰巳" },
      "馬星": { "日马": "巳" },
      "神": {
        "巽": "螣蛇",
        "離": "值符",
        "坤": "九天",
        "震": "太阴",
        "中": "",
        "兌": "九地",
        "艮": "六合",
        "坎": "白虎",
        "乾": "玄武",
      },
      "星": {
        "巽": "天任",
        "離": "天冲",
        "坤": "天辅",
        "震": "天蓬",
        "中": "",
        "兌": "天英",
        "艮": "天心",
        "坎": "天柱",
        "乾": "天芮",
      },
      "門": {
        "巽": "生门",
        "離": "伤门",
        "坤": "杜门",
        "震": "休门",
        "中": "",
        "兌": "景门",
        "艮": "开门",
        "坎": "惊门",
        "乾": "死门",
      },
      "天盤": {
        "巽": "丙",
        "離": "辛",
        "坤": "庚",
        "震": "癸",
        "中": "己",
        "兌": "丁",
        "艮": "戊",
        "坎": "乙",
        "乾": "壬",
      },
      "地盤": {
        "巽": "庚",
        "離": "丁",
        "坤": "壬",
        "震": "辛",
        "中": "己",
        "兌": "乙",
        "艮": "丙",
        "坎": "癸",
        "乾": "戊",
      },
    },
  },
};

describe("QiMenNinePalaceBoard · 星阙端 1:1 遁甲盘面严格对齐测试", () => {
  afterEach(() => {
    localStorage.removeItem("qimenFaAskTopic");
    localStorage.removeItem("qimenShowPatternInterpretation");
  });

  const calculateCase = (options = {}) => {
    const params = { date: "2026-10-04", time: "18:36:00", zone: "+08:00",
      latitude: 30.25, longitude: 120.17, options: { paiPanType: 3, qijuMethod: "zhirun", fengJu: true, ...options } };
    return { kind: "qimen", params, result: computeQimenFull(params) };
  };

  it("用神页以本盘做定位，支持报数和星阙的专题，来回切换保留草稿", () => {
    render(<QiMenNinePalaceBoard chart={calculateCase()} />);
    fireEvent.click(screen.getByRole("tab", { name: "用神" }));
    expect(screen.getByRole("region", { name: "用神定位" })).toHaveTextContent(/日干/);
    const number = screen.getByRole("textbox", { name: "所报数字" });
    fireEvent.change(number, { target: { value: "1234" } });
    expect(screen.getByRole("region", { name: "数字报数" })).toHaveTextContent(/坎1宫.*正北/);
    fireEvent.click(screen.getByRole("radio", { name: "财富" }));
    expect(screen.getByRole("region", { name: "财富七要" })).toHaveTextContent("生门·利润");
    fireEvent.click(screen.getByRole("tab", { name: "神煞" }));
    fireEvent.click(screen.getByRole("tab", { name: "用神" }));
    expect(screen.getByRole("textbox", { name: "所报数字" })).toHaveValue("1234");
    expect(screen.getByRole("radio", { name: "财富" })).toBeChecked();
  });

  it("从盘面直达该宫的真实克应，并即时切换格局释义", () => {
    const chart = calculateCase();
    const recalculate = vi.fn();
    render(<QiMenNinePalaceBoard chart={chart} onRecalculate={recalculate} />);
    expect(screen.getByRole("region", { name: "排盘参数清单" })).toHaveTextContent("已封局");
    const data = buildQimenBaGongPanelData(chart.result.pan, 8);
    fireEvent.click(screen.getByRole("button", { name: /^坎宫详细格局/ }));
    expect(screen.getByRole("tab", { name: /八宫/ })).toHaveAttribute("aria-selected", "true");
    expect(within(screen.getByRole("region", { name: "十干克应" })).getByText(data.tenGanText, { exact: false })).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "奇门演卦" })).toHaveTextContent(data.menFangYiGua || "无");
    const interpretation = screen.getByRole("button", { name: "格局释义" });
    fireEvent.click(interpretation);
    expect(interpretation).toHaveAttribute("aria-pressed", "false");
    fireEvent.click(screen.getByRole("tab", { name: /概览/ }));
    expect(screen.getByRole("region", { name: "全盘吉凶格鉴别" }).querySelector(".pat-desc")).toBeNull();
    expect(recalculate).not.toHaveBeenCalled();
  });

  it("四柱空亡与全盘格局列表读取原版引擎的同一盘", () => {
    const chart = calculateCase({ showAllKong: true });
    render(<QiMenNinePalaceBoard chart={chart} />);
    const header = screen.getByRole("region", { name: "奇门核心指标与表头" });
    const kong = chart.result.pan.allKong;
    for (const pillar of ["年空", "月空", "日空", "时空"]) expect(header).toHaveTextContent(`${pillar}-${kong[pillar]}`);
    const summary = buildQimenOverviewSummary(chart.result.pan)!;
    const patterns = screen.getByRole("region", { name: "全盘吉凶格鉴别" });
    expect(patterns.querySelectorAll(".pattern-item-card.auspicious")).toHaveLength(summary.dun.length + summary.ji.length + Number(Boolean(summary.sanQiDeshi)));
    expect(patterns.querySelectorAll(".pattern-item-card.inauspicious")).toHaveLength(summary.xiong.length);
  });

  it("转盘呈现中宫干合，飞盘呈现中宫实算星神和暗干", () => {
    const turn = calculateCase();
    const grid = () => screen.getByRole("grid", { name: "奇门九宫方阵盘" });
    const { rerender } = render(<QiMenNinePalaceBoard chart={turn} />);
    const centralStem = turn.result.pan.cells.find((cell: any) => cell.isCenter);
    expect(within(grid()).getByTitle(/^中宫天干/)).toHaveTextContent(centralStem.tianGan || centralStem.diGan);
    expect(within(grid()).getByText(/^五合/)).toBeInTheDocument();
    const fly = calculateCase({ school: "飞盘", anGanMode: "manpan_fei", showAnZhi: true });
    rerender(<QiMenNinePalaceBoard chart={fly} />);
    const centralCell = fly.result.pan.cells.find((cell: any) => cell.isCenter);
    const center = within(grid()).getByRole("gridcell", { name: "中宫" });
    expect(center).toHaveTextContent(centralCell.tianXing);
    expect(center).toHaveTextContent(centralCell.god);
    expect(within(grid()).queryAllByTitle("暗干与暗支").length).toBeGreaterThan(0);
  });

  it("部分旧盘的表头只呈现已知资料，公元前日期保留纪年", () => {
    render(<QiMenHeroStrip selected={{}} zhiFuStarGong={[]} zhiShiMenGong={[]} zhiFuPalace="" zhiShiPalace=""
      xunKong={{}} maXing={{}} chartParams={{ date: "-0300-07-05" }} />);
    const header = screen.getByRole("region", { name: "奇门核心指标与表头" });
    expect(header).toHaveTextContent("公元前300年07月05日");
    expect(header).toHaveTextContent(/值符:—\s*值使:—/);
    expect(header).not.toHaveTextContent(/冬至上元|阴遁六局|日空-寅卯/);
  });

  it("完整复现截图表头：日期时间、真太阳时、时家转盘置闰标签、彩色四柱八字、局数值符值使、日空旬首", () => {
    render(<QiMenNinePalaceBoard chart={XINGQUE_DUNJIA_SCREENSHOT_CHART as any} />);

    // 1. 日期与时间行
    expect(screen.getByText("2026年10月04日")).toBeInTheDocument();
    expect(screen.getByText(/直接时间:\s*18:36\s*真太阳时:\s*18:45/)).toBeInTheDocument();
    expect(screen.getByText("时家·转盘 (置闰)")).toBeInTheDocument();

    // 2. 四柱干支彩色大字呈现
    expect(screen.getByText("年")).toBeInTheDocument();
    expect(screen.getByText("月")).toBeInTheDocument();
    expect(screen.getByText("日")).toBeInTheDocument();
    expect(screen.getByText("时")).toBeInTheDocument();

    // 3. 局数与值符值使
    expect(within(screen.getByRole("region", { name: "奇门核心指标与表头" })).getByText("阴遁六局 上元")).toBeInTheDocument();
    expect(screen.getByText(/值符:天冲\s*值使:伤门/)).toBeInTheDocument();

    // 4. 空亡与旬首
    expect(screen.getByText(/日空-寅卯/)).toBeInTheDocument();
    expect(screen.getByText("旬首-")).toBeInTheDocument();
    expect(screen.getByText("壬", { selector: ".dunjia-xunshou-val" })).toBeInTheDocument();
  });

  it("兼容仅含所选字段的旧盘，按击刑、门迫、空亡及驿马标注九宫", () => {
    const { container } = render(
      <QiMenNinePalaceBoard chart={XINGQUE_DUNJIA_SCREENSHOT_CHART as any} />
    );

    // 旧盘没有完整中宫对象，保留空位。
    expect(screen.queryByTitle(/中宫天干/)).toBeNull();
    expect(screen.queryByText(/五合/)).toBeNull();

    // 离九宫天盘辛发生击刑，使用当前主题的判定色。
    const xinElem = screen.getByTitle("天盘：辛");
    expect(xinElem).toBeInTheDocument();
    expect(xinElem).toHaveAttribute("data-qimen-mark", "jixing");

    // 坤二宫杜门、兑七宫景门发生门迫。
    const duElem = screen.getByTitle("八门：杜门");
    expect(duElem).toBeInTheDocument();
    expect(duElem).toHaveAttribute("data-qimen-mark", "menpo");

    const jingElem = screen.getByTitle("八门：景门");
    expect(jingElem).toBeInTheDocument();
    expect(jingElem).toHaveAttribute("data-qimen-mark", "menpo");

    // 4. 巽四宫包含马星 巳，展示 🐎 图标
    const yimaElems = container.querySelectorAll(".horosa-dunjia-yima");
    expect(yimaElems.length).toBeGreaterThanOrEqual(1);
    expect(yimaElems[0].textContent).toContain("🐎");
    const maPalace = screen.getByRole("button", { name: "巽宫详细格局，驿马" });
    fireEvent.click(maPalace);
    expect(maPalace).toHaveAttribute("aria-pressed", "true");

    // 5. 底部六项标准图例标签
    expect(screen.getByText("击刑")).toBeInTheDocument();
    expect(screen.getByText("入墓")).toBeInTheDocument();
    expect(screen.getByText("击刑+入墓")).toBeInTheDocument();
    expect(screen.getByText("门迫")).toBeInTheDocument();
    expect(screen.getAllByText("空亡").length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText("驿马", { selector: ".horosa-dunjia-legend-tag" })).toBeInTheDocument();
  });

  it("右侧『遁甲信息』多选项卡面板完全匹配：概览、神煞、八宫、化解、用神", () => {
    render(<QiMenNinePalaceBoard chart={XINGQUE_DUNJIA_SCREENSHOT_CHART as any} />);

    // 1. 标题与副标题
    expect(screen.getByText("遁甲信息")).toBeInTheDocument();
    expect(screen.getByText("概览、神煞与八宫详解")).toBeInTheDocument();

    // 2. 概览 Tab 内：全局速览、排盘参数清单、旺相休囚死
    expect(screen.getByText("全局速览")).toBeInTheDocument();
    expect(screen.getAllByText(/击刑: 辛击刑/).length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText(/门迫: 杜门迫/).length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText("排盘参数清单")).toBeInTheDocument();
    expect(screen.getByText(/旺相休囚死/)).toBeInTheDocument();

    // 3. 切换到 神煞 Tab
    const shenshaTab = screen.getByRole("tab", { name: "神煞" });
    fireEvent.click(shenshaTab);
    expect(screen.getByText("盘面诸神煞速览")).toBeInTheDocument();
    // 夹具只含 selected 展示层、无 pan.shenSha：由本盘四柱「丙午年 丁酉月 辛亥日 丁酉时」
    // 按神煞表推得（辛日禄在酉），不再用旧版写死的「日禄-巳」冒充。
    const shenshaDay = screen.getByLabelText("神煞·日干").textContent || "";
    expect(shenshaDay).toContain("日禄-酉");
    expect(shenshaDay).not.toContain("日禄-巳");
    expect(screen.getByText("本盘四柱·神煞表推得")).toBeInTheDocument();

    // 4. 切换到 八宫 Tab
    const bagongTab = screen.getByRole("tab", { name: /八宫/ });
    fireEvent.click(bagongTab);
    expect(screen.getByText("八神象意")).toBeInTheDocument();
    expect(screen.getByText("天地奇仪")).toBeInTheDocument();

    // 5. 切换到 化解 Tab
    const jiehuaTab = screen.getByRole("tab", { name: "化解" });
    fireEvent.click(jiehuaTab);
    expect(screen.getByText("六害化解与调理对策")).toBeInTheDocument();

    // 6. 切换到 用神 Tab
    const yongshenTab = screen.getByRole("tab", { name: "用神" });
    fireEvent.click(yongshenTab);
    expect(screen.getByText("核心基本用神")).toBeInTheDocument();
    expect(screen.getByText("分类取用速查")).toBeInTheDocument();
  });

  it("遁甲局天干不带五行属性色，使用主题文本色并标识六害特殊格局颜色", () => {
    render(<QiMenNinePalaceBoard chart={XINGQUE_DUNJIA_SCREENSHOT_CHART as any} />);
    for (const title of ["天盘：丙", "地盘：庚", "天盘：庚", "地盘：壬", "天盘：癸", "天盘：乙", "天盘：戊", "地盘：丁"]) {
      const stem = screen.getByTitle(title);
      expect(stem).not.toHaveAttribute("data-qimen-mark");
      expect(stem).not.toHaveAttribute("style");
    }
    expect(screen.getByTitle("天盘：辛")).toHaveAttribute("data-qimen-mark", "jixing");
  });
});
