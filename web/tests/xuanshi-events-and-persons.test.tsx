import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { readFileSync } from "node:fs";
import path from "node:path";
import * as dataService from "../src/xuanshi/dataService";
import XuanShiEvents from "../src/xuanshi/XuanShiEvents";
import XuanShiPersons from "../src/xuanshi/XuanShiPersons";

describe("玄学史事件主数据与详情三块展示", () => {
  const dataRoot = path.resolve(process.cwd(), "public/data/xuanshi");
  const events: any[] = JSON.parse(readFileSync(path.join(dataRoot, "all_events.json"), "utf8"));
  const core: any = JSON.parse(readFileSync(path.join(dataRoot, "xuanshi_core.json"), "utf8"));

  const nonEmpty = (v: any) => v !== undefined && v !== null && String(v).trim() !== "";

  describe("玄学史事件主数据（六列补齐）", () => {
    it("全部事件都带 corpus/genre（原库全量非空）", () => {
      expect(events.length).toBe(7921);
      expect(events.every((e) => nonEmpty(e.corpus))).toBe(true);
      expect(events.every((e) => nonEmpty(e.genre))).toBe(true);
    });

    it("野载事件的史源（reliability_note）全量在包", () => {
      const yezai = events.filter((e) => e.tradition === "野载");
      expect(yezai.length).toBe(6255);
      expect(yezai.every((e) => nonEmpty(e.reliability_note))).toBe(true);
      expect(events.filter((e) => e.tradition === "正史" && nonEmpty(e.reliability_note)).length).toBe(0);
    });

    it("互见 44 例与版本风险 2 例按原库对齐", () => {
      expect(events.filter((e) => nonEmpty(e.cross_ref)).length).toBe(44);
      expect(events.filter((e) => nonEmpty(e.version_risk)).length).toBe(2);
      expect(events.filter((e) => e.paragraph_no !== null && e.paragraph_no !== undefined).length).toBe(6966);
    });

    it("核心包 featured_events 同步补齐（详情页与精选卡同源）", () => {
      const featured = core.featured_events || [];
      expect(featured.length).toBeGreaterThan(0);
      expect(featured.every((e: any) => nonEmpty(e.corpus) && nonEmpty(e.genre))).toBe(true);
    });

    it("既有扩展字段未被合并覆盖（modern_text/reading/dianjing/mifa 仍在）", () => {
      const anyExtended = events.some((e) => nonEmpty(e.modern_text) || nonEmpty(e.reading) || nonEmpty(e.dianjing) || nonEmpty(e.mifa));
      expect(anyExtended).toBe(true);
    });
  });

  describe("玄学史事件详情 · 三块展示现在有数据可显", () => {
    const yezaiEvent = {
      event_id: "EV-YEZAI-1",
      tradition: "野载",
      history: "太平廣記",
      volume_no: "12",
      citation: "《太平廣記》卷十二",
      title: "野载史源与互见示例",
      period: "唐",
      dynasty: "唐",
      reliability_note: "此条出自志怪笔记，史源可靠性中等，宜与正史参看。",
      version_risk: "诸本异文：一本作「占之」，一本作「卜之」。",
      cross_ref: "互见《舊唐書》卷三十六",
      corpus: "yezai",
      genre: "志怪",
      paragraph_no: 3,
      original_text: "原文示例。",
    };

    beforeEach(() => {
      vi.restoreAllMocks();
      vi.spyOn(dataService, "fetchEventsMeta").mockResolvedValue({ tradition: "正史", stats: { total: 1666, translated: 1662, dynasties: 12, histories: 24 }, all_dynasties: [] } as any);
      vi.spyOn(dataService, "fetchEvents").mockResolvedValue({ items: [], total: 0, page: 1, pages: 1 } as any);
      vi.spyOn(dataService, "fetchEvent").mockResolvedValue(yezaiEvent as any);
    });
    afterEach(() => vi.restoreAllMocks());

    it("野载事件详情显示史源、版本风险与互见（原版三块）", async () => {
      render(<XuanShiEvents openEventId="EV-YEZAI-1" />);
      expect(await screen.findByText("史源")).toBeInTheDocument();
      expect(screen.getByText(yezaiEvent.reliability_note)).toBeInTheDocument();
      expect(screen.getByText(/版本风险与异文/)).toBeInTheDocument();
      expect(screen.getByText(yezaiEvent.version_risk)).toBeInTheDocument();
      expect(screen.getByText("互见")).toBeInTheDocument();
      expect(screen.getByText(yezaiEvent.cross_ref)).toBeInTheDocument();
    });
  });
});

describe("事件详情排盘联动：无日期依据即隐藏（原版契约）", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(dataService, "fetchEventsMeta").mockResolvedValue({
      stats: { total: 0, translated: 0, dynasties: 0, histories: 0 },
      all_dynasties: [],
      tradition_tabs: [{ key: "正史", label: "正史玄学", count: 0 }],
    } as any);
    vi.spyOn(dataService, "fetchEvents").mockResolvedValue({ items: [], total: 0, pages: 0 } as any);
  });
  afterEach(() => vi.restoreAllMocks());

  it("无日期事件：不渲染「排此时 · 占星盘」（原版恒 null 段）", async () => {
    vi.spyOn(dataService, "fetchEvent").mockResolvedValue({
      event_id: "EV-NODATE",
      tradition: "正史",
      title: "无日期事件",
      period: "唐开元",
      dynasty: "唐",
      techniques: "占筮",
      original_text: "原文",
    } as any);
    render(<XuanShiEvents openEventId="EV-NODATE" />);
    await waitFor(() => {
      expect(screen.getByText("无日期事件")).toBeInTheDocument();
    });
    expect(screen.queryByText("排此时 · 占星盘")).not.toBeInTheDocument();
    expect(screen.queryByText(/按 朝代纪年 起盘/)).not.toBeInTheDocument();
  });

  it("带精确日期的事件（若未来补入 modern_date）照旧显示排盘块", async () => {
    vi.spyOn(dataService, "fetchEvent").mockResolvedValue({
      event_id: "EV-DATE",
      tradition: "正史",
      title: "带日期事件",
      period: "至和元年",
      dynasty: "北宋",
      modern_date: "1054-07-04",
      original_text: "原文",
    } as any);
    render(<XuanShiEvents openEventId="EV-DATE" />);
    await waitFor(() => {
      expect(screen.getByText("带日期事件")).toBeInTheDocument();
    });
    expect(screen.getByText("排此时 · 占星盘")).toBeInTheDocument();
    expect(screen.getByText(/儒略历 1054-07-04 起盘/)).toBeInTheDocument();
  });
});

describe("玄学史人物关系图谱", () => {
  const graph = {
    nodes: [
      { id: "佛图澄", weight: 27 },
      { id: "石勒", weight: 13 },
      { id: "石虎", weight: 12 },
    ],
    edges: [
      { source: "佛图澄", target: "石勒", weight: 13 },
      { source: "佛图澄", target: "石虎", weight: 12 },
    ],
    count: 3,
    edgeCount: 2,
  };
  const emptyGraph = { nodes: [], edges: [], count: 0, edgeCount: 0 };

  afterEach(() => vi.restoreAllMocks());

  it("显示共现口径、可访问的参数、画布和人名索引", async () => {
    vi.spyOn(dataService, "getPersonsGraph").mockResolvedValue(graph);
    const onHome = vi.fn();
    render(<XuanShiPersons onHome={onHome} />);

    expect(screen.getByRole("heading", { name: "人物关系图谱" })).toBeInTheDocument();
    expect(screen.getByText(/同一条史料事件/)).toBeInTheDocument();
    expect(screen.getByRole("spinbutton", { name: "人物上限" })).toHaveValue(100);
    expect(screen.getByRole("slider", { name: "显示名家数量" })).toHaveAttribute("min", "20");
    expect(screen.getByRole("slider", { name: "共现权重阈值" })).toHaveAttribute("min", "1");
    const svg = screen.getByRole("img", { name: "人物共现关系图" });
    expect(await screen.findByText("3 位人物 · 2 条共现边")).toBeInTheDocument();
    expect(svg.querySelectorAll(".xuanshi-person-node")).toHaveLength(3);
    expect(svg.querySelectorAll(".xuanshi-person-edge")).toHaveLength(2);
    expect(screen.getByRole("region", { name: "人物索引" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "首页" }));
    expect(onHome).toHaveBeenCalledOnce();
  });

  it("修改滑块和数值仅更新草稿，应用成功后才换图和记忆参数", async () => {
    let finishRequest!: (value: dataService.PersonsGraphData) => void;
    const load = vi.spyOn(dataService, "getPersonsGraph")
      .mockResolvedValueOnce(graph)
      .mockImplementationOnce(() => new Promise(resolve => { finishRequest = resolve; }));
    const persist = vi.fn();
    const view = render(<XuanShiPersons onPersist={persist} onOpenPerson={() => {}} />);
    await screen.findByText("3 位人物 · 2 条共现边");

    view.rerender(<XuanShiPersons onPersist={persist} onOpenPerson={() => {}} />);
    const limit = screen.getByRole("slider", { name: "显示名家数量" });
    fireEvent.change(limit, { target: { value: "80" } });
    fireEvent.keyDown(limit, { key: "ArrowRight" });
    expect(screen.getByRole("spinbutton", { name: "人物上限" })).toHaveValue(81);
    const weight = screen.getByRole("spinbutton", { name: "最小共现" });
    fireEvent.change(weight, { target: { value: "21" } });
    expect(screen.getByRole("button", { name: "应用" })).toBeDisabled();
    expect(weight).toHaveAttribute("aria-invalid", "true");
    fireEvent.change(weight, { target: { value: "20" } });
    expect(load.mock.calls).toEqual([[3, 100]]);
    expect(screen.getByText("共现 ≥ 3 次")).toBeInTheDocument();
    expect(persist).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "应用" }));
    expect(load.mock.calls).toEqual([[3, 100], [20, 81]]);
    expect(screen.getByText("共现 ≥ 3 次")).toBeInTheDocument();
    expect(persist).not.toHaveBeenCalled();
    await act(async () => { finishRequest(emptyGraph); });
    expect(screen.getByText("共现 ≥ 20 次")).toBeInTheDocument();
    expect(screen.getByText("当前门槛下暂无共现关系。")).toBeInTheDocument();
    expect(persist).toHaveBeenCalledExactlyOnceWith("persons", { topN: 81, minWeight: 20 });
  });

  it("按已保存的参数载入，应用失败后保留上次结果并可重试", async () => {
    const load = vi.spyOn(dataService, "getPersonsGraph")
      .mockResolvedValueOnce(graph)
      .mockRejectedValueOnce(new Error("读取失败"))
      .mockResolvedValueOnce(emptyGraph);
    const persist = vi.fn();
    render(<XuanShiPersons ui={{ persons: { topN: 70, minWeight: 2 } }} onPersist={persist} />);
    expect(await screen.findByText("共现 ≥ 2 次")).toBeInTheDocument();
    fireEvent.change(screen.getByRole("spinbutton", { name: "最小共现" }), { target: { value: "20" } });
    fireEvent.click(screen.getByRole("button", { name: "应用" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("图谱载入失败");
    expect(screen.getByText("3 位人物 · 2 条共现边")).toBeInTheDocument();
    expect(screen.getByText("共现 ≥ 2 次")).toBeInTheDocument();
    expect(persist).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "重试" }));
    await screen.findByText("共现 ≥ 20 次");
    expect(load.mock.calls).toEqual([[2, 70], [20, 70], [20, 70]]);
    expect(persist).toHaveBeenCalledExactlyOnceWith("persons", { topN: 70, minWeight: 20 });
  });

  it("按姓名查找当前图中的任意人物，检查相邻人物的共现次数并打开列传", async () => {
    const additional = Array.from({ length: 37 }, (_, i) => ({ id: `人物${i + 1}`, weight: 1 }));
    vi.spyOn(dataService, "getPersonsGraph").mockResolvedValue({
      ...graph, nodes: [...graph.nodes, ...additional], count: graph.count + additional.length,
    });
    const openPerson = vi.fn();
    render(<XuanShiPersons onOpenPerson={openPerson} />);
    const index = within(screen.getByRole("region", { name: "人物索引" }));
    const person = await index.findByRole("button", { name: /佛图澄/ });
    person.focus();
    fireEvent.click(person);
    const detail = screen.getByRole("region", { name: "佛图澄" });
    expect(detail).toHaveFocus();
    const details = within(detail);
    expect(details.getByText(/加权共现度 27/)).toBeInTheDocument();
    expect(details.getByRole("button", { name: /石勒.*13 次/ })).toBeInTheDocument();
    const svg = screen.getByRole("img", { name: "人物共现关系图" });
    expect(svg.querySelectorAll(".xuanshi-person-node[data-active]")).toHaveLength(1);
    expect(svg.querySelectorAll(".xuanshi-person-edge[data-related]")).toHaveLength(2);
    expect(openPerson).not.toHaveBeenCalled();
    fireEvent.click(details.getByRole("button", { name: "查看列传" }));
    expect(openPerson).toHaveBeenCalledExactlyOnceWith("佛图澄");
    fireEvent.click(details.getByRole("button", { name: "关闭共现详情" }));
    expect(person).toHaveFocus();
    expect(svg.querySelectorAll(".xuanshi-person-node[data-active]")).toHaveLength(0);
    const search = index.getByRole("searchbox", { name: "查找图谱人物" });
    fireEvent.change(search, { target: { value: "人物37" } });
    const match = index.getByRole("button", { name: /人物37/ });
    match.focus();
    fireEvent.click(match);
    const matchedDetails = within(screen.getByRole("region", { name: "人物37" }));
    fireEvent.click(matchedDetails.getByRole("button", { name: "查看列传" }));
    expect(openPerson).toHaveBeenLastCalledWith("人物37");
  });

  it("可以放大和复位图谱，且节点点选与索引同步", async () => {
    vi.spyOn(dataService, "getPersonsGraph").mockResolvedValue(graph);
    render(<XuanShiPersons />);
    await screen.findByText("3 位人物 · 2 条共现边");
    const svg = screen.getByRole("img", { name: "人物共现关系图" });
    const layer = svg.querySelector(".xuanshi-person-graph-layer")!;
    const fit = layer.getAttribute("transform");
    fireEvent.click(screen.getByRole("button", { name: "放大图谱" }));
    expect(layer.getAttribute("transform")).not.toBe(fit);
    fireEvent.click(screen.getByRole("button", { name: "适应图谱" }));
    await waitFor(() => expect(layer.getAttribute("transform")).toBe(fit));
    fireEvent.click(svg.querySelector(".xuanshi-person-node")!);
    expect(screen.getByRole("region", { name: "佛图澄" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "关闭共现详情" }));
    expect(svg).toHaveFocus();
  });

  it("选中人物后，悬浮其他节点仍保留选中人物及其共现连线", async () => {
    vi.spyOn(dataService, "getPersonsGraph").mockResolvedValue({
      nodes: [...graph.nodes, { id: "袁天纲", weight: 4 }, { id: "李淳风", weight: 4 }],
      edges: [...graph.edges, { source: "袁天纲", target: "李淳风", weight: 4 }],
      count: 5,
      edgeCount: 3,
    });
    render(<XuanShiPersons />);
    const index = within(screen.getByRole("region", { name: "人物索引" }));
    fireEvent.click(await index.findByRole("button", { name: /佛图澄/ }));
    const svg = screen.getByRole("img", { name: "人物共现关系图" });
    const preview = [...svg.querySelectorAll(".xuanshi-person-node")]
      .find(node => node.querySelector("title")?.textContent?.startsWith("袁天纲"))!;
    const dot = preview.querySelector(".xuanshi-person-dot")!;
    fireEvent.pointerEnter(dot, { pointerType: "mouse" });

    const active = svg.querySelector(".xuanshi-person-node[data-active]");
    expect(active?.querySelector("title")?.textContent).toContain("佛图澄");
    expect(active?.querySelector(".xuanshi-person-label[data-visible] text")).toHaveTextContent("佛图澄");
    expect(svg.querySelectorAll(".xuanshi-person-edge[data-related]")).toHaveLength(2);
    expect(preview).toHaveAttribute("data-hovered", "true");
    fireEvent.pointerLeave(dot);
    expect(preview).not.toHaveAttribute("data-hovered");
    expect(active).toHaveAttribute("data-active");
  });
});
