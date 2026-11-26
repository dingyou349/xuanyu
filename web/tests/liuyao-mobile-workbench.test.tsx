import React from "react";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { LiuYaoNativeBoard } from "../src/renderers/liuyao/LiuYaoNativeBoard";
import { chooseSelectOption } from "./helpers/select";

const chart = { kind: "guazhan", params: { date: "2026-10-17", time: "12:00:00", zone: "+08:00",
  castMode: "manual", lines: "1,1,1,0,0,0", moving: "2" } };

it("手机以卦盘为主，起卦草稿和判读页签在抽屉中保留", async () => {
  vi.stubGlobal("matchMedia", (query: string) => ({
    media: query, matches: query === "(max-width: 767px)",
    addEventListener: vi.fn(), removeEventListener: vi.fn(),
  }));
  const view = render(<LiuYaoNativeBoard chart={chart} />);
  try {
    const original = await screen.findByRole("list", { name: "本卦六爻 地天泰" });
    expect(original).toBeVisible();
    expect(screen.queryByRole("tablist", { name: "六爻页签" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "六爻参数" }));
    let settings = screen.getByRole("dialog", { name: "六爻参数" });
    chooseSelectOption("六爻起卦方式", "数字卦");
    fireEvent.change(within(settings).getByLabelText("六爻报数"), { target: { value: "123456" } });
    fireEvent.click(within(settings).getByRole("button", { name: "关闭" }));
    fireEvent.click(screen.getByRole("button", { name: "六爻参数" }));
    settings = screen.getByRole("dialog", { name: "六爻参数" });
    expect(within(settings).getByLabelText("六爻报数")).toHaveValue("123456");
    fireEvent.click(within(settings).getByRole("button", { name: "关闭" }));

    fireEvent.click(screen.getByRole("button", { name: "六爻判读" }));
    let details = screen.getByRole("dialog", { name: "六爻判读" });
    fireEvent.click(within(details).getByRole("tab", { name: "装卦" }));
    expect(within(details).getByRole("table", { name: "六爻装卦表" })).toBeVisible();
    expect(within(details).queryByRole("tabpanel", { name: "概览" })).toBeNull();
    const selectedTab = within(details).getByRole("tab", { name: "装卦" });
    selectedTab.focus();
    fireEvent.keyDown(selectedTab, { key: "ArrowRight" });
    expect(within(details).getByRole("tab", { name: "断诀" })).toHaveAttribute("aria-selected", "true");
    fireEvent.click(within(details).getByRole("tab", { name: "装卦" }));
    fireEvent.click(within(details).getByRole("button", { name: "关闭" }));
    fireEvent.click(screen.getByRole("button", { name: "六爻判读" }));
    details = screen.getByRole("dialog", { name: "六爻判读" });
    expect(within(details).getByRole("tab", { name: "装卦" })).toHaveAttribute("aria-selected", "true");
    expect(within(details).getByRole("table", { name: "六爻装卦表" })).toBeVisible();
    fireEvent.keyDown(details, { key: "Escape" });
    expect(screen.queryByRole("dialog", { name: "六爻判读" })).toBeNull();
  } finally {
    view.unmount();
    vi.unstubAllGlobals();
  }
});
