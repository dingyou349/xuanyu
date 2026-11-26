import { useState } from "react";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ShuSuanTechniqueRail, type ShuSuanTechniqueRailProps } from "../src/renderers/shusuan/ShuSuanTechniqueRail";
import { SCHOOL_NAV, type ShuSuanSchool } from "../src/renderers/shusuan/shusuanConstants";
import { Tabs } from "../src/components/ui/tabs";
import { useTechniqueRail } from "../src/components/workbench/TechniqueRail";

function StandaloneRail({ activeSchool, onSelectSchool }: Omit<ShuSuanTechniqueRailProps, "layout">) {
  const layout = useTechniqueRail(SCHOOL_NAV.length);
  return <Tabs orientation={layout.orientation} value={activeSchool === "zhengguan" ? "zhengchuan" : activeSchool}
    onValueChange={onSelectSchool}>
    <ShuSuanTechniqueRail layout={layout} activeSchool={activeSchool} onSelectSchool={onSelectSchool} />
  </Tabs>;
}

function viewport(initial: boolean) {
  let matches = initial;
  const compact = "(max-width: 1023px)";
  const listeners = new Set<(event: MediaQueryListEvent) => void>();
  vi.stubGlobal("matchMedia", vi.fn((media: string) => ({
    media, get matches() { return matches && media === compact; }, onchange: null,
    addEventListener: (_type: string, fn: (event: MediaQueryListEvent) => void) => { if (media === compact) listeners.add(fn); },
    removeEventListener: (_type: string, fn: (event: MediaQueryListEvent) => void) => listeners.delete(fn),
    addListener: (fn: (event: MediaQueryListEvent) => void) => { if (media === compact) listeners.add(fn); },
    removeListener: (fn: (event: MediaQueryListEvent) => void) => listeners.delete(fn),
    dispatchEvent: () => true,
  })));
  return (next: boolean) => act(() => {
    matches = next;
    listeners.forEach((fn) => fn({ matches, media: compact } as MediaQueryListEvent));
  });
}

afterEach(() => vi.unstubAllGlobals());

describe("数算技法导航", () => {
  it("桌面使用单一 Tab 停靠点的垂直页签，并支持方向键循环选择", async () => {
    viewport(false);
    const selected = vi.fn();
    function Fixture() {
      const [school, setSchool] = useState<ShuSuanSchool>("shaozi");
      return <StandaloneRail activeSchool={school} onSelectSchool={(next) => { selected(next); setSchool(next); }} />;
    }
    render(<Fixture />);
    const list = screen.getByRole("navigation", { name: "数算技法导航" });
    const tabs = within(list).getAllByRole("tab");
    expect(tabs).toHaveLength(9);
    expect(within(list).getByRole('tablist')).toHaveAttribute('aria-orientation', 'vertical');
    expect(tabs.filter((tab) => tab.tabIndex === 0)).toHaveLength(1);
    expect(tabs[0]).toHaveAttribute("aria-selected", "true");
    expect(tabs[0]).toHaveAttribute("data-slot", "tabs-trigger");
    act(() => tabs[0].focus());
    fireEvent.keyDown(tabs[0], { key: "ArrowDown" });
    await waitFor(() => expect(tabs[1]).toHaveFocus());
    expect(tabs[1]).toHaveAttribute("aria-selected", "true");
    expect(tabs[0]).toHaveAttribute("aria-selected", "false");
    expect(selected).toHaveBeenCalledTimes(1);
    expect(selected).toHaveBeenLastCalledWith("tieban");
    fireEvent.keyDown(tabs[1], { key: "End" });
    await waitFor(() => expect(tabs[8]).toHaveFocus());
    fireEvent.keyDown(tabs[8], { key: "ArrowDown" });
    await waitFor(() => expect(tabs[0]).toHaveFocus());
  });

  it("平板改为横向导航，并保留再次点击当前技法的行为", async () => {
    const resize = viewport(false);
    const selected = vi.fn();
    function Fixture() {
      const [school, setSchool] = useState<ShuSuanSchool>("shaozi");
      return <StandaloneRail activeSchool={school} onSelectSchool={(next) => { selected(next); setSchool(next); }} />;
    }
    render(<Fixture />);
    const list = screen.getByRole("navigation", { name: "数算技法导航" });
    const tabs = within(list).getAllByRole("tab");
    fireEvent.click(tabs[0]);
    expect(selected).toHaveBeenCalledTimes(1);
    expect(selected).toHaveBeenLastCalledWith("shaozi");
    resize(true);
    expect(within(list).getByRole('tablist')).not.toHaveAttribute('aria-orientation', 'vertical');
    act(() => tabs[0].focus());
    fireEvent.keyDown(tabs[0], { key: "ArrowRight" });
    await waitFor(() => expect(tabs[1]).toHaveFocus());
    expect(tabs[1]).toHaveAttribute("aria-selected", "true");
    expect(selected).toHaveBeenCalledTimes(2);
    fireEvent.click(tabs[1]);
    expect(selected).toHaveBeenCalledTimes(3);
    fireEvent.click(tabs[2]);
    expect(selected).toHaveBeenCalledTimes(4);
    expect(selected).toHaveBeenLastCalledWith("fendjing");
  });

  it("正传别名保留当前项并可再次触发导航", () => {
    const selected = vi.fn();
    render(<StandaloneRail activeSchool="zhengguan" onSelectSchool={selected} />);
    const current = within(screen.getByRole("navigation", { name: "数算技法导航" })).getByRole("tab", { name: "神数正传" });
    expect(current).toHaveAttribute("aria-selected", "true");
    fireEvent.click(current);
    expect(selected).toHaveBeenCalledExactlyOnceWith("zhengchuan");
  });
});
