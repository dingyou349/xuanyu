import React from "react";
import { beforeEach, describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { TiebanFrameworkPanel } from "../src/renderers/shusuan/TiebanFrameworkPanel";
import { collectAiSnapshots, __resetAiSnapshots } from "../src/ai/snapshotRegistry";

/**
 * 铁板框架面板：真实框架值 + 秘传层/条文的如实边界。
 * 金标由 tests/shusuan-tieban-framework.test.ts 对原版 184 例逐字段验收。
 */
const pillars = { year: "乙丑", month: "己卯", day: "壬申", hour: "丁未" };

beforeEach(() => __resetAiSnapshots());

describe("数算 · 铁板框架面板", () => {
  it("渲染框架各段真实值（流派/刻制/六亲/八刻/八卦滚/批断/子系统）", () => {
    render(<TiebanFrameworkPanel pillars={pillars} opts={{ school: "south", keSystem: "qing8", ke: 3, gender: 1, birthYear: 1985 }} />);
    const panel = screen.getByLabelText("铁板神数框架层");
    expect(panel).toHaveTextContent(/流派/);
    expect(panel).toHaveTextContent(/刻制/);
    expect(panel).toHaveTextContent(/考刻六亲/);
    expect(panel).toHaveTextContent(/八刻天干/);
    expect(panel).toHaveTextContent(/八卦滚/);
    expect(panel).toHaveTextContent(/批断顺序/);
    expect(panel).toHaveTextContent(/借用子系统/);
    // 真实四柱回显（框架来自原版算法，不是固定文案）
    expect(panel).toHaveTextContent(/乙丑/);
  });

  it("缺四柱显式未取数（不补造框架）", () => {
    render(<TiebanFrameworkPanel pillars={null} />);
    expect(screen.getByText(/暂无数据/)).toBeTruthy();
  });

  it("注册 AI 快照 tieban.framework（真实框架文本）", () => {
    render(<TiebanFrameworkPanel pillars={pillars} opts={{ school: "south", keSystem: "qing8", ke: 3, gender: 1, birthYear: 1985 }} />);
    const snap = collectAiSnapshots().find((s) => s.id === "tieban.framework");
    expect(snap).toBeTruthy();
    expect(snap!.text).toContain("[框架·流派刻制]");
    expect(snap!.text).toContain("[框架·八卦滚]");
  });

  it("条文库随包，秘传层如实标注仍未实现", () => {
    render(<TiebanFrameworkPanel pillars={pillars} />);
    const panel = screen.getByLabelText("铁板神数框架层");
    expect(panel).toHaveTextContent("内置 12,000 条传统条文库");
    expect(panel).toHaveTextContent("古籍秘传未公开部分");
  });
});
