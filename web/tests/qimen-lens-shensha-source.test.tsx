import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import React from "react";
import { QiMenLensSidebar } from "../src/renderers/qimen/QiMenLensSidebar";
import { PALACES_LUOSHU } from "../src/renderers/qimen/qimenConstants";
import type { PalaceEvaluation } from "../src/renderers/qimen/qimenEvaluator";

function evaluations(overrides: Partial<PalaceEvaluation> = {}): PalaceEvaluation[] {
  return PALACES_LUOSHU.map((pm) => ({
    pm,
    pKey: pm.key,
    tian: "戊",
    di: "己",
    men: "休门",
    xing: "天蓬",
    shen: "值符",
    isZF: false,
    isZS: false,
    isKong: false,
    isMa: false,
    jiXing: false,
    ruMu: false,
    menPo: false,
    interaction: null,
    ...overrides,
  }));
}

const SHEN_SHA = {
  groups: [
    {
      group: "日干",
      items: [
        { group: "日干", name: "日禄", value: "午" },
        { group: "日干", name: "日德", value: "巳" },
        { group: "日干", name: "贵人", value: "丑" },
      ],
    },
    {
      group: "月支",
      items: [
        { group: "月支", name: "天马", value: "申" },
        { group: "月支", name: "生气", value: "酉" },
      ],
    },
  ],
  allItems: [
    { group: "日干", name: "日禄", value: "午" },
    { group: "日干", name: "日德", value: "巳" },
    { group: "日干", name: "贵人", value: "丑" },
    { group: "月支", name: "天马", value: "申" },
    { group: "月支", name: "生气", value: "酉" },
  ],
};

function renderSidebar(options: {
  pan?: Record<string, unknown> | null;
  evals?: PalaceEvaluation[];
} = {}) {
  const evals = options.evals ?? evaluations();
  const pan = options.pan === undefined ? { shenSha: SHEN_SHA } : options.pan;
  render(
    <QiMenLensSidebar
      globalPatterns={[]}
      activeEvaluation={evals[0]}
      palaceEvaluations={evals}
      setSelectedPalace={() => {}}
      chartParams={{}}
      chartResult={pan ? { pan } : {}}
      selected={{}}
    />,
  );
  return evals;
}

describe("奇门右栏神煞与化解：只渲染原版真实盘面数据", () => {
  it("神煞页按日干/月支分组渲染 pan.shenSha 真值，不再写死固定地支", () => {
    renderSidebar();
    fireEvent.click(screen.getByRole("tab", { name: "神煞" }));

    const dayGroup = screen.getByLabelText("神煞·日干");
    expect(dayGroup.textContent).toContain("日禄-午");
    expect(dayGroup.textContent).toContain("贵人-丑");
    expect(dayGroup.textContent).not.toContain("日禄-巳");

    const monthGroup = screen.getByLabelText("神煞·月支");
    expect(within(monthGroup).getByText("天马-")).toBeInTheDocument();
    expect(monthGroup.textContent).toContain("天马-申");
  });

  it("结果缺 pan.shenSha 时显式未取数，不以静态干支补全", () => {
    renderSidebar({ pan: null });
    fireEvent.click(screen.getByRole("tab", { name: "神煞" }));

    expect(screen.getByRole("status").textContent).toContain("未取数");
    expect(screen.queryByText("日禄-")).toBeNull();
  });

  it("化解页只为真实检出的六害显示对应原则，并列出命中的宫位", () => {
    renderSidebar({
      evals: evaluations({ pKey: "震", jiXing: true, menPo: false }),
    });
    fireEvent.click(screen.getByRole("tab", { name: "化解" }));

    expect(screen.getByText(/击刑化解/)).toBeInTheDocument();
    expect(screen.getByText(/本盘检出：戊击刑/)).toBeInTheDocument();
    expect(screen.queryByText(/门迫化解/)).toBeNull();
    expect(screen.queryByText(/入墓化解/)).toBeNull();
  });

  it("未检出任一六害时给出空态，不套用四段通用化解文案", () => {
    renderSidebar();
    fireEvent.click(screen.getByRole("tab", { name: "化解" }));

    expect(screen.getByRole("status").textContent).toContain("未检出击刑、入墓、门迫、空亡");
    expect(screen.queryByText(/击刑化解/)).toBeNull();
    expect(screen.queryByText(/空亡化解/)).toBeNull();
  });
});
