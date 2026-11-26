import { describe, it, expect } from "vitest";
import { render, screen, fireEvent, within } from "@testing-library/react";
import React from "react";
import { QiMenNinePalaceBoard } from "../src/renderers/QiMenNinePalaceBoard";

const MOCK_QIMEN_CHART = {
  kind: "qimen",
  params: {
    options: {
      qijuMethod: "maoshan",
    },
  },
  result: {
    qijuMethod: "zhirun",
    selected: {
      "排局": "阳遁一局",
      "節氣": "冬至上元",
      "旬首": "甲子戊",
      "值符值使": {
        "值符星宮": ["天蓬", "坎"],
        "值使門宮": ["休门", "坎"],
      },
      "旬空": { "时空": "戌亥" },
      "馬星": { "时马": "寅" },
      "神": {
        "坎": "值符",
        "坤": "腾蛇",
        "震": "太阴",
        "巽": "六合",
        "中": "白虎",
        "乾": "玄武",
        "兌": "九地",
        "艮": "九天",
        "離": "值符",
      },
      "星": {
        "坎": "天蓬",
        "坤": "天芮",
        "震": "天冲",
        "巽": "天辅",
        "中": "天禽",
        "乾": "天心",
        "兌": "天柱",
        "艮": "天任",
        "離": "天英",
      },
      "門": {
        "坎": "休门",
        "坤": "死门",
        "震": "伤门",
        "巽": "杜门",
        "中": "中门",
        "乾": "开门",
        "兌": "惊门",
        "艮": "生门",
        "離": "景门",
      },
      "天盤": {
        "坎": "戊",
        "坤": "己",
        "震": "庚",
        "巽": "辛",
        "中": "壬",
        "乾": "癸",
        "兌": "丁",
        "艮": "丙",
        "離": "乙",
      },
      "地盤": {
        "坎": "戊",
        "坤": "丙",
        "震": "乙",
        "巽": "辛",
        "中": "庚",
        "乾": "癸",
        "兌": "壬",
        "艮": "丁",
        "離": "己",
      },
      "長生運": {
        "天盤": {
          "坎": { "戊": "胎" },
          "艮": { "丙": "养" },
        },
        "地盤": {
          "坎": { "戊": "胎" },
          "艮": { "丁": "长生" },
        },
      },
    },
  },
};

describe("QiMenNinePalaceBoard · 洛书九宫与深度透镜", () => {
  it("完整渲染九宫洛书方阵及核心指标横幅", () => {
    render(<QiMenNinePalaceBoard chart={MOCK_QIMEN_CHART as any} />);

    // 1. 验证核心横幅
    const header = within(screen.getByRole("region", { name: "奇门核心指标与表头" }));
    expect(header.getByText("阳遁一局")).toBeInTheDocument();
    expect(header.getByText("冬至上元")).toBeInTheDocument();
    expect(header.getByText("甲子戊")).toBeInTheDocument();

    // 外八宫各有原生按钮，中宫保持读数。
    const grid = within(screen.getByRole("grid", { name: "奇门九宫方阵盘" }));
    expect(grid.getAllByRole("button")).toHaveLength(8);
    expect(grid.getByRole("button", { name: /巽宫详细格局/ })).toBeInTheDocument();
    expect(grid.getByRole("button", { name: /坎宫详细格局/ })).toBeInTheDocument();
    expect(grid.getByRole("heading", { name: "中宫" })).toBeInTheDocument();

    // 3. 验证八神、九星、八门、奇仪呈现
    expect(screen.getByText("天辅")).toBeInTheDocument();
    expect(screen.getByText("休门")).toBeInTheDocument();
  });

  it("支持点击宫位切换透镜详情并识别吉凶格局", () => {
    render(<QiMenNinePalaceBoard chart={MOCK_QIMEN_CHART as any} />);

    // 切换到格局断决 Tab
    const patternsTab = screen.getByRole("tab", { name: /格局断决/ });
    fireEvent.click(patternsTab);
    expect(screen.getByText("全盘吉凶格鉴别")).toBeInTheDocument();

    // 点击坎宫切换到坎宫剖析
    const kanCell = screen.getByRole("button", { name: "坎宫详细格局" });
    fireEvent.click(kanCell);

    // 切换到宫位剖析 Tab
    const inspectorTab = screen.getByRole("tab", { name: /坎宫剖析/ });
    fireEvent.click(inspectorTab);
    expect(screen.getByText("八神象意")).toBeInTheDocument();
    expect(screen.getByText("天地奇仪")).toBeInTheDocument();
  });

  // 「宫位流式卡」视图已按用户要求删除（连功能一并移除）：盘面只有九宫方阵一种呈现，
  // 切换条也整块去掉。原「在九宫方阵盘与宫位流式卡之间无缝切换」用例随之删除。
  it("盘面只有九宫方阵一种呈现，且不再有视图切换条", () => {
    render(<QiMenNinePalaceBoard chart={MOCK_QIMEN_CHART as any} />);
    expect(screen.getByRole("grid", { name: "奇门九宫方阵盘" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "宫位流式卡" })).toBeNull();
    expect(screen.queryByRole("button", { name: "九宫方阵盘" })).toBeNull();
    expect(screen.queryByLabelText("盘式切换")).toBeNull();
  });
});
