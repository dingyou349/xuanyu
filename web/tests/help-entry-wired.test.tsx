import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import App from "../src/App";

// Help text itself is covered separately; here the real App owns its entry and key.
vi.mock("../src/renderers/help/HelpSheet", () => {
  const MockHelpSheet = ({ open, kind, onClose }: { open: boolean; kind?: string; onClose: () => void }) =>
    open ? <div role="dialog" aria-label="操作手册">
      <div>手册:{kind}</div><button type="button" onClick={onClose}>关闭</button>
    </div> : null;
  return { default: MockHelpSheet, HelpSheet: MockHelpSheet };
});
vi.mock("../src/direction/AstroDirectBoard", () => ({ AstroDirectBoard: () => <div>星运板</div> }));

beforeEach(() => {
  localStorage.clear();
  window.history.replaceState(null, "", "/#chart/input/bazi");
  vi.stubGlobal("fetch", async () => Response.json([]));
});
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

describe("全局顶栏 · 操作手册入口", () => {
  it("打开当前技法手册，关闭后卸载", async () => {
    render(<App />);
    expect(screen.queryByRole("dialog", { name: "操作手册" })).toBeNull();
    fireEvent.click(within(screen.getByTestId("topbar-actions")).getByRole("button", { name: "设置" }));
    fireEvent.click(await screen.findByRole("menuitem", { name: /操作手册/ }));
    expect(await screen.findByRole("dialog", { name: "操作手册" })).toHaveTextContent("手册:bazi");
    fireEvent.click(screen.getByRole("button", { name: "关闭" }));
    expect(screen.queryByRole("dialog", { name: "操作手册" })).toBeNull();
  });

  it("切换技法后打开的手册跟随当前技法", async () => {
    render(<App />);
    fireEvent.click(within(screen.getByTestId("topbar-actions")).getByRole("button", { name: "设置" }));
    fireEvent.click(await screen.findByRole("menuitem", { name: /操作手册/ }));
    expect(await screen.findByRole("dialog", { name: "操作手册" })).toHaveTextContent("手册:bazi");
    act(() => {
      window.history.pushState(null, "", "/#chart/input/ziwei");
      window.dispatchEvent(new PopStateEvent("popstate"));
    });
    expect(await screen.findByRole("dialog", { name: "操作手册" })).toHaveTextContent("手册:ziwei");
  });

  it("星运借用占星引擎时仍打开星运手册", async () => {
    window.history.replaceState(null, "", "/#chart/direction");
    render(<App />);
    fireEvent.click(within(screen.getByTestId("topbar-actions")).getByRole("button", { name: "设置" }));
    fireEvent.click(await screen.findByRole("menuitem", { name: /操作手册/ }));
    expect(await screen.findByRole("dialog", { name: "操作手册" })).toHaveTextContent("手册:direction");
  });
});
