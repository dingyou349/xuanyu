import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { TECHNIQUE_MENU } from "../src/design/techniqueMenu";
import { activeSubtabFor, workbenchTabs } from "../src/design/workbench";
import { TechniquePage, type TechniquePageProps } from "../src/pages/technique/TechniquePage";

/**
 * 页内子页签条（E5 ①）：8 个有子页签的菜单进入技法页后必须看到条，
 * 激活项按「路由档 → 唯一认领该 kind 的档 → 上次记忆 → 首档」解析，
 * 并由 Tabs 提供 role=tablist/tab/aria-selected + 键盘左右/Home/End。
 */
function menuById(id: string) {
  const menu = TECHNIQUE_MENU.find((item) => item.id === id);
  if (!menu) throw new Error(`菜单 ${id} 不存在`);
  return menu;
}

function makeProps(overrides: Partial<TechniquePageProps> = {}): TechniquePageProps {
  return {
    kind: "germany",
    label: "辅盘",
    mode: "natal",
    step: "result",
    input: <div>输入</div>,
    result: <div>结果</div>,
    ...overrides,
  };
}

const menusWithSubTabs = TECHNIQUE_MENU.filter((menu) => (menu.subtabs?.length ?? 0) > 0);

describe("页内子页签条数据层", () => {
  it("8 个有子页签的菜单全部保留声明档位", () => {
    expect(menusWithSubTabs.map((menu) => menu.id)).toEqual([
      "auxchart",
      "relativechart",
      "shusuan",
      "mingother",
      "cnyibu",
      "calendar",
      "cntradition",
      "zeri",
    ]);
    for (const menu of menusWithSubTabs) {
      expect(workbenchTabs(menu), menu.id).toHaveLength(menu.subtabs!.length);
    }
  });

  it("占星 / 星运都是无子页签的独立模块（拆分后不再是一条两档的子页签条）", () => {
    expect(workbenchTabs(menuById("astrochart"))).toEqual([]);
    expect(workbenchTabs(menuById("direction"))).toEqual([]);
    // 两者共用引擎 kind（星运拿本命盘当基准），但模块身份是两个菜单
    expect(menuById("astrochart")?.kind).toBe("astrology");
    expect(menuById("direction")?.kind).toBe("astrology");
    expect(menuById("direction")?.entryHint).toBe("专业推运台");
  });

  it("进入任意档都标对激活项：kind 唯一认领优先于首档", () => {
    expect(activeSubtabFor(menuById("cntradition"), { kind: "auxiliary-gong12" })?.label).toBe("十二串宫");
    expect(activeSubtabFor(menuById("cnyibu"), { kind: "jinkou" })?.label).toBe("金口诀");
  });

  it("共享宿主 kind 不猜档位（germany 12 档 → 首档），显式档与记忆照常生效", () => {
    expect(activeSubtabFor(menuById("auxchart"), { kind: "germany" })?.id).toBe("germanytech");
    expect(activeSubtabFor(menuById("auxchart"), { tabId: "harmonic" })?.label).toBe("调波盘");
    expect(activeSubtabFor(menuById("zeri"), { remembered: "ziweizeri" })?.id).toBe("ziweizeri");
    expect(activeSubtabFor(menuById("auxchart"), {})?.id).toBe("germanytech");
    expect(activeSubtabFor(undefined, { kind: "bazi" })).toBeUndefined();
  });
});

describe("页内子页签条渲染", () => {
  it("14 档辅盘渲染出 tablist + 激活态，点选回传统一入口的 tab id", () => {
    const onSelectSubtab = vi.fn();
    const tabs = workbenchTabs(menuById("auxchart")).map((tab) => ({ id: tab.id, label: tab.label }));
    render(
      <TechniquePage
        {...makeProps({ subTabs: tabs, activeSubtab: "germanytech", onSelectSubtab })}
      />,
    );
    const strip = screen.getByTestId("technique-subtabs");
    expect(within(strip).getAllByRole("tab")).toHaveLength(14);
    expect(within(strip).getByRole("tab", { name: "变换盘" })).toBeInTheDocument();
    expect(within(strip).getByRole("tab", { name: "黄道制" })).toBeInTheDocument();
    expect(within(strip).getByRole("tablist")).toHaveAttribute("aria-label", "辅盘子技法");
    const active = screen.getByRole("tab", { name: "量化盘" });
    expect(active).toHaveAttribute("aria-selected", "true");
    expect(active).toHaveAttribute("tabindex", "0");
    expect(screen.getByRole("tab", { name: "调波盘" })).toHaveAttribute("tabindex", "-1");
    fireEvent.click(screen.getByRole("tab", { name: "调波盘" }));
    expect(onSelectSubtab).toHaveBeenCalledWith("harmonic");
  });

  it("星运模块没有页内子页签条（33 门推运在星运板自己的左轨，不占页内条）", () => {
    const tabs = workbenchTabs(menuById("direction")).map((tab) => ({ id: tab.id, label: tab.label }));
    render(
      <TechniquePage
        {...makeProps({ kind: "astrology", label: "星运推运", subTabs: tabs, onSelectSubtab: vi.fn() })}
      />,
    );
    expect(screen.queryByTestId("technique-subtabs")).toBeNull();
  });

  it("单档或无档不渲染条（不制造只有一个按钮的视觉噪音）", () => {
    render(<TechniquePage {...makeProps({ subTabs: [{ id: "natal", label: "本命" }], activeSubtab: "natal" })} />);
    expect(screen.queryByTestId("technique-subtabs")).toBeNull();
    render(<TechniquePage {...makeProps({ subTabs: [], onSelectSubtab: vi.fn() })} />);
    expect(screen.queryByTestId("technique-subtabs")).toBeNull();
  });
});

describe("子页签条键盘可达性", () => {
  it("平板横向栏可用左右方向键环绕移动，Home/End 到两端", async () => {
    vi.stubGlobal("matchMedia", (query: string) => ({
      media: query, matches: query === "(max-width: 1023px)",
      addEventListener: vi.fn(), removeEventListener: vi.fn(),
    }));
    const onSelectSubtab = vi.fn();
    const tabs = workbenchTabs(menuById("auxchart")).map((tab) => ({ id: tab.id, label: tab.label }));
    function ControlledPage() {
      const [activeSubtab, setActiveSubtab] = useState("germanytech");
      return <TechniquePage {...makeProps({ subTabs: tabs, activeSubtab, onSelectSubtab: (key) => { onSelectSubtab(key); setActiveSubtab(key); } })} />;
    }
    try {
    render(<ControlledPage />);
    const buttons = screen.getAllByRole("tab");
    act(() => buttons[0].focus());
    fireEvent.keyDown(buttons[0], { key: "ArrowLeft" });
    await waitFor(() => expect(onSelectSubtab).toHaveBeenLastCalledWith("zodiacsystems"));
    expect(document.activeElement).toBe(buttons[buttons.length - 1]);
    fireEvent.keyDown(buttons[buttons.length - 1], { key: "Home" });
    await waitFor(() => expect(onSelectSubtab).toHaveBeenLastCalledWith("germanytech"));
    expect(document.activeElement).toBe(buttons[0]);
    fireEvent.keyDown(buttons[0], { key: "ArrowRight" });
    await waitFor(() => expect(onSelectSubtab).toHaveBeenLastCalledWith("hellenastro"));
    expect(document.activeElement).toBe(buttons[1]);
    fireEvent.keyDown(buttons[1], { key: "End" });
    await waitFor(() => expect(onSelectSubtab).toHaveBeenLastCalledWith("zodiacsystems"));
    expect(document.activeElement).toBe(buttons[buttons.length - 1]);
    onSelectSubtab.mockClear();
    fireEvent.keyDown(buttons[buttons.length - 1], { key: "Tab" });
    expect(onSelectSubtab).not.toHaveBeenCalled();
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe("共享子技法切换栏", () => {
  it("手机上宿盘的长技法栏收进轻扫胶囊，给盘面保留完整宽度", () => {
    vi.stubGlobal("matchMedia", (query: string) => ({
      media: query, matches: query === "(max-width: 599px)" || query === "(max-width: 767px)",
      addEventListener: vi.fn(), removeEventListener: vi.fn(),
    }));
    try {
      const tabs = workbenchTabs(menuById("cnyibu")).map((tab) => ({ id: tab.id, label: tab.label }));
      render(<TechniquePage {...makeProps({ kind: "suzhan", label: "宿盘", subTabs: tabs,
        activeSubtab: "suzhan", onSelectSubtab: vi.fn() })} />);
      const strip = screen.getByTestId("technique-subtabs");
      expect(strip).toHaveAttribute("data-workbench-rail", "top");
      expect(within(strip).getByRole("button", { name: "选择宿盘子技法" })).toHaveTextContent("宿盘");
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("手机从轻扫胶囊展开全览面板浏览整组辅盘并跳转到当前子技法", async () => {
    vi.stubGlobal("matchMedia", (query: string) => ({
      media: query, matches: query === "(max-width: 599px)" || query === "(max-width: 767px)",
      addEventListener: vi.fn(), removeEventListener: vi.fn(),
    }));
    try {
      const onSelectSubtab = vi.fn();
      const tabs = workbenchTabs(menuById("auxchart")).map((tab) => ({ id: tab.id, label: tab.label }));
      render(<TechniquePage {...makeProps({ subTabs: tabs, activeSubtab: "germanytech", onSelectSubtab })} />);
      const strip = screen.getByTestId("technique-subtabs");
      expect(strip).toHaveAttribute("data-workbench-rail", "top");
      expect(within(strip).queryByRole("tablist")).not.toBeInTheDocument();
      const picker = within(strip).getByRole("button", { name: "选择辅盘子技法" });
      expect(picker).toHaveTextContent("量化盘");
      fireEvent.click(picker);
      const sheet = await screen.findByRole("dialog", { name: "辅盘子技法" });
      fireEvent.click(within(sheet).getByRole("button", { name: /黄道制/ }));
      expect(onSelectSubtab).toHaveBeenCalledExactlyOnceWith("zodiacsystems");
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("把子技法放在结果上方，保留选中态及左右键切换", async () => {
    const onSelectSubtab = vi.fn();
    const tabs = workbenchTabs(menuById("auxchart")).map((tab) => ({ id: tab.id, label: tab.label }));
    function ControlledPage() {
      const [activeSubtab, setActiveSubtab] = useState('germanytech');
      return <TechniquePage {...makeProps({ subTabs: tabs, activeSubtab,
        onSelectSubtab: value => { onSelectSubtab(value); setActiveSubtab(value); } })} />;
    }
    render(<ControlledPage />);

    const rail = screen.getByTestId("technique-subtabs");
    const list = within(rail).getByRole("tablist");
    const result = screen.getByText("结果");
    expect(list).toHaveAttribute("data-orientation", "horizontal");
    expect(rail).toHaveAttribute("data-workbench-rail", "top");
    expect(rail.compareDocumentPosition(result) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    const buttons = within(rail).getAllByRole("tab");
    act(() => buttons[0].focus());
    fireEvent.keyDown(buttons[0], { key: "ArrowRight" });
    await waitFor(() => expect(onSelectSubtab).toHaveBeenLastCalledWith("hellenastro"));
    expect(document.activeElement).toBe(buttons[1]);
    fireEvent.keyDown(buttons[1], { key: "ArrowLeft" });
    await waitFor(() => expect(buttons[0]).toHaveFocus());
    expect(onSelectSubtab).toHaveBeenLastCalledWith('germanytech');
    fireEvent.keyDown(buttons[0], { key: "ArrowLeft" });
    await waitFor(() => expect(onSelectSubtab).toHaveBeenLastCalledWith("zodiacsystems"));
  });
});
