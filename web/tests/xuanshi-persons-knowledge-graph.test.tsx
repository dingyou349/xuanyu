import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import XuanShiPersons from "../src/xuanshi/XuanShiPersons";
import * as dataService from "../src/xuanshi/dataService";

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

describe("玄学史人物关系图谱", () => {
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

    // 宿主每次渲染都会创建新导航回调，回写筛选不得反过来触发重新取图。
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
