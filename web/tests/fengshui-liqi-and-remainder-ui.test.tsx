import React, { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { chooseSelectValue } from "./helpers/select";
import {
  FengshuiEngineWorkspacePanel, LIQI_SCHOOLS, SCHOOL_GROUPS, MODE_OPTIONS, TIPS, BAGUA_TIPS, MEMBER_RULE,
  BAGUA_METHODS, FILTERS, CENTER_OPTIONS, PERIOD_OPTIONS, TAG_LABEL,
} from "../src/renderers/FengshuiEngineWorkspacePanel";
import { LuoPanDial } from "../src/renderers/luopan/LuoPanDial";
import { FengshuiRemainderSchoolsPanel } from "../src/renderers/luopan/FengshuiRemainderSchoolsPanel";
// @ts-expect-error TS7016
import XingshiFormGallery from "../src/platform/fengshui/charts/XingshiFormGallery";
import { collectAiSnapshots, collectMountedAiSnapshots, __resetAiSnapshots } from "../src/ai/snapshotRegistry";
import { __resetTechniqueSnapshots, loadTechniqueSnapshot } from "../src/ai/techniqueSnapshots";
import { clearModuleAISnapshot, loadModuleAISnapshot } from "../src/platform/fengshui/moduleAiSnapshot.js";
import { buildSnapshot } from "../src/platform/fengshui/LiqiWorkspace.jsx";
import { xuankong } from "../src/platform/fengshui/xuankong.js";
import { mingli } from "../src/platform/fengshui/mingli.js";
import oracle from "./fixtures/fengshui-engine-liqi-original-source-oracle.json";

const META = (oracle as any).meta;
const selectSchool = (value: string) => chooseSelectValue("风水画布与理气流派", value);

function installCanvasAndMediaStubs() {
  if (!(window as any).ResizeObserver) (window as any).ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
  if (!window.matchMedia) {
    (window as any).matchMedia = (query: string) => ({
      matches: false, media: query, onchange: null,
      addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {}, dispatchEvent: () => false,
    });
  }
  const ctx = new Proxy({}, { get: (_target, key) => (key === "measureText" ? () => ({ width: 0 }) : typeof key === "symbol" ? undefined : () => undefined), set: () => true });
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(ctx as any);
}

beforeEach(() => {
  localStorage.clear();
  __resetAiSnapshots();
  __resetTechniqueSnapshots();
  clearModuleAISnapshot("fengshui");
  installCanvasAndMediaStubs();
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("风水理气工作台 · 原版 LiqiWorkspace 接线", () => {
  it.each([["zibai", "日紫白"], ["zeri", "候选日课"]])("%s 的日期可启用、编辑和清空", async (school, label) => {
    render(<FengshuiEngineWorkspacePanel />);
    selectSchool(school);
    const selectDate = `${label}日期`;
    expect(screen.queryByRole("button", { name: selectDate })).toBeNull();
    const toggle = screen.getByLabelText(label, { exact: true });
    fireEvent.click(within(toggle).getByText("启用", { exact: true }));
    fireEvent.click(await screen.findByRole("button", { name: selectDate }));
    const editor = within(screen.getByRole("dialog", { name: `${selectDate}时间编辑器` }));
    expect(editor.getByRole("combobox", { name: "日期" })).toBeEnabled();
    expect(editor.queryByRole("combobox", { name: "小时" })).toBeNull();
    const year = editor.getByRole("spinbutton", { name: "年份" });
    fireEvent.focus(year);
    fireEvent.change(year, { target: { value: "2024" } });
    fireEvent.keyDown(year, { key: "Enter" });
    expect(screen.getByRole("button", { name: selectDate })).toHaveTextContent(/2024-/);
    fireEvent.keyDown(year, { key: "Escape" });
    fireEvent.click(within(toggle).getByText("不用", { exact: true }));
    expect(screen.queryByRole("button", { name: selectDate })).toBeNull();
    if (school === "zibai") expect(screen.queryByLabelText("时(0-23,空=不显)")).toBeNull();
  });

  it("面板文字常量与原版 FengShuiMain 逐字一致（金标 meta.uiConstants）", () => {
    expect(META.uiConstants.LIQI_SCHOOLS).toEqual(LIQI_SCHOOLS);
    expect(LIQI_SCHOOLS).toHaveLength(18);
    expect(META.uiConstants.MODE_OPTIONS).toEqual(MODE_OPTIONS);
    expect(META.uiConstants.SCHOOL_GROUPS).toEqual(SCHOOL_GROUPS);
    expect(META.uiConstants.TIPS).toEqual(TIPS);
    expect(META.uiConstants.BAGUA_TIPS).toEqual(BAGUA_TIPS);
    expect(META.uiConstants.MEMBER_RULE).toEqual(MEMBER_RULE);
    expect(META.uiConstants.BAGUA_METHODS).toEqual(BAGUA_METHODS);
    expect(META.uiConstants.FILTERS).toEqual(FILTERS);
    expect(META.uiConstants.CENTER_OPTIONS).toEqual(CENTER_OPTIONS);
    expect(META.uiConstants.PERIOD_OPTIONS).toEqual(PERIOD_OPTIONS);
    expect(META.uiConstants.TAG_LABEL).toEqual(TAG_LABEL);
  });

  it.each(LIQI_SCHOOLS.map((s) => [s]))("流派 %s 缺省参数真挂载不崩、左栏参数列在", async (school) => {
    render(<FengshuiEngineWorkspacePanel />);
    selectSchool(school);
    await waitFor(() => {
      expect(document.querySelector(".horosa-fengshui-liqi")).toBeTruthy();
      expect(document.querySelector(".horosa-fengshui-liqi-params")).toBeTruthy();
    });
    expect((document.querySelector(".horosa-fengshui-liqi") as HTMLElement).textContent!.length).toBeGreaterThan(0);
  });

  it("命理派缺省（命主年未填）= 原版不可用态：参数不足卡；无真实结果不注册快照", async () => {
    render(<FengshuiEngineWorkspacePanel />);
    selectSchool("mingli");
    await waitFor(() => expect(screen.getByText("参数不足,尚未起盘")).toBeTruthy());
    expect(screen.getByText(/命理派须先在参数中填写「命主年」/)).toBeTruthy();
    expect(screen.getByLabelText("命主年（空=未录）")).toHaveValue(null);
    expect(collectMountedAiSnapshots()).toEqual([]);
    expect(loadTechniqueSnapshot("fengshui")).toBeNull();
    fireEvent.change(screen.getByLabelText("命主年（空=未录）"), { target: { value: "1990" } });
    await waitFor(() => expect(collectAiSnapshots().map((s) => s.id)).toContain("fengshui.liqi-workspace"));
    const snap = collectAiSnapshots().find((s) => s.id === "fengshui.liqi-workspace")!;
    expect(snap.text).toBe(buildSnapshot("mingli", mingli({ mingYear: 1990, isMale: true, zhaiZuoGua: "坎" })));
    expect(snap.text).toContain("【风水·命理派】");
  });

  it("玄空飞星缺省起盘：快照与原版 buildSnapshot 同源同文（wiring 校验），并由 moduleAiSnapshot shim 留存", async () => {
    render(<FengshuiEngineWorkspacePanel />);
    selectSchool("xuankong");
    await waitFor(() => expect(collectAiSnapshots().map((s) => s.id)).toContain("fengshui.liqi-workspace"));
    const stored = loadModuleAISnapshot("fengshui");
    expect(stored && stored.meta && stored.meta.source).toBe("liqi");
    expect(document.body.textContent).toContain("理气起盘 · 玄空飞星");
    const expected = buildSnapshot("xuankong", xuankong(9, "午", {
      year: new Date().getFullYear(), month: undefined, jian: false, tiVariant: "shen", deg: "",
      yinYangZhai: "yang", school: "shen", jianBoundary: 3, wuHuangSplit: "xiagua", shousha: {},
    }));
    expect(stored!.content).toBe(expected);
    expect(stored!.content).toContain("【风水·玄空飞星】");
    expect(document.querySelector("svg")).toBeTruthy();
  });

  it("切到画布派：理气工作台隐藏保活（display:none），参数不丢；切回后同一状态", async () => {
    render(<FengshuiEngineWorkspacePanel />);
    selectSchool("xuankong");
    await waitFor(() => expect(document.querySelector(".horosa-fengshui-liqi")).toBeTruthy());
    chooseSelectValue("元运", "5");
    selectSchool("naqi");
    expect(screen.getByTestId("fengshui-liqi-workspace-host").style.display).toBe("none");
    selectSchool("xuankong");
    await waitFor(() => expect(screen.getByRole("combobox", { name: "元运" })).toHaveAttribute("data-value", "5"));
  });
});

describe("风水参考工作台", () => {
  it("主盘优先展示，其他工作台仍可切换并保留主盘流派", async () => {
    render(<LuoPanDial />);
    expect(screen.getByTestId("fengshui-pane-engine")).not.toHaveAttribute("hidden");
    expect(screen.queryByRole("tablist", { name: "风水工作台分区" })).toBeNull();
    chooseSelectValue("风水画布与理气流派", "xuankong");
    expect(screen.getByRole("combobox", { name: "风水画布与理气流派" })).toHaveAttribute("data-value", "xuankong");
    fireEvent.click(screen.getByRole("radio", { name: "三派详盘" }));
    expect(screen.getByTestId("fengshui-pane-three")).not.toHaveAttribute("hidden");
    fireEvent.click(screen.getByRole("radio", { name: "罗盘交互二十派" }));
    expect(screen.getByTestId("fengshui-pane-engine")).not.toHaveAttribute("hidden");
    await waitFor(() => expect(screen.getByRole("combobox", { name: "风水画布与理气流派" })).toHaveAttribute("data-value", "xuankong"));
  });

  it("理气数值选项和分段控制更新同一张盘，切换画布后保留设置", async () => {
    render(<LuoPanDial />);
    chooseSelectValue("风水画布与理气流派", "xuankong");
    const chart = document.querySelector(".horosa-fengshui-liqi-chart")!;
    const original = chart.textContent;
    expect(screen.getByRole("radio", { name: "下卦(正向)" })).toHaveAttribute("aria-checked", "true");
    chooseSelectValue("元运", "8");
    await waitFor(() => expect(chart.textContent).not.toBe(original));
    fireEvent.click(screen.getByRole("radio", { name: "替卦(兼向)" }));
    expect(screen.getByRole("combobox", { name: "替星方案" })).toBeTruthy();
    fireEvent.click(screen.getByRole("radio", { name: "下卦(正向)" }));
    expect(screen.queryByRole("combobox", { name: "替星方案" })).toBeNull();
    fireEvent.click(screen.getByRole("radio", { name: "替卦(兼向)" }));
    chooseSelectValue("风水画布与理气流派", "naqi");
    chooseSelectValue("风水画布与理气流派", "xuankong");
    expect(screen.getByRole("combobox", { name: "元运" })).toHaveAttribute("data-value", "8");
    expect(screen.getByRole("radio", { name: "替卦(兼向)" })).toHaveAttribute("aria-checked", "true");
  });

  it("画布和辅助工作台的选择控件保留实际参数与空值", async () => {
    render(<LuoPanDial />);
    expect(screen.getByRole("combobox", { name: "标记类型" })).toBeDisabled();
    expect(screen.getByRole("radio", { name: "房屋中心" })).toHaveAttribute("aria-checked", "true");
    fireEvent.click(screen.getByRole("radio", { name: "2044-2124" }));
    expect(screen.getByRole("radio", { name: "2044-2124" })).toHaveAttribute("aria-checked", "true");
    chooseSelectValue("盘面样式", "bagua-24");
    await waitFor(() => expect(screen.getByRole("combobox", { name: "盘面样式" })).toHaveValue("bagua-24"));
    fireEvent.click(screen.getByRole("radio", { name: "二十派罗盘理气" }));
    fireEvent.click(screen.getByRole("radio", { name: "三派详盘" }));
    chooseSelectValue("三技法八宅法脉", "sanyuan");
    expect(screen.getByRole("combobox", { name: "三技法八宅法脉" })).toHaveAttribute("data-value", "sanyuan");
    fireEvent.click(screen.getByRole("tab", { name: "大玄空挨星" }));
    chooseSelectValue("三技法1宫形势", "qu");
    chooseSelectValue("三技法1宫形势", "");
    expect(screen.getByRole("combobox", { name: "三技法1宫形势" })).toHaveAttribute("data-value", "");
    fireEvent.click(screen.getByRole("radio", { name: "诸派参数专盘" }));
    chooseSelectValue("风水其余流派", "luopan");
    chooseSelectValue("风水参数 工具", "degToShan");
    expect(screen.getByRole("combobox", { name: "风水参数 工具" })).toHaveAttribute("data-value", "degToShan");
    fireEvent.click(screen.getByRole("radio", { name: "户型纳气画布" }));
    fireEvent.click(screen.getByRole("button", { name: "轻量方位标注" }));
    chooseSelectValue("选择标记类型", "kitchen");
    expect(screen.getByRole("combobox", { name: "选择标记类型" })).toHaveAttribute("data-value", "kitchen");
  });
});

describe("风水诸派 · 未录入输入不得冒充吉凶", () => {
  it("乾坤国宝默认 waters={}：九水位断/合局标未判，不展示通用吉凶断语", async () => {
    render(<FengshuiRemainderSchoolsPanel />);
    expect(screen.getByLabelText("未录入输入提示").textContent).toContain("四方水法");
    expect(screen.getAllByText("未录入").length).toBeGreaterThan(0);
    const main = screen.getByRole("region", { name: "乾坤国宝结果" });
    expect(main).toHaveTextContent("结果未判（未录来去水）");
    expect(main).toHaveTextContent("合局未判（未录来去水）");
    expect(screen.queryByText(/显示原始输出/)).not.toBeInTheDocument();
    expect(document.body.textContent).not.toContain("宜见来水");
  });

  it("形势峦头默认 sel={}：总评未判；录入后才显示原版计算", async () => {
    render(<FengshuiRemainderSchoolsPanel />);
    chooseSelectValue("风水其余流派", "xingshi");
    await waitFor(() => expect(document.body.textContent).toContain("未判（未勾选任何形势条目）"));
    expect(document.body.textContent).not.toContain("上吉之地");
    expect(document.body.textContent).not.toContain("平结吉地");
    fireEvent.change(screen.getByLabelText("风水参数 形势选项（龙/星/水城/穴法/证穴/砂等）"), { target: { value: '{"longSheng":true}' } });
    await waitFor(() => {
      expect(screen.queryByText("未判（未勾选任何形势条目）")).toBeNull();
      expect(screen.getAllByText("已录入").length).toBeGreaterThan(0);
    });
  });

  it("水龙默认 opts={}：不得用默认缠护层数出「小结可用」总评", async () => {
    render(<FengshuiRemainderSchoolsPanel />);
    chooseSelectValue("风水其余流派", "shuilong");
    await waitFor(() => expect(document.body.textContent).toContain("未判（未录水龙实况）"));
    expect(document.body.textContent).not.toContain("小结可用");
  });

  it("金锁未录砂水时不展示默认零分作为评判", async () => {
    render(<FengshuiRemainderSchoolsPanel />);
    chooseSelectValue("风水其余流派", "jinsuo");
    const main = screen.getByLabelText(/金锁玉关.*结果/);
    expect(main).toHaveTextContent("是否已判否");
    expect(main).toHaveTextContent("评分—");
    expect(main).toHaveTextContent("得位数—");
  });
});

describe("风水 AI 快照 · 来源分流", () => {
  it("理气快照写流派键、不写通用 fengshui 键；切派清理旧流派键", async () => {
    render(<FengshuiEngineWorkspacePanel />);
    selectSchool("xuankong");
    await waitFor(() => {
      const record = loadTechniqueSnapshot("fengshui-liqi-xuankong");
      expect(record).toBeTruthy();
      expect(record!.meta?.source).toBe("liqi");
      expect(record!.meta?.school).toBe("xuankong");
      expect(record!.content).toContain("【风水·玄空飞星】");
    });
    expect(loadTechniqueSnapshot("fengshui")).toBeNull();
    selectSchool("qiankun");
    await waitFor(() => {
      expect(loadTechniqueSnapshot("fengshui-liqi-qiankun")).toBeTruthy();
      expect(loadTechniqueSnapshot("fengshui-liqi-xuankong")).toBeNull();
      expect(loadTechniqueSnapshot("fengshui")).toBeNull();
    });
  });
});

describe("fengshui gallery accessibility", () => {
  it("形势图库公开选择状态并保留重复点击清除", () => {
    function Gallery() {
      const [sel, setSel] = useState<Record<string, string>>({});
      return <XingshiFormGallery sel={sel} onPick={(field: string, value: string) => setSel((current) => ({ ...current, [field]: value }))} />;
    }
    render(<Gallery />);
    const wolf = screen.getByRole("button", { name: /贪狼/ });
    const gate = screen.getByRole("button", { name: /巨门/ });
    expect(wolf).toHaveAttribute("aria-pressed", "false");
    fireEvent.click(wolf);
    expect(wolf).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(gate);
    expect(wolf).toHaveAttribute("aria-pressed", "false");
    expect(gate).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(gate);
    expect(gate).toHaveAttribute("aria-pressed", "false");
  });
});
