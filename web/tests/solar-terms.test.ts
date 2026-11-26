import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createElement } from "react";
import { render } from "@testing-library/react";
import { SolarTermHead } from "../src/ai/AiSolarTermChrome";
import { HomeHero } from "../src/pages/home/HomeHero";
import {
  SOLAR_TERMS,
  SOLAR_TERM_PREF_STORAGE_KEY,
  applySolarTermTheme,
  fallbackSolarTerm,
  readEffectiveSolarTerm,
  readSolarTermPref,
  resolveSolarTerm,
  saveSolarTermPref,
} from "../src/design/solarTerms";

describe("二十四节气七十二候与时令偏好", () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.removeAttribute("data-term");
    document.documentElement.removeAttribute("data-season");
    document.documentElement.removeAttribute("data-term-mode");
    document.documentElement.style.cssText = "";
  });

  afterEach(() => {
    localStorage.clear();
  });

  it("24 节气各配完整三候（共 72 候）及中国传统色雅称", () => {
    expect(SOLAR_TERMS).toHaveLength(24);
    const allPentads = SOLAR_TERMS.flatMap((term) => term.pentads);
    expect(allPentads).toHaveLength(72);
    for (const term of SOLAR_TERMS) {
      expect(term.traditionalColor.trim().length).toBeGreaterThan(1);
      expect(term.pentads).toHaveLength(3);
      for (const p of term.pentads) expect(p.trim().length).toBeGreaterThan(1);
    }
  });

  it("按交节进度实算初候 / 二候 / 三候", () => {
    // 2026-03-20 为春分附近（初候），+6 日进入二候，+12 日进入三候
    const early = resolveSolarTerm(new Date(2026, 2, 21, 12, 0, 0));
    const mid = resolveSolarTerm(new Date(2026, 2, 27, 12, 0, 0));
    const late = resolveSolarTerm(new Date(2026, 3, 2, 12, 0, 0));
    expect(early?.current.name).toBe("春分");
    expect(early?.pentad).toEqual({ order: 1, label: "初候", name: "玄鸟至" });
    expect(mid?.pentad).toEqual({ order: 2, label: "二候", name: "雷乃发声" });
    expect(late?.pentad).toEqual({ order: 3, label: "三候", name: "始电" });
  });

  it("支持驻留品鉴指定节气与静默模式持久化", () => {
    expect(readSolarTermPref()).toEqual({ mode: "auto", pinnedTermName: null });

    saveSolarTermPref({ mode: "pinned", pinnedTermName: "白露" });
    expect(readSolarTermPref()).toEqual({ mode: "pinned", pinnedTermName: "白露" });
    const pinned = readEffectiveSolarTerm(new Date(2026, 2, 21));
    expect(pinned.current.name).toBe("白露");
    expect(pinned.pentad.label).toBe("初候");
    expect(pinned.pentad.name).toBe("鸿雁来");

    saveSolarTermPref({ mode: "quiet", pinnedTermName: null });
    expect(JSON.parse(localStorage.getItem(SOLAR_TERM_PREF_STORAGE_KEY) ?? "{}")).toEqual({
      mode: "quiet",
      pinnedTermName: null,
    });
  });

  it("驻留态标记 isPinned 且不携带其它节气的交节时刻", () => {
    const at = new Date(2026, 2, 21, 12, 0, 0);
    const auto = resolveSolarTerm(at);
    expect(auto).not.toBeNull();

    const pinned = readEffectiveSolarTerm(at, { mode: "pinned", pinnedTermName: "白露" });
    expect(pinned.current.name).toBe("白露");
    expect(pinned.isPinned).toBe(true);
    // 驻留态的时刻字段一律置空：驻留的是白露，实算出来的却是春分。
    expect(pinned.startedAt).toBeNull();
    expect(pinned.nextAt).toBeNull();
    expect(pinned.dayInto).toBe(1);
    expect(pinned.spanDays).toBe(15);
    expect(pinned.progress).toBe(0);
    expect(pinned.pentad).toEqual({ order: 1, label: "初候", name: "鸿雁来" });
    // 实算时刻确实存在，只是不属于驻留节气。
    expect(auto?.current.name).toBe("春分");
    expect(auto?.startedAt).toBeInstanceOf(Date);
    expect(auto?.startedAt?.getTime()).not.toBe(pinned.startedAt);
  });

  it("auto 与离线兜底各自保留原有语义", () => {
    const auto = readEffectiveSolarTerm(new Date(2026, 2, 21, 12, 0, 0), { mode: "auto", pinnedTermName: null });
    expect(auto.isPinned).toBe(false);
    expect(auto.isFallback).toBe(false);
    expect(auto.startedAt).toBeInstanceOf(Date);
    expect(auto.nextAt).toBeInstanceOf(Date);

    const fallback = fallbackSolarTerm();
    expect(fallback.isPinned).toBe(false);
    expect(fallback.isFallback).toBe(true);
    expect(fallback.startedAt).toEqual(new Date(2026, 2, 20, 11, 6, 0));
    expect(fallback.nextAt).toEqual(new Date(2026, 3, 4, 22, 39, 0));
  });

  it("驻留态在问策页头显示所选节气", () => {
    const pinned = readEffectiveSolarTerm(new Date(2026, 2, 21, 12, 0, 0), { mode: "pinned", pinnedTermName: "白露" });
    const header = render(createElement(SolarTermHead, { state: pinned }));
    expect(header.container.textContent).toContain("白露");
    expect(header.container.textContent).not.toContain("交节");
  });

  it("首页节气行只在 auto 实算态展示交节时刻", () => {
    const renderHero = () =>
      render(createElement(HomeHero, {
        onBrowse: () => {},
      }));

    saveSolarTermPref({ mode: "auto", pinnedTermName: null });
    const auto = renderHero();
    expect(auto.container.querySelector(".xy-term-line")?.textContent).toContain("交节");
    auto.unmount();

    saveSolarTermPref({ mode: "pinned", pinnedTermName: "白露" });
    const pinned = renderHero();
    const line = pinned.container.querySelector(".xy-term-line")?.textContent ?? "";
    expect(line).toContain("白露");
    expect(line).not.toContain("交节");
  });

  it("applySolarTermTheme 在 quiet 模式下关闭宣彩晕染并写入 data-term-mode", () => {
    const state = fallbackSolarTerm();
    const root = document.createElement("div");

    applySolarTermTheme(state, root, { isDark: false, mode: "auto" });
    expect(root.getAttribute("data-term")).toBe("春分");
    expect(root.getAttribute("data-season")).toBe("spring");
    expect(root.getAttribute("data-term-mode")).toBe("auto");
    expect(root.style.getPropertyValue("--xy-term-wash-hero")).toContain("rgba(");

    applySolarTermTheme(state, root, { isDark: false, mode: "quiet" });
    expect(root.getAttribute("data-term-mode")).toBe("quiet");
    expect(root.style.getPropertyValue("--xy-term-wash-hero")).toBe("transparent");
  });
});

import { applySurfaceMood, surfaceMoodForPage } from "../src/shell/appearance";

describe("双场域渲染协议 (seasonal / studio)", () => {
  it("排盘与 3D 天文馆自动进入纯净 studio 场域，其余根页面保持 seasonal 时令场域", () => {
    expect(surfaceMoodForPage("home")).toBe("seasonal");
    expect(surfaceMoodForPage("techniques")).toBe("seasonal");
    expect(surfaceMoodForPage("lidian")).toBe("seasonal");
    expect(surfaceMoodForPage("ai")).toBe("seasonal");
    expect(surfaceMoodForPage("profile")).toBe("seasonal");
    expect(surfaceMoodForPage("chart")).toBe("studio");
    expect(surfaceMoodForPage("planetarium")).toBe("studio");

    const root = document.createElement("div");
    applySurfaceMood("seasonal", root);
    expect(root.getAttribute("data-surface-mood")).toBe("seasonal");
    applySurfaceMood("studio", root);
    expect(root.getAttribute("data-surface-mood")).toBe("studio");
  });
});
