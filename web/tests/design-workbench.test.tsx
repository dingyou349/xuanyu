import { afterEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { TECHNIQUE_MENU } from "../src/design/techniqueMenu";
import {
  menuForKind,
  resolveWorkbench,
  workbenchTabs,
} from "../src/design/workbench";
import { TechniquePage } from "../src/pages/technique/TechniquePage";
import { AuxiliaryChartBoard } from "../src/renderers/auxiliary/AuxiliaryChartBoard";
import { SynastryBoard } from "../src/renderers/relative/SynastryBoard";
import { readRoute, routeHash } from "../src/routes/appRoute";

const aux = TECHNIQUE_MENU.find((item) => item.id === "auxchart")!;
const relative = TECHNIQUE_MENU.find((item) => item.id === "relativechart")!;

afterEach(() => {
  window.history.replaceState(null, "", "#home");
});

describe("workbench sub-tabs", () => {
  it("keeps every auxiliary sub-technique on a canonical host kind with its own variant", () => {
    const tabs = workbenchTabs(aux);
    expect(tabs).toHaveLength(14);
    expect(tabs.map((tab) => tab.label)).toEqual([
      "量化盘",
      "十三分盘",
      "十二分盘",
      "占星地图",
      "重置盘",
      "调波盘",
      "龙盘",
      "骰子",
      "卜卦盘",
      "择日盘",
      "世俗盘",
      "巴比伦",
      "变换盘",
      "黄道制",
    ]);
    expect(new Set(tabs.map((tab) => tab.variant)).size).toBe(14);
    for (const tab of tabs) {
      const selection = resolveWorkbench("auxchart", tab.id, "germany");
      expect(selection?.kind).toBe("germany");
      expect(selection?.label).toBe(tab.label);
      expect(selection?.variant).toBe(tab.variant);
    }
  });

  it("resolves the seven relative modes without inventing engine kinds", () => {
    const tabs = workbenchTabs(relative);
    expect(tabs).toHaveLength(7);
    expect(tabs.map((tab) => tab.variant)).toEqual([
      "synastry",
      "composite",
      "davison",
      "midpoint",
      "marks",
      "scoring",
      "ashtakoota",
    ]);
    for (const tab of tabs) {
      expect(resolveWorkbench("relativechart", tab.id, "synastry")?.kind).toBe("synastry");
    }
  });

  it("finds the owning menu for a calculation kind", () => {
    expect(menuForKind("synastry")?.id).toBe("relativechart");
    expect(menuForKind("germany")?.id).toBe("auxchart");
    expect(menuForKind("astrology")?.id).toBe("astrochart");
  });

  it("round-trips menu and sub-tab through the chart deep link", () => {
    window.location.hash = "#chart/input/auxchart/horary";
    expect(readRoute()).toMatchObject({
      page: "chart",
      step: "input",
      menu: "auxchart",
      subtab: "horary",
    });
    expect(routeHash(readRoute())).toBe("#chart/input/auxchart/horary");

    window.location.hash = "#chart/auxchart/hellenastro";
    expect(readRoute()).toMatchObject({
      page: "chart",
      step: "input",
      menu: "auxchart",
      subtab: "hellenastro",
    });

    window.location.hash = "#chart/result/relativechart/Marks";
    expect(readRoute()).toMatchObject({
      page: "chart",
      step: "result",
      menu: "relativechart",
      subtab: "Marks",
    });
  });
});

describe("workbench renders the original sub-technique tabs", () => {
  it("shows all 14 auxiliary tabs and reports the selected one", () => {
    const onSelectSubtab = vi.fn();
    render(
      <TechniquePage
        kind="germany"
        label="辅盘"
        mode="natal"
        step="input"
        input={<div>输入</div>}
        result={null}
        subTabs={workbenchTabs(aux).map((tab) => ({ id: tab.id, label: tab.label }))}
        activeSubtab="horary"
        onSelectSubtab={onSelectSubtab}
      />,
    );
    const tabs = screen.getAllByRole("tab");
    expect(tabs).toHaveLength(14);
    expect(screen.getByRole("tab", { name: "卜卦盘" }).getAttribute("aria-selected")).toBe("true");
    fireEvent.click(screen.getByRole("tab", { name: "巴比伦" }));
    expect(onSelectSubtab).toHaveBeenCalledWith("babylon");
  });

  it("opens an auxiliary board on the variant chosen by the tab bar", async () => {
    render(
      <AuxiliaryChartBoard
        chart={{ kind: "germany", result: {}, params: {} }}
        variant="horary"
      />,
    );
    expect(await screen.findByLabelText("卜卦判定面板")).toBeInTheDocument();
    // The external tab bar is the single navigation; the old 12-item rail and
    // the quant workbench chrome must not be duplicated on a non-quant tab.
    expect(screen.queryByText("汉堡学派量化占星工作台")).toBeNull();
    expect(screen.getByLabelText("卜卦时间与地点")).toBeInTheDocument();
  });

  it("opens the relative board on the chosen relationship mode", () => {
    const positions = [
      { id: "Sun", lon: 10 },
      { id: "Moon", lon: 40 },
    ];
    const houses = Array.from({ length: 12 }, (_, index) => ({
      id: String(index + 1),
      lon: index * 30,
    }));
    render(
      <SynastryBoard
        chart={{
          result: {
            inner: { positions, houses, chart: { objects: positions, houses } },
            outer: { positions, houses, chart: { objects: positions, houses } },
          },
          params: {},
        }}
        variant="marks"
      />,
    );
    expect(screen.getByRole("status")).toHaveTextContent("暂无数据：请先补充两张完整出生档案（日期、时间、时区与经纬度）。");
  });
});
