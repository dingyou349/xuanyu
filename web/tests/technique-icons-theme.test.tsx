import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import App from "../src/App";
import {
  TechniqueGlyph,
  getTechniqueThemedStyle,
  getTechniqueIconGradient,
} from "../src/components/TechniqueGlyph";
import { TECHNIQUE_METADATA } from "../src/domainRegistry";

describe("Technique Icons Vector Design & Multi-Theme Color Adaptation", () => {
  beforeEach(() => {
    localStorage.clear();
    window.history.replaceState(null, "", "/chart/input");
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("TechniqueGlyph renders pure SVG elements without emoji font dependencies for key techniques", () => {
    const sampleKinds = [
      "astrology",
      "bazi",
      "ziwei",
      "qizhengkin",
      "qimen",
      "guazhan",
      "tarot",
      "fengshui",
      "taiyi",
      "lingqijing",
      "geomancy",
      "chart3d",
      "nongli",
      "fenzhi",
    ];

    sampleKinds.forEach((kind) => {
      const { container } = render(<TechniqueGlyph kind={kind} theme="obsidian" size={24} />);
      const svg = container.querySelector("svg");
      expect(svg).toBeDefined();
      expect(svg?.getAttribute("viewBox")).toBe("0 0 24 24");
      expect(svg?.classList.contains(`glyph-${kind}`)).toBe(true);
      // Ensure SVG contains actual vector paths, lines, or polygons
      const vectorElements = svg?.querySelectorAll("path, circle, line, polygon, rect, ellipse");
      expect(vectorElements?.length).toBeGreaterThan(0);
    });
  });

  it("getTechniqueThemedStyle returns ink/paper palettes and maps legacy ids", () => {
    const ink = getTechniqueThemedStyle("astrology", "ink");
    const paper = getTechniqueThemedStyle("astrology", "paper");
    expect(ink.color).toBe("var(--xy-accent)");
    expect(paper.color).toBe("var(--xy-accent)");
    expect(getTechniqueThemedStyle("astrology", "obsidian")).toEqual(ink);
    expect(getTechniqueThemedStyle("astrology", "moonlit")).toEqual(paper);
    expect(ink.background).not.toBe(paper.background);
  });

  it("getTechniqueIconGradient follows ink/paper and maps legacy ids", () => {
    const ink = getTechniqueIconGradient("tarot");
    const paper = getTechniqueIconGradient("tarot", "paper");
    expect(ink).toBe(getTechniqueIconGradient("tarot", "obsidian"));
    expect(paper).toBe(getTechniqueIconGradient("tarot", "moonlit"));
    expect(ink).not.toBe(paper);
  });

  it("TECHNIQUE_METADATA contains no tacky multicolor emojis in icon field", () => {
    const emojiRegex = /[\u{1F300}-\u{1F64F}\u{1F680}-\u{1F6FF}\u{1F900}-\u{1F9FF}\u{1F1E0}-\u{1F1FF}]/u;
    for (const [key, meta] of Object.entries(TECHNIQUE_METADATA)) {
      if (emojiRegex.test(meta.icon)) {
        console.log("FAILING EMOJI KEY:", key, meta.icon, meta.icon.codePointAt(0)?.toString(16));
      }
      expect(emojiRegex.test(meta.icon)).toBe(false);
    }
  });

  it("home quick technique cards render SVG icons", async () => {
    window.history.replaceState(null, "", "/home");
    vi.stubGlobal("fetch", async (url: string) => {
      if (url.endsWith("/modules")) {
        return Response.json([
          { kind: "astrology", label: "占星星盘", group: "基础排盘", optionFields: [] },
          { kind: "bazi", label: "四柱八字", group: "基础排盘", optionFields: [] },
          { kind: "ziwei", label: "紫微斗数", group: "基础排盘", optionFields: [] },
        ]);
      }
      return Response.json({ coreConfigured: true });
    });

    vi.stubGlobal("matchMedia", (query: string) => ({
      matches: query.includes("min-width: 1024px"),
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }));
    render(<App />);
    fireEvent.click(await screen.findByRole("tab", { name: "浑天观象" }));
    await waitFor(() => {
      expect(screen.getByRole("navigation", { name: "核心排盘技法" }).querySelector("svg")).toBeTruthy();
    });
  });
});
