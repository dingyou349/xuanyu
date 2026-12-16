import React from "react";
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { ResultShell } from "../src/renderers/result-shell/ResultShell";
import { ResultStates, RESULT_STATE_TEXT } from "../src/renderers/result-shell/ResultStates";
import { kindLabelForKind } from "../src/renderers/result-shell/menuMeta";

/**
 * E12 结果页外壳公共件单测（docs/parity/2026-10-23-result-shell-parity.md）。
 * 三个变体的 DOM 契约必须与迁移前的自绘外壳逐字一致，否则 12 个 kind 的既有样式与
 * 面板测试（.technique-sub-panel / .sub-panel-banner / .result-unified-deck）会一起红。
 *
 * E13 追加三标准：标题缺省取菜单名、面包屑由 shell 派生（根节点第一个子元素）、
 * 工具条对象形态渲染 ResultToolbar；因此 board 变体的子元素索引整体后移一位。
 */

describe("ResultStates：三态唯一出口", () => {
  it("loading 用 role=status，默认文案「正在取数…」", () => {
    render(<ResultStates loading />);
    const el = screen.getByRole("status");
    expect(el.textContent).toBe(RESULT_STATE_TEXT.loading);
  });

  it("error 用 role=alert 且直出后端原文（不翻译不吞掉）", () => {
    render(<ResultStates error={"本地预测服务返回错误（chart-rpc，HTTP 502）"} alertClassName="taiyi-native-alert" />);
    const el = screen.getByRole("alert");
    expect(el.textContent).toBe("本地预测服务返回错误（chart-rpc，HTTP 502）");
    expect(el.className).toBe("taiyi-native-alert");
  });

  it("empty 用 role=status，默认写明「未取数」；三态都为空时不渲染任何节点", () => {
    const { container, rerender } = render(<ResultStates empty />);
    expect(screen.getByRole("status").textContent).toBe(RESULT_STATE_TEXT.empty);
    expect(RESULT_STATE_TEXT.empty).toContain("暂无数据");
    rerender(<ResultStates />);
    expect(container.innerHTML).toBe("");
  });
});

describe("ResultShell board：面板自绘外壳", () => {
  it("默认根为 section.technique-sub-panel；面包屑与标题条已移除、口径说明保留，顺序为 说明 → 工具条 → 正文", () => {
    const { container } = render(
      <ResultShell kind="taiyi" title="太乙神数 · 本地引擎" description="本地 core 实算" toolbar={<div className="xuanyu-pd-toolbar">tools</div>}>
        <p>body</p>
      </ResultShell>
    );
    const root = container.querySelector("section.technique-sub-panel") as HTMLElement;
    expect(root).toBeTruthy();
    expect(root.getAttribute("data-kind")).toBe("taiyi");
    // 2026-10-26：面包屑与**标题**条移除（顶栏 TechniqueHeader 已承载位置与名称），
    // 避免结果区顶部再叠一条重复的标题带。
    expect(root.querySelector(".result-breadcrumb")).toBeNull();
    expect(root.querySelector(".sub-panel-banner h3")).toBeNull();
    // 但 description 是各面板的**口径说明**（推运算法 / 星历来源 / 取值前提），与顶栏不重复，
    // 必须保留 —— 连它一起关掉会让 14 个面板的说明全部消失。
    expect(root.querySelector('[data-role="panel-description"]')?.textContent).toBe("本地 core 实算");
    expect((root.children[0] as HTMLElement).getAttribute("data-role")).toBe("panel-description");
    expect((root.children[1] as HTMLElement).className).toBe("xuanyu-pd-toolbar");
    expect((root.children[2] as HTMLElement).textContent).toBe("body");
  });

  it("as/rootClassName/ariaLabel/testId/style/rootAttrs 原样落到根节点（kinastro 主壳）", () => {
    render(
      <ResultShell
        kind="analysis"
        as="main"
        rootClassName="xuanyu-kinastro-board"
        ariaLabel="分析盘结果"
        testId="analysis-board"
        style={{ marginTop: 12 }}
        rootAttrs={{ "data-layout": "wide" }}
      >
        <p>body</p>
      </ResultShell>
    );
    const root = screen.getByTestId("analysis-board");
    expect(root.tagName).toBe("MAIN");
    expect(root.className).toBe("xuanyu-kinastro-board");
    expect(root.getAttribute("aria-label")).toBe("分析盘结果");
    expect(root.getAttribute("data-layout")).toBe("wide");
    expect((root as HTMLElement).style.marginTop).toBe("12px");
  });

  it("state 渲染在工具条之后、正文之前（迁移前后 alert 位置不变）", () => {
    const { container } = render(
      <ResultShell kind="liureng-gods" toolbar={<div className="xy-liuren-options-bar">bar</div>} state={{ error: "起课失败：缺时区", alertClassName: "xy-liuren-alert" }}>
        <p>body</p>
      </ResultShell>
    );
    const root = container.querySelector("section.technique-sub-panel") as HTMLElement;
    const alert = container.querySelector("p.xy-liuren-alert") as HTMLElement;
    expect(alert.getAttribute("role")).toBe("alert");
    expect(alert.textContent).toBe("起课失败：缺时区");
    expect(root.children[0].className).toBe("xy-liuren-options-bar");
    expect(root.children[1]).toBe(alert);
  });

  it("标题缺省取菜单名；breadcrumb / tools 可关闭（面包屑已统一移除，传不传都不渲染）", () => {
    const { container } = render(
      <ResultShell kind="taiyi" breadcrumb={false} tools={false}>
        <p>body</p>
      </ResultShell>
    );
    const root = container.querySelector("section.technique-sub-panel") as HTMLElement;
    expect(root.querySelector(".result-breadcrumb")).toBeNull();
    expect(root.querySelector(".sub-panel-banner")).toBeNull();
    expect(root.querySelector("[data-testid='result-tools']")).toBeNull();
  });

  it("tools 传对象即渲染统一工具条（复制结论 / 导出 TXT / 空盘提示，不显示无回调重算占位）", () => {
    const { container } = render(
      <ResultShell kind="taiyi" tools={{ kind: "taiyi", chart: null }}>
        <p>body</p>
      </ResultShell>
    );
    const tools = container.querySelector("[data-testid='result-tools']") as HTMLElement;
    expect(tools).toBeTruthy();
    expect(tools.getAttribute("data-kind")).toBe("taiyi");
    expect(screen.getByRole("button", { name: "复制结论" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "导出 TXT" })).toBeDisabled();
    expect(container.querySelector("[data-testid='result-tool-recalc']")).toBeNull();
    expect(container.querySelector("[data-testid='result-tool-export-note']")?.textContent).toContain("完成排盘后即可复制或导出");
  });
});

describe("ResultShell fullscreen：七政 / 印度全屏特判", () => {
  it("section.card.result + 追加类名 + data-theme；compact 顶栏与面包屑已移除", () => {
    const { container } = render(
      <ResultShell
        kind="qizhengkin"
        variant="fullscreen"
        className="qizheng-fullscreen-card"
        theme="dark"
        badge="七政四余 · 果老星宗"
        title="命主"
        actions={<button type="button">保存命盘</button>}
      >
        <div className="studio">studio</div>
      </ResultShell>
    );
    const root = container.querySelector("section") as HTMLElement;
    expect(root.className).toBe("card result qizheng-fullscreen-card");
    expect(root.getAttribute("data-theme")).toBe("dark");
    expect(root.getAttribute("data-kind")).toBe("qizhengkin");
    // 2026-10-26：badge / 标题 / 切换档案 / 保存命盘 全部由顶部工作台页头承载，
    // 结果区不再重复一条 compact 动作栏；面包屑同批移除。
    expect(root.querySelector(".result-breadcrumb")).toBeNull();
    expect(root.querySelector(".studio-compact-action-bar")).toBeNull();
    expect(root.querySelector(".studio-compact-badge")).toBeNull();
    expect(root.querySelector(".studio-compact-title")).toBeNull();
    expect(root.querySelector(".studio")?.textContent).toBe("studio");
  });
});

describe("ResultShell deck：统一命盘顶舱", () => {
  it("输出 result-unified-deck + title/actions/meta 两栏，不额外包 section", () => {
    const { container } = render(
      <ResultShell
        kind="astrology"
        variant="deck"
        eyebrow={<span className="eyebrow">YOUR COSMOS · 命盘呈现</span>}
        provenance={<span className="deck-provenance-tag">本地档案</span>}
        title="出生盘"
        profileSwitch={<button type="button">切换档案</button>}
        aiCapsule={<div className="deck-ai-mentor-capsule">AI</div>}
        actions={<button type="button">保存命盘</button>}
        telemetry={<span className="telemetry-pill">telemetry</span>}
        toolbarPills={<button type="button">即时盘</button>}
      />
    );
    expect(container.querySelector("section")).toBeNull();
    // 面包屑已统一移除，deck 现在是容器的第一个元素（不再有前导面包屑兄弟节点）
    expect((container.firstElementChild as HTMLElement).className).toBe("result-unified-deck");
    const deck = container.querySelector(".result-unified-deck") as HTMLElement;
    expect(deck.getAttribute("data-kind")).toBe("astrology");
    const eyebrowLine = deck.querySelector(".result-deck-eyebrow-line") as HTMLElement;
    expect(eyebrowLine.querySelector(".eyebrow")?.textContent).toBe("YOUR COSMOS · 命盘呈现");
    expect(eyebrowLine.querySelector(".deck-provenance-tag")?.textContent).toBe("本地档案");
    expect(deck.querySelector("h2.result-deck-title")?.textContent).toBe("出生盘");
    expect(deck.querySelector(".result-deck-title-row button")?.textContent).toBe("切换档案");
    expect(deck.querySelector(".deck-ai-mentor-capsule")?.textContent).toBe("AI");
    expect(deck.querySelector(".result-header-actions button")?.textContent).toBe("保存命盘");
    const meta = deck.querySelector(".result-deck-meta-bar") as HTMLElement;
    expect(meta.querySelector(".telemetry-group .telemetry-pill")?.textContent).toBe("telemetry");
    expect(meta.querySelector(".actions-group button")?.textContent).toBe("即时盘");
  });

  it("deck 标题缺省同样是菜单名（不硬编码）", () => {
    const { container } = render(<ResultShell kind="bazi" variant="deck" />);
    expect(container.querySelector("h2.result-deck-title")?.textContent).toBe(kindLabelForKind("bazi"));
  });
});
