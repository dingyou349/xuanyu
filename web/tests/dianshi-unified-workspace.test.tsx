// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import * as aiModelService from "../src/aiModelService";
import { readXuanshiToolData } from "../src/ai/xuanshiReadTools";
import { DianJiWorkspace } from "../src/dianji/DianJiWorkspace";
import { XuanShiView } from "../src/xuanshi/XuanShiView";
import {
  findBooksForFigure,
  findCanonsForTechniqueText,
  findFigureSlugForBook,
  searchWorldKnowledge,
} from "../src/dianshi/data/dianshiBridge";
import { WORLD_CANONS } from "../src/dianshi/data/worldCanonsData";
import {
  DIANSHI_READING_PATHS,
  TECHNIQUE_LINEAGES,
  WORLD_CIVILIZATION_EPOCHS,
  WORLD_MASTERS,
} from "../src/dianshi/data/worldTimelineData";
import { readRouteFromWindow, routeToRouterPath } from "../src/routes/appRoute";
import { PrecisionTopRail, spatialModeForPage } from "../src/shell/PrecisionTopRail";
import { QuietStudySidebar } from "../src/shell/QuietStudySidebar";

afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.restoreAllMocks();
});

describe("DianShiGuan Offline World Knowledge & Bidirectional Bridge", () => {
  it("contains rich Chinese & Global canons, 7 synchronous epochs, 5 reading paths, 6 lineages, and 14 world masters", () => {
    expect(WORLD_CANONS.length).toBeGreaterThanOrEqual(25);
    expect(WORLD_CIVILIZATION_EPOCHS).toHaveLength(7);
    expect(DIANSHI_READING_PATHS).toHaveLength(5);
    expect(TECHNIQUE_LINEAGES).toHaveLength(6);
    expect(WORLD_MASTERS).toHaveLength(14);

    // Every step in every reading path resolves to a real canon entry
    const canonIds = new Set(WORLD_CANONS.map((c) => c.id));
    for (const path of DIANSHI_READING_PATHS) {
      for (const step of path.steps) {
        expect(canonIds.has(step.canonId)).toBe(true);
      }
    }
  });

  it("cross-links XuanShi figure slugs <-> real dianji.sqlite book IDs and searches world knowledge", () => {
    expect(findFigureSlugForBook("kr3g0042", "万民英")).toBe("fig-万民英");
    expect(findFigureSlugForBook("kr3g0020", "郭璞")).toBe("fig-guopu");
    expect(findFigureSlugForBook("kr3g0005", "邵雍")).toBe("fig-shao-yong");

    const wanBooks = findBooksForFigure("fig-万民英", "万民英");
    expect(wanBooks.map((b) => b.bookId)).toEqual(expect.arrayContaining(["kr3g0042", "kr3g0041"]));

    const ziweiCanons = findCanonsForTechniqueText("紫微斗数四化");
    expect(ziweiCanons.some((c) => c.dianjiBookId === "ziweidoushu-quanshu")).toBe(true);

    const ptolemy = searchWorldKnowledge("托勒密");
    expect(ptolemy.canons.some((c) => c.id === "canon-tetrabiblos")).toBe(true);
    expect(ptolemy.masters.some((m) => m.id === "master-ptolemy")).toBe(true);

    const silkRoad = searchWorldKnowledge("宿曜经");
    expect(silkRoad.canons.some((c) => c.id === "canon-suyao-jing")).toBe(true);
    expect(silkRoad.epochs.some((e) => e.id === "epoch-tang-abbasid")).toBe(true);
  });

  it("surfaces world canon & master references inside AI readXuanshiToolData search_xuanshi", async () => {
    const [res] = await readXuanshiToolData(
      [{ id: "w1", name: "search_xuanshi", args: { query: "托勒密", kind: "techniques", limit: 5, offset: 0 } }],
      async () => ({ techniques: [{ slug: "t1", name: "禄命", category: "命理", one_liner: "干支论命" }] }),
    );
    const parsed = JSON.parse(res.content);
    expect(Array.isArray(parsed.worldReferences)).toBe(true);
    expect(parsed.worldReferences.some((r: { title: string }) => r.title.includes("四书"))).toBe(true);
    expect(parsed.worldReferences.some((r: { title: string }) => r.title.includes("托勒密"))).toBe(true);
  });
});

describe("Independent DianJi & XuanShi Top-Level Spaces & LingShu Companion", () => {
  it("registers dianji and xuanshi as two independent top-level spaces across routes, top rail, and sidebar", () => {
    history.replaceState(null, "", "/dianji");
    expect(readRouteFromWindow()).toEqual({ page: "dianji", step: "input" });
    expect(routeToRouterPath({ page: "dianji", step: "input" })).toBe("/dianji");

    history.replaceState(null, "", "/xuanshi/events");
    expect(readRouteFromWindow()).toEqual({ page: "xuanshi", step: "input", subtab: "events" });
    expect(routeToRouterPath({ page: "xuanshi", step: "input", subtab: "figures" })).toBe("/xuanshi/figures");

    expect(spatialModeForPage("dianji")).toBe("dianji");
    expect(spatialModeForPage("xuanshi")).toBe("xuanshi");
    expect(spatialModeForPage("lidian")).toBe("lidian");

    const onNavigate = vi.fn();
    render(<PrecisionTopRail page="dianji" onNavigate={onNavigate} />);
    const dianjiRailBtn = screen.getByRole("button", { name: "典籍" });
    expect(dianjiRailBtn).toHaveAttribute("aria-current", "page");
    fireEvent.click(screen.getByRole("button", { name: "玄学史" }));
    expect(onNavigate).toHaveBeenCalledWith("xuanshi");

    cleanup();
    render(<QuietStudySidebar page="xuanshi" collapsed={false} onToggleCollapse={vi.fn()} onNavigate={onNavigate} />);
    expect(screen.getByRole("button", { name: "玄学史" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("button", { name: "典籍" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "历典" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "典史馆" })).toBeNull();
  });

  it("mounts LingShu AI reading companion cleanly in standalone DianJiWorkspace and supports handoff", async () => {
    vi.stubGlobal("fetch", async () => Response.json({ totals: { books: 186, chapters: 1694, chars: 6620000 }, categories: [], books: [] }));
    vi.spyOn(aiModelService, "streamChatCompletion").mockImplementation(async (opts) => {
      opts.onChunk("先读《渊海子平》与《滴天髓》，打牢格局根基。");
      return "先读《渊海子平》与《滴天髓》，打牢格局根基。";
    });
    const onAskAiTopic = vi.fn();

    render(<DianJiWorkspace onAskAiTopic={onAskAiTopic} />);
    expect(screen.getByRole("heading", { name: "典籍书房" })).toBeInTheDocument();
    fireEvent.click(screen.getByTestId("dianji-companion-btn"));

    await waitFor(() => {
      expect(screen.getByTestId("dianshi-desktop-ai-drawer")).toBeInTheDocument();
      expect(screen.getByText(/先读《渊海子平》/)).toBeInTheDocument();
    });
    expect(onAskAiTopic).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: /转入完整问策继续深聊/ }));
    expect(onAskAiTopic).toHaveBeenCalledWith(
      expect.stringContaining("典籍书房"),
      expect.stringContaining("186"),
    );
    vi.unstubAllGlobals();
  });

  it("mounts LingShu AI reading companion cleanly in standalone XuanShiView and supports handoff", async () => {
    vi.stubGlobal("fetch", async () => Response.json({}));
    vi.spyOn(aiModelService, "streamChatCompletion").mockImplementation(async (opts) => {
      opts.onChunk("中国玄学史自先秦龟卜筮法演进至汉唐星命体系。");
      return "中国玄学史自先秦龟卜筮法演进至汉唐星命体系。";
    });
    const onAskAiTopic = vi.fn();

    render(<XuanShiView embedded theme="ink" onAskAiTopic={onAskAiTopic} />);
    expect(screen.getByRole("navigation", { name: "玄学史分馆" })).toBeInTheDocument();
    fireEvent.click(screen.getByTestId("xuanshi-companion-btn"));

    await waitFor(() => {
      expect(screen.getByTestId("dianshi-desktop-ai-drawer")).toBeInTheDocument();
      expect(screen.getByText(/自先秦龟卜筮法演进/)).toBeInTheDocument();
    });
    expect(onAskAiTopic).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: /转入完整问策继续深聊/ }));
    expect(onAskAiTopic).toHaveBeenCalledWith(
      expect.stringContaining("中国玄学史"),
      expect.stringContaining("中国玄学史"),
    );
    vi.unstubAllGlobals();
  });
});
