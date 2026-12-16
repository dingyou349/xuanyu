import fs from "node:fs";
import path from "node:path";
import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { chooseSelectOption } from "./helpers/select";
import { computeTaiyiPan } from "../src/platform/taiyi/compute";
import { TechniqueQuickFunctionsProvider } from "../src/components/workbench/TechniqueQuickFunctions";
import { chartZoneCurrentCivil } from "../src/renderers/astro/astroOriginalRadixParams";
import reference from "./fixtures/taiyi-historical-v312.json";

const bridgeState = vi.hoisted(() => ({ mockTauri: false }));

vi.mock("../src/platform/tauriBridge", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../src/platform/tauriBridge")>();
  return {
    ...actual,
    isTauri: () => (bridgeState.mockTauri ? false : actual.isTauri()),
    invokeUniversalBackendRpc: vi.fn(async (endpoint: string, payload: any, options?: any) => {
      if (!bridgeState.mockTauri) return actual.invokeUniversalBackendRpc(endpoint, payload, options);
      if (payload?.method === "computeTaiyiNayin") {
        return { ResultCode: 0, completeTechniqueAvailable: false, Result: { pillar: "年", ganzhi: "甲子", nayin: "海中金", element: "金" } };
      }
      if (payload?.method === "computeGeju") {
        return { ResultCode: 0, completeTechniqueAvailable: false, Result: [] };
      }
      if (payload?.method === "computeTaiyiShuli") {
        return { ResultCode: 0, completeTechniqueAvailable: false, Result: { yinYang: "阳", home: ["长数"], away: ["长数"], set: ["长数"] } };
      }
      return { ResultCode: -1, message: "unexpected method" };
    }),
  };
});

import { TaiyiLifeBoard } from "../src/renderers/taiyi/TaiyiLifeBoard";
import { TaiYiNativeBoard } from "../src/renderers/taiyi/TaiYiNativeBoard";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  localStorage.removeItem("horosa.taiyi.settings.v1");
  history.replaceState(null, "", "/");
});

describe("太乙十二宫命法盘", () => {
  const lifePan = {
    options: { sexLabel: "男" }, zhao: "乾造", kook: { text: "陽遁十八局" },
    sections: [
      { title: "命法", rows: [
        { label: "命宫", sourceKey: "安命宮", value: "戌" }, { label: "身宫", sourceKey: "安身宮", value: "寅" },
        { label: "飞禄", sourceKey: "飛祿", value: "午" }, { label: "飞马", sourceKey: "飛馬", value: "亥" },
        { label: "黑符", sourceKey: "黑符", value: "寅" }, { label: "年卦", sourceKey: "年卦", value: "臨䷒" },
        { label: "月卦", sourceKey: "月卦", value: "遯䷠" },
      ] },
      { title: "命宫行限", rows: [
        { label: "十二命宫", sourceKey: "十二命宮排列", value: "戌命宮、亥兄弟、子妻妾、丑子孫、寅財帛、卯田宅、辰官祿、巳奴僕、午疾厄、未福德、申相貌、酉父母" },
      ] },
    ],
    branch12: [{ branch: "子", items: ["始击", "客参"] }, { branch: "寅", items: ["太乙"] }, { branch: "戌", items: ["文昌"] }],
  };

  beforeEach(() => { bridgeState.mockTauri = false; });

  it("按后端返回的十二命宫、命身、落神和飞禄飞马黑符绘制", () => {
    const { container } = render(<TaiyiLifeBoard pan={lifePan} />);
    expect(screen.getByRole("img", { name: "太乙十二宫命法盘" })).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "太乙十二宫命法盘" })).toHaveAccessibleDescription(/戌、命宮、文昌/);
    expect(container.querySelectorAll("[data-life-branch]")).toHaveLength(12);
    const cell = (zhi: string) => container.querySelector(`[data-life-branch="${zhi}"]`) as SVGElement;
    expect(cell("戌")).toHaveTextContent("命宮");
    expect(cell("戌")).toHaveTextContent("戌·命");
    expect(cell("戌")).toHaveTextContent("文昌");
    expect(cell("寅")).toHaveTextContent("寅·身");
    expect(cell("寅")).toHaveTextContent("符");
    expect(cell("午")).toHaveTextContent("禄");
    expect(cell("亥")).toHaveTextContent("马");
    expect(screen.getByText("乾造 · 男")).toBeInTheDocument();
    expect(screen.getByText(/命宫 戌\s+身宫 寅/, { selector: "tspan" })).toBeInTheDocument();
    expect(screen.getByText(/年卦 臨䷒\s+月卦 遯䷠/, { selector: "tspan" })).toBeInTheDocument();
    expect(cell("巳").querySelector("rect")).toHaveAttribute("x", "0");
    expect(cell("巳").querySelector("rect")).toHaveAttribute("y", "0");
    expect(cell("亥").querySelector("rect")).toHaveAttribute("x", "540");
    expect(cell("亥").querySelector("rect")).toHaveAttribute("y", "540");
  });

  it("缺少命宫排列时说明未取数，不把基础圆盘冒充命法盘", () => {
    render(<TaiyiLifeBoard pan={{ kook: { text: "时计基盘" } }} />);
    expect(screen.getByRole("status")).toHaveTextContent("命法盘数据未取到");
    expect(screen.queryByRole("img", { name: "太乙十二宫命法盘" })).toBeNull();
  });

  it("工作台从命法后端结果切换为时计圆盘", async () => {
    const params = { date: "1990-01-01", time: "12:00:00", zone: "+08:00", latitude: 30, longitude: 120, style: 5, tn: 0 };
    const base = computeTaiyiPan(params).pan;
    vi.stubGlobal("fetch", async (_input: string, init?: RequestInit) => {
      const request = init?.body ? JSON.parse(String(init.body)) : {};
      const result = request.params?.options?.style === 5 ? { ...base, ...lifePan } : base;
      return Response.json({ kind: "taiyi", result });
    });
    render(<TaiYiNativeBoard chart={{ kind: "taiyi", params }} />);
    const life = await screen.findByRole("img", { name: "太乙十二宫命法盘" });
    expect(life).toHaveAccessibleDescription(/戌、命宮、文昌/);
    expect(screen.getByRole("tab", { name: "命法" })).toBeVisible();
    expect(screen.queryByRole("tab", { name: "八门" })).toBeNull();
    const quick = within(screen.getByRole("region", { name: "命身速览" }));
    expect(quick.getAllByRole("definition").map((value) => value.textContent)).toEqual(["戌", "寅"]);
    fireEvent.click(screen.getByRole("tab", { name: "命法" }));
    const hexagrams = within(screen.getByRole("region", { name: "命卦" }));
    expect(hexagrams.getAllByRole("definition").map((value) => value.textContent)).toEqual(["臨䷒", "遯䷠"]);
    const limits = within(screen.getByRole("region", { name: "命宫行限" }));
    expect(limits.getAllByRole("listitem").map((item) => item.textContent)).toEqual(lifePan.sections[1].rows[0].value.split("、"));
    chooseSelectOption("太乙计类", "时计太乙");
    expect(screen.queryByRole("img", { name: "太乙十二宫命法盘" })).toBeNull();
    expect(screen.getByRole("img", { name: "太乙十六宫式盘" })).toBeVisible();
    expect(screen.queryByRole("tab", { name: "命法" })).toBeNull();
  });
});

describe("太乙手机端 map-sheet 与盘面联动", () => {
  const chart = {
    kind: "taiyi",
    params: { date: "2026-10-17", time: "12:00:00", zone: "+08:00", latitude: 30, longitude: 120, style: 3, tn: 0, showBoardMark: false },
  };
  const phone = () => vi.stubGlobal("matchMedia", (query: string) => ({
    media: query, matches: query === "(max-width: 767px)", addEventListener: vi.fn(), removeEventListener: vi.fn(),
  }));

  beforeEach(() => { bridgeState.mockTauri = false; });

  it("手机先显示盘面，map-sheet 参数、宫位选择和判读页签保持联动", async () => {
    phone();
    render(<TaiYiNativeBoard chart={chart} />);
    const stage = await screen.findByTestId("taiyi-stage");
    expect(stage).toBeVisible();
    const sheet = screen.getByRole("dialog", { name: "太乙" });
    expect(within(sheet).getByRole("button", { name: "展开半屏" })).toBeVisible();
    expect(within(sheet).getByRole("button", { name: "灵枢问此太乙" })).toBeVisible();
    expect(screen.queryByRole("button", { name: "放大盘面" })).toBeNull();

    fireEvent.click(within(sheet).getByRole("button", { name: "展开半屏" }));
    fireEvent.click(within(sheet).getByRole("button", { name: "参数" }));
    chooseSelectOption("太乙盘面标注", "开(分野/高亮/连线/点击)");
    fireEvent.click(within(sheet).getByRole("button", { name: "收起到底部摘要" }));
    expect(within(sheet).getByRole("button", { name: "展开半屏" })).toBeVisible();

    const palace = within(stage).getByRole("button", { name: "午宫" });
    palace.focus();
    fireEvent.keyDown(palace, { key: "Enter" });
    expect(palace).toHaveAttribute("aria-pressed", "true");
    expect(within(sheet).getByRole("button", { name: "收起到底部摘要" })).toBeVisible();
    expect(within(sheet).getByRole("tab", { name: "十六宫" })).toHaveAttribute("aria-selected", "true");
    expect(within(sheet).getByRole("region", { name: "午宫 · 大威" })).toBeVisible();

    fireEvent.click(within(sheet).getByRole("button", { name: "参数" }));
    expect(within(sheet).getByRole("combobox", { name: "太乙盘面标注" })).toHaveTextContent("开(增强)");

    fireEvent.click(within(sheet).getByRole("button", { name: "判读" }));
    fireEvent.click(within(sheet).getByRole("tab", { name: "十六宫" }));
    expect(within(sheet).getByRole("table", { name: "太乙十六宫" })).toBeVisible();
    fireEvent.click(within(sheet).getByRole("button", { name: "收起到底部摘要" }));
    expect(within(sheet).getByRole("button", { name: "展开半屏" })).toBeVisible();

    fireEvent.click(within(sheet).getByRole("button", { name: "展开半屏" }));
    const palacesTab = within(sheet).getByRole("tab", { name: "十六宫" });
    expect(palacesTab).toHaveAttribute("aria-selected", "true");
    palacesTab.focus();
    fireEvent.keyDown(palacesTab, { key: "ArrowRight" });
    const spiritsTab = within(sheet).getByRole("tab", { name: "神煞" });
    await waitFor(() => expect(spiritsTab).toHaveAttribute("aria-selected", "true"));
    expect(document.activeElement).toBe(spiritsTab);
    const spiritsPanel = document.getElementById(spiritsTab.getAttribute("aria-controls")!);
    expect(spiritsPanel).toHaveAttribute("role", "tabpanel");
    expect(spiritsPanel).toHaveAttribute("aria-labelledby", spiritsTab.id);
    fireEvent.click(within(sheet).getByRole("button", { name: "收起到底部摘要" }));
    expect(within(sheet).getByRole("button", { name: "展开半屏" })).toBeVisible();
  });

  it("缺盘时显示错误并保留手机参数入口", async () => {
    phone();
    render(<TaiYiNativeBoard chart={{ kind: "taiyi", params: {} }} />);
    expect(await screen.findByRole("alert")).toHaveTextContent(/需要真实公历日期/);
    const sheet = screen.getByRole("dialog", { name: "太乙" });
    fireEvent.click(within(sheet).getByRole("button", { name: "展开半屏" }));
    expect(within(sheet).getByText("当前盘未提供完整起课时间和时区。")).toBeVisible();
    expect(within(sheet).getByRole("button", { name: "太乙选择地点" })).toBeVisible();
  });
});

describe("太乙工作台 · 孤儿面板接线", () => {
  const CHART = { kind: "taiyi", name: "太乙", params: { date: "2026-10-17", time: "12:00:00", style: 3, tn: 0 } };
  beforeEach(() => { bridgeState.mockTauri = true; });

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
    expect(text).not.toMatch(/示例|示意|待补/);
  });

  it("来源派生段（原版太乙核 Rust 对验）真实挂在工作台里，而非只在死代码里", async () => {
    render(<TaiYiNativeBoard chart={CHART} />);
    expect(screen.queryByLabelText("太乙纳音、数理与格局详解")).toBeNull();
    fireEvent.click(screen.getByRole("tab", { name: "断法" }));
    const detail = await screen.findByLabelText("太乙纳音、数理与格局详解");
    expect(detail).not.toHaveTextContent(/原生内核|ResultCode|字段实算/);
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
        if (entry.isDirectory()) { walk(full); return; }
        if (!/\.(ts|tsx|js|jsx)$/.test(entry.name)) return;
        const text = fs.readFileSync(full, "utf8");
        if (/from\s+["'][^"']*\/TaiYiBoard["']/.test(text)) offenders.push(path.relative(webRoot, full));
      });
    };
    walk(path.join(webRoot, "src"));
    walk(path.join(webRoot, "tests"));
    expect(offenders).toEqual([]);
  });
});

describe("太乙快捷操作", () => {
  const params = { date: "1990-01-01", time: "12:00:00", zone: "+08:00", latitude: 30, longitude: 120, style: 3, tn: 0 };
  beforeEach(() => { bridgeState.mockTauri = false; });

  it("此刻起局使用本盘时区，并保留地点后重新请求", async () => {
    const requests: Array<Record<string, any>> = [];
    const pan = computeTaiyiPan(params).pan;
    vi.stubGlobal("fetch", async (_input: string, init?: RequestInit) => {
      requests.push(JSON.parse(String(init?.body)));
      return Response.json({ kind: "taiyi", result: pan });
    });
    render(<TechniqueQuickFunctionsProvider kind="taiyi"><TaiYiNativeBoard chart={{ kind: "taiyi", params }} /></TechniqueQuickFunctionsProvider>);
    await waitFor(() => expect(requests.length).toBeGreaterThan(0));
    const before = chartZoneCurrentCivil(new Date(), params.zone);
    fireEvent.click(within(screen.getByRole("group", { name: "太乙快捷功能" })).getByRole("button", { name: "此刻起局" }));
    await waitFor(() => expect(requests.at(-1)?.params?.date).not.toBe(params.date));
    const after = chartZoneCurrentCivil(new Date(), params.zone);
    const requested = requests.at(-1)?.params;
    expect([`${before.date} ${before.time}`, `${after.date} ${after.time}`]).toContain(`${requested.date} ${requested.time}`);
    expect(requested).toMatchObject({ zone: "+08:00", latitude: 30, longitude: 120 });
  });

  it("保存打开事盘表单，载入和 AI 助手进入对应页面", async () => {
    const { params: savedParams, result: pan } = reference.cases[0];
    vi.stubGlobal("fetch", async () => Response.json({ kind: "taiyi", result: pan }));
    const onLoad = vi.fn(), onOpenAi = vi.fn();
    render(<TechniqueQuickFunctionsProvider kind="taiyi" onLoad={onLoad} onOpenAi={onOpenAi}><TaiYiNativeBoard chart={{ kind: "taiyi", params: savedParams }} /></TechniqueQuickFunctionsProvider>);
    const dock = within(screen.getByRole("group", { name: "太乙快捷功能" }));
    await waitFor(() => expect(dock.getByRole("button", { name: "保存" })).toBeEnabled());
    fireEvent.click(dock.getByRole("button", { name: "保存" }));
    expect(screen.getByRole("dialog", { name: "保存太乙事盘" })).toBeVisible();
    expect(screen.getByRole("textbox", { name: "事盘名称" })).toHaveValue(`太乙 ${savedParams.date} ${savedParams.time}`);
    fireEvent.click(screen.getByRole("button", { name: "取消" }));
    fireEvent.click(dock.getByRole("button", { name: "载入" }));
    expect(onLoad).toHaveBeenCalledOnce();
    fireEvent.click(dock.getByRole("button", { name: "AI助手" }));
    expect(onOpenAi).toHaveBeenCalledOnce();
  });
});
