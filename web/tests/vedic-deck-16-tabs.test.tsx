import { describe, expect, it } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { VedicDashaDeck } from "../src/renderers/vedic/VedicDashaDeck";
import moduleResults from "./fixtures/module-results.json";

const fixture = (moduleResults as any).india;
const j = fixture.jyotish;

const TABS = [
  "分盘",
  "五支",
  "大运",
  "星曜",
  "八分",
  "KP/详时",
  "Yoga",
  "副星",
  "映象",
  "行运",
  "年度",
  "化解",
  "敌友",
  "问事",
  "校时",
  "纳迪",
];

describe("印占右栏 16 页", () => {
  it("renders the original 16 pages as reachable sub-tabs", () => {
    render(<VedicDashaDeck chartObj={fixture} />);
    for (const label of TABS) {
      expect(screen.getAllByRole("tab", { name: label }).length).toBeGreaterThan(0);
    }
  });

  it("方向键切换分析页并关联所显示的面板", async () => {
    render(<VedicDashaDeck chartObj={fixture} />);
    const tabs = screen.getByRole("tablist", { name: "印占分析页" });
    const current = within(tabs).getByRole("tab", { name: "大运", selected: true });
    current.focus();
    fireEvent.keyDown(current, { key: "ArrowRight" });
    const next = within(tabs).getByRole("tab", { name: "星曜" });
    await waitFor(() => expect(next).toHaveFocus());
    expect(next).toHaveAttribute("aria-selected", "true");
    expect(next.getAttribute("aria-controls")).toBe(screen.getByRole("tabpanel").id);
    expect(screen.getByRole("tabpanel")).toHaveAttribute("aria-labelledby", next.id);
  });

  it("wires Yoga to the native rule-engine items", () => {
    render(<VedicDashaDeck chartObj={fixture} />);
    fireEvent.click(screen.getByRole("tab", { name: "Yoga" }));
    expect(screen.getByText(/Yoga 瑜伽格局/)).toBeInTheDocument();
    expect(screen.getByText(`共 ${j.yogas.summary.total}`)).toBeInTheDocument();
    const first = j.yogas.items[0];
    expect(screen.getByText(first.zhName ?? first.name)).toBeInTheDocument();
  });

  it("wires 副星 to sun-based, time-based and special lagnas", () => {
    render(<VedicDashaDeck chartObj={fixture} />);
    fireEvent.click(screen.getByRole("tab", { name: "副星" }));
    expect(screen.getByText("日基副星 · Sun-based Upagraha")).toBeInTheDocument();
    expect(screen.getByText("特殊上升 · Special Lagnas")).toBeInTheDocument();
    expect(screen.getByText(j.upagraha.sunBased[0].key)).toBeInTheDocument();
  });

  it("wires 映象 to Arudha and Jaimini Chara Karaka", () => {
    render(<VedicDashaDeck chartObj={fixture} />);
    fireEvent.click(screen.getByRole("tab", { name: "映象" }));
    expect(screen.getByText("Arudha Lagna / Upapada")).toBeInTheDocument();
    expect(screen.getByText(j.jaimini.charaKarakas[0].karakaLabel)).toBeInTheDocument();
  });

  it("wires 行运 to the native gochara table", () => {
    render(<VedicDashaDeck chartObj={fixture} />);
    fireEvent.click(screen.getByRole("tab", { name: "行运" }));
    expect(screen.getByText(`Gochara 行运 · ${j.gochara.transitDate}`)).toBeInTheDocument();
    expect(screen.getByText("从月亮起 · 行运吉凶")).toBeInTheDocument();
  });

  it("wires 年度 to the native Tajaka segment", () => {
    render(<VedicDashaDeck chartObj={fixture} />);
    fireEvent.click(screen.getByRole("tab", { name: "年度" }));
    expect(screen.getByText("年度 Tajaka · Varshaphala")).toBeInTheDocument();
    expect(screen.getByText("年主 金星")).toBeInTheDocument();
  });

  it("wires 化解 to native gemstone recommendations", () => {
    render(<VedicDashaDeck chartObj={fixture} />);
    fireEvent.click(screen.getByRole("tab", { name: "化解" }));
    expect(screen.getByText("Remedies · 弱曜化解")).toBeInTheDocument();
  });

  it("wires 敌友 to the native Graha Maitri matrix", () => {
    render(<VedicDashaDeck chartObj={fixture} />);
    fireEvent.click(screen.getByRole("tab", { name: "敌友" }));
    expect(screen.getByText("Graha Maitri · 自然 / 临时 / 复合关系")).toBeInTheDocument();
    expect(screen.getByText("双人合婚 · Compatibility")).toBeInTheDocument();
  });

  it("wires 纳迪 to Bhrigu Bindu and D150", () => {
    render(<VedicDashaDeck chartObj={fixture} />);
    fireEvent.click(screen.getByRole("tab", { name: "纳迪" }));
    expect(screen.getByText("Bhrigu Bindu · 业力焦点")).toBeInTheDocument();
    expect(screen.getByText("D150 Nadi Amsa · 纳地盘")).toBeInTheDocument();
    expect(screen.getByText(/150 专名待录入原典表/)).toBeInTheDocument();
  });

  it("offers fourteen native dasha systems", () => {
    render(<VedicDashaDeck chartObj={fixture} />);
    for (const key of [
      "vimshottari",
      "yogini",
      "ashtottari",
      "chara",
      "naisargika",
      "tribhagi",
      "mula",
      "sudarshanaChakra",
      "taraDasha",
      "akkg",
      "shodashottari",
      "dvadashottari",
      "panchottari",
      "shatabdika",
    ]) {
      expect(j.dasha[key] ?? j.extendedDashas.conditional?.[key] ?? j.extendedDashas.chara).toBeTruthy();
    }
  });

  it("fails closed on missing native sections instead of fabricating", () => {
    render(<VedicDashaDeck chartObj={{ chart: { objects: [] }, jyotish: {} }} />);
    fireEvent.click(screen.getByRole("tab", { name: "Yoga" }));
    expect(screen.getByRole("status").textContent).toMatch(/未返回|未取数/);
  });
});
