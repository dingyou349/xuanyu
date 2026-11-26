import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { ProfileSolarTermPanel } from "../src/pages/profile/ProfileSolarTermPanel";
import {
  SOLAR_TERM_PREF_EVENT,
  SOLAR_TERM_PREF_STORAGE_KEY,
  readSolarTermPref,
  saveSolarTermPref,
} from "../src/design/solarTerms";

describe("时令外观面板", () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.removeAttribute("data-term");
    document.documentElement.removeAttribute("data-term-mode");
  });

  afterEach(() => {
    localStorage.clear();
  });

  it("默认随节气流转，并显示当前节气与传统色", () => {
    render(<ProfileSolarTermPanel />);
    const group = screen.getByRole("radiogroup", { name: "节气外观模式" });
    expect(within(group).getByRole("radio", { name: "随节气流转" })).toHaveAttribute("aria-checked", "true");
    expect(within(group).getByRole("radio", { name: "驻留品鉴" })).toHaveAttribute("aria-checked", "false");
    // 卷首必须给出当令节气名与色名，而不是只留一个开关。
    expect(screen.getByText(/·\s*\S+月$/)).toBeTruthy();
  });

  it("切到驻留品鉴后展开 24 节气并持久化选择", () => {
    render(<ProfileSolarTermPanel />);
    fireEvent.click(screen.getByRole("radio", { name: "驻留品鉴" }));
    expect(readSolarTermPref().mode).toBe("pinned");
    expect(readSolarTermPref().pinnedTermName).toBeTruthy();

    const terms = screen.getByRole("radiogroup", { name: "选择驻留节气" });
    expect(within(terms).getAllByRole("radio")).toHaveLength(24);

    fireEvent.click(within(terms).getByRole("radio", { name: "白露" }));
    expect(readSolarTermPref()).toEqual({ mode: "pinned", pinnedTermName: "白露" });
    expect(within(terms).getByRole("radio", { name: "白露" })).toHaveAttribute("aria-checked", "true");
  });

  it("静默模式清空驻留节气并广播偏好事件（供根元素重绘）", () => {
    saveSolarTermPref({ mode: "pinned", pinnedTermName: "春分" });
    const listener = vi.fn();
    window.addEventListener(SOLAR_TERM_PREF_EVENT, listener);
    try {
      render(<ProfileSolarTermPanel />);
      fireEvent.click(screen.getByRole("radio", { name: "静默素雅" }));
      expect(readSolarTermPref()).toEqual({ mode: "quiet", pinnedTermName: null });
      expect(listener).toHaveBeenCalled();
      // 静默档不再展开 24 节气列表。
      expect(screen.queryByRole("radiogroup", { name: "选择驻留节气" })).toBeNull();
    } finally {
      window.removeEventListener(SOLAR_TERM_PREF_EVENT, listener);
    }
  });

  it("写盘统一走规范化入口：非法驻留值不会停留", () => {
    saveSolarTermPref({ mode: "pinned", pinnedTermName: "不存在的节气" });
    expect(readSolarTermPref()).toEqual({ mode: "auto", pinnedTermName: null });
    expect(JSON.parse(localStorage.getItem(SOLAR_TERM_PREF_STORAGE_KEY) ?? "{}")).toEqual({
      mode: "auto",
      pinnedTermName: null,
    });
  });
});
