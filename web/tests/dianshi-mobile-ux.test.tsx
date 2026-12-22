// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as aiModelService from "../src/aiModelService";
import { DianJiWorkspace } from "../src/dianji/DianJiWorkspace";
import { DianjiMobileParagraphSheet } from "../src/dianji/reader/DianjiMobileParagraphSheet";
import { DianjiTocRail } from "../src/dianji/reader/DianjiTocRail";
import { FloatingIosTabBar } from "../src/shell/FloatingIosTabBar";
import { setShellScrollTop } from "../src/shell/shellScroll";
import { XuanShiView } from "../src/xuanshi/XuanShiView";

function mockPhoneViewport(width = 375) {
  Object.defineProperty(window, "innerWidth", { value: width, writable: true, configurable: true });
  Object.defineProperty(window, "matchMedia", {
    writable: true,
    configurable: true,
    value: vi.fn((query: string) => ({
      matches:
        query.includes("max-width: 767px") ||
        query.includes("max-width: 1023px") ||
        query.includes("width <= 480px"),
      media: query,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  });
}

beforeEach(() => {
  mockPhoneViewport(375);
});

afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.restoreAllMocks();
});

describe("Standalone DianJi & XuanShi Mobile Deep Adaptation (375px)", () => {
  it("renders 4-tab mobile floating iOS pill dock with independent 典籍 & 玄学史 entries", () => {
    const onNavigate = vi.fn();
    render(<FloatingIosTabBar page="dianji" onNavigate={onNavigate} onOpenSearch={vi.fn()} />);

    for (const label of ["问策", "排盘", "典籍", "玄学史"]) {
      expect(screen.getByRole("button", { name: label })).toBeInTheDocument();
    }
    expect(screen.queryByRole("button", { name: "典史馆" })).toBeNull();
    expect(screen.getByRole("button", { name: "典籍" })).toHaveAttribute("aria-current", "page");

    fireEvent.click(screen.getByRole("button", { name: "玄学史" }));
    expect(onNavigate).toHaveBeenCalledWith("xuanshi");
  });

  it("keeps floating bottom dock expanded during programmatic scroll restore on back navigation, while collapsing on user scroll down", () => {
    const { container } = render(
      <FloatingIosTabBar page="techniques" onNavigate={vi.fn()} onOpenSearch={vi.fn()} />,
    );
    const wrap = container.querySelector(".xy-ios-dock-wrap") as HTMLElement;
    expect(wrap).not.toHaveClass("is-minimized");

    // Simulate returning to /techniques where useAppCoreState restores scrollTop = 320
    setShellScrollTop(320);
    Object.defineProperty(window, "scrollY", { value: 320, writable: true, configurable: true });
    fireEvent.scroll(window);
    expect(wrap).not.toHaveClass("is-minimized");

    // Second delayed restore pass (120ms settle) should still keep dock expanded
    setShellScrollTop(360);
    Object.defineProperty(window, "scrollY", { value: 360, writable: true, configurable: true });
    fireEvent.scroll(window);
    expect(wrap).not.toHaveClass("is-minimized");

    // Genuine user scroll gesture clears grace window and collapses dock on downward scroll
    fireEvent.touchMove(document.body);
    Object.defineProperty(window, "scrollY", { value: 460, writable: true, configurable: true });
    fireEvent.scroll(window);
    expect(wrap).toHaveClass("is-minimized");

    // Genuine upward scroll expands dock back to all 4 items
    Object.defineProperty(window, "scrollY", { value: 420, writable: true, configurable: true });
    fireEvent.scroll(window);
    expect(wrap).not.toHaveClass("is-minimized");
  });

  it("filters subtle scroll jitter via hysteresis and expands immediately when tapping the minimized pill", () => {
    const onNavigate = vi.fn();
    const { container } = render(
      <FloatingIosTabBar page="dianji" onNavigate={onNavigate} onOpenSearch={vi.fn()} />,
    );
    const wrap = container.querySelector(".xy-ios-dock-wrap") as HTMLElement;
    const activeTab = screen.getByRole("button", { name: "典籍" });

    // Initialize scroll baseline past 96px
    fireEvent.touchMove(document.body);
    Object.defineProperty(window, "scrollY", { value: 140, writable: true, configurable: true });
    fireEvent.scroll(window);
    expect(wrap).not.toHaveClass("is-minimized");

    // Micro jitter (+12px down, below 28px accumulated threshold) must not collapse dock
    Object.defineProperty(window, "scrollY", { value: 152, writable: true, configurable: true });
    fireEvent.scroll(window);
    expect(wrap).not.toHaveClass("is-minimized");

    // Sustained downward scroll (+36px total from 140 -> 176) smoothly minimizes dock
    Object.defineProperty(window, "scrollY", { value: 176, writable: true, configurable: true });
    fireEvent.scroll(window);
    expect(wrap).toHaveClass("is-minimized");
    expect(activeTab).toHaveAttribute("aria-expanded", "false");

    // Micro upward jitter (-8px, below 22px threshold) stays minimized
    Object.defineProperty(window, "scrollY", { value: 168, writable: true, configurable: true });
    fireEvent.scroll(window);
    expect(wrap).toHaveClass("is-minimized");

    // Tapping minimized active pill immediately expands without navigating away
    fireEvent.click(activeTab);
    expect(wrap).not.toHaveClass("is-minimized");
    expect(activeTab).toHaveAttribute("aria-expanded", "true");
    expect(onNavigate).not.toHaveBeenCalled();
  });

  it("opens in-place streaming AI reading companion sheet on mobile from standalone XuanShiView", async () => {
    vi.stubGlobal("fetch", async () => Response.json({}));
    const onAskAiTopic = vi.fn();
    const streamSpy = vi
      .spyOn(aiModelService, "streamChatCompletion")
      .mockImplementation(async (opts) => {
        opts.onChunk("这是灵枢为你生成的玄学史白话速览。");
        return "这是灵枢为你生成的玄学史白话速览。";
      });

    render(<XuanShiView embedded theme="ink" onAskAiTopic={onAskAiTopic} />);

    fireEvent.click(screen.getByTestId("xuanshi-mobile-companion-btn"));
    await waitFor(() => {
      expect(screen.getByTestId("dianshi-mobile-ai-sheet")).toBeInTheDocument();
      expect(screen.getByText(/这是灵枢为你生成的玄学史白话速览/)).toBeInTheDocument();
    });

    expect(streamSpy).toHaveBeenCalledTimes(1);
    expect(onAskAiTopic).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: /转入完整问策继续深聊/ }));
    expect(onAskAiTopic).toHaveBeenCalledTimes(1);
    vi.unstubAllGlobals();
  });

  it("opens in-place streaming AI reading companion sheet on mobile from standalone DianJiWorkspace", async () => {
    vi.stubGlobal("fetch", async () => Response.json({ totals: { books: 186, chapters: 1694, chars: 6620000 }, categories: [], books: [] }));
    const onAskAiTopic = vi.fn();
    const streamSpy = vi
      .spyOn(aiModelService, "streamChatCompletion")
      .mockImplementation(async (opts) => {
        opts.onChunk("这是灵枢为你生成的《渊海子平》白话速览。");
        return "这是灵枢为你生成的《渊海子平》白话速览。";
      });

    render(<DianJiWorkspace onAskAiTopic={onAskAiTopic} />);

    fireEvent.click(screen.getByTestId("dianji-companion-btn"));
    await waitFor(() => {
      expect(screen.getByTestId("dianshi-mobile-ai-sheet")).toBeInTheDocument();
      expect(screen.getByText(/这是灵枢为你生成的《渊海子平》白话速览/)).toBeInTheDocument();
    });

    expect(streamSpy).toHaveBeenCalledTimes(1);
    expect(onAskAiTopic).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: /转入完整问策继续深聊/ }));
    expect(onAskAiTopic).toHaveBeenCalledTimes(1);
    vi.unstubAllGlobals();
  });

  it("renders mobile paragraph action sheet with 4-color highlights and plain-Chinese AI translation", () => {
    const onAskAi = vi.fn();
    const onQuickHighlight = vi.fn();
    const onClose = vi.fn();

    render(
      <DianjiMobileParagraphSheet
        open
        paraIdx={2}
        paraNo={3}
        text="夫命者，天地之气，阴阳五行之所赋予也。"
        pageKey="3a"
        isMarked={false}
        hasAskAi
        onClose={onClose}
        onAskAi={onAskAi}
        onQuickHighlight={onQuickHighlight}
        onToggleMark={vi.fn()}
        onOpenNoteEditor={vi.fn()}
        onCopyCitation={vi.fn()}
        onVerifyQuote={vi.fn()}
      />,
    );

    expect(screen.getByTestId("dianji-mobile-para-sheet")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /灵枢白话直译本段/ }));
    expect(onAskAi).toHaveBeenCalledWith(2);
    expect(onClose).toHaveBeenCalled();
  });

  it("renders DianjiTocRail as a left full-height side drawer on compact viewports and closes after picking a chapter", () => {
    const onCloseToc = vi.fn();
    const onSelectChapter = vi.fn();
    const onJumpParagraph = vi.fn();

    render(
      <DianjiTocRail
        book={{
          id: "kr3g0010",
          title: "李虚中命书",
          category: "命理",
          dynasty: "唐",
          era: "唐",
          author: "李虚中",
          charCount: 12000,
          chapterCount: 3,
          completeness: "complete",
          completenessLabel: "足本",
          provider: "kanripo",
          edition: "四库本",
          editionNote: null,
          readingStatus: "proofread",
          punctuationStatus: "manual",
          figureCount: 0,
          missingFigureCount: 0,
          layout: "text",
          headCount: 1,
          scanPages: 0,
          chapters: [
            { idx: 0, title: "提要", charCount: 636, heads: [{ t: "提要引言", para: 0, lv: 1 }] },
            { idx: 1, title: "卷上", charCount: 4200 },
            { idx: 2, title: "卷中", charCount: 3800 },
          ],
          caveats: [],
          source: { provider: "kanripo", name: "汉籍全文", url: null, license: "CC BY-SA 4.0", licenseUrl: "", retrieved: null },
        }}
        chapter={0}
        tocQuery=""
        onChangeTocQuery={vi.fn()}
        isCompactViewport
        displayText={(s) => s}
        onCloseToc={onCloseToc}
        onSelectChapter={onSelectChapter}
        onJumpParagraph={onJumpParagraph}
      />,
    );

    const drawer = screen.getByTestId("dianji-toc-drawer");
    expect(drawer).toBeInTheDocument();
    expect(screen.getByText("《李虚中命书》")).toBeInTheDocument();
    expect(screen.getByText(/共 3 卷 · 当前第 1 卷/)).toBeInTheDocument();
    expect(screen.getByText("提要引言")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /卷上/ }));
    expect(onSelectChapter).toHaveBeenCalledWith(1);
    expect(onCloseToc).toHaveBeenCalledTimes(1);
  });
});
