import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { IDBFactory } from "fake-indexeddb";
import { WebReleaseNotice } from "../src/shell/WebReleaseNotice";
import { OfflineBanner, OFFLINE_BANNER_MESSAGE } from "../src/components/OfflineBanner";
import { WorkspaceChunk } from "../src/components/WorkspaceChunk";
import { buildAiExportDocument, exportAiDocument } from "../src/platform/aiExport";
import {
  downloadMingShuPosterPng,
  formatLocalDateStamp,
  POSTER_COLOPHON_SUBTITLE,
  renderLiveChartPosterDataUrl,
  renderMingShuPosterDataUrl,
} from "../src/ai/oracle/posterCanvasExport";
import { AiPosterModal } from "../src/ai/AiPosterModal";
import { buildChartShareUrl, parseChartShareHash } from "../src/components/BrandQrDialog";
import { OPEN_SHARE_EXPORT_EVENT, ShareExportStudioModal, type ShareExportTab } from "../src/components/ShareExportStudioModal";
import { TopBarActions, type TopBarActionsProps } from "../src/shell/TopBarActions";
import { CosmicEssenceBar } from "../src/components/result/CosmicEssenceBar";
import { SavePanel } from "../src/archive/SavePanel";
import { archiveRepository } from "../src/archive/repository";
import { createArchiveRepository } from "../src/archive/repository";
import { ChartNotePanel } from "../src/components/workbench/ChartNotePanel";
import { ResultStates, RESULT_STATE_TEXT } from "../src/renderers/result-shell/ResultStates";
import { ResultToolbar } from "../src/renderers/result-shell/ResultToolbar";
import { DataView } from "../src/components/result/DataView";
import { techniqueCalculationErrorMessage } from "../src/utils/techniqueCalculationError";
import { AppToastProvider } from "../src/components/shared/ToastHost";
import type { Chart, SavedCalculation } from "../src/types";

const SAMPLE_CHART: Chart = {
  kind: "astrology",
  name: "春分本命盘",
  params: {
    date: "1994-03-21",
    time: "08:30:00",
    zone: "+08:00",
    cityName: "上海市",
    latitude: 31.2304,
    longitude: 121.4737,
    gender: "male",
    hsys: 1,
    zodiacal: 0,
  },
  coreVersion: "internal-core-v9.9.9",
  calculatedAt: "2026-10-23T08:15:00.000Z",
  result: {},
};

const BAZI_NO_NOBLES_CHART: Chart = {
  kind: "bazi",
  name: "无吉曜测试盘",
  params: {
    date: "1995-05-05",
    time: "10:00:00",
    zone: "+08:00",
    latitude: 39.9,
    longitude: 116.4,
    gender: "female",
  },
  coreVersion: "test-core",
  calculatedAt: "2026-10-23T09:00:00.000Z",
  result: {
    bazi: {
      fourColumns: {
        year: { gan: "乙", zhi: "亥", shensha: [] },
        month: { gan: "辛", zhi: "巳", shensha: [] },
        day: { gan: "甲", zhi: "子", shensha: [] },
        hour: { gan: "己", zhi: "巳", shensha: [] },
      },
    },
  },
};

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  localStorage.clear();
  sessionStorage.clear();
});

describe("WebReleaseNotice — non-destructive update banner", () => {
  const current = "a".repeat(24);
  const next = "b".repeat(24);
  let meta: HTMLMetaElement | undefined;

  afterEach(() => {
    meta?.remove();
    meta = undefined;
  });

  it("shows a dismissible banner without auto-reloading and lets user defer via 稍后", async () => {
    meta = document.createElement("meta");
    meta.name = "xuanyu-web-release";
    meta.content = current;
    document.head.appendChild(meta);

    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: URL) =>
        input.pathname.endsWith("version.json")
          ? Response.json({ version: next })
          : new Response(`<meta name="xuanyu-web-release" content="${next}">`, {
              headers: { "Content-Type": "text/html" },
            }),
      ),
    );
    const navigate = vi.fn();
    render(<WebReleaseNotice navigate={navigate} />);

    expect(await screen.findByText("发现新版本")).toBeVisible();
    // Never auto-reloads when a new version is discovered
    expect(navigate).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "稍后" }));
    expect(screen.queryByTestId("web-release-banner")).toBeNull();
    expect(navigate).not.toHaveBeenCalled();
  });
});

describe("OfflineBanner — reactive online/offline state", () => {
  it("toggles cleanly on offline and online window events", () => {
    Object.defineProperty(navigator, "onLine", { value: true, configurable: true });
    render(<OfflineBanner />);
    expect(screen.queryByTestId("offline-banner")).toBeNull();

    act(() => {
      Object.defineProperty(navigator, "onLine", { value: false, configurable: true });
      window.dispatchEvent(new Event("offline"));
    });
    expect(screen.getByTestId("offline-banner")).toHaveTextContent(OFFLINE_BANNER_MESSAGE);

    act(() => {
      Object.defineProperty(navigator, "onLine", { value: true, configurable: true });
      window.dispatchEvent(new Event("online"));
    });
    expect(screen.queryByTestId("offline-banner")).toBeNull();
  });
});

describe("WorkspaceChunk — in-place retry without losing drafts", () => {
  it("recovers via 重试加载 while preserving sibling state", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    let shouldFail = true;
    function FlakyPanel() {
      if (shouldFail) throw new Error("chunk failed");
      return <div>恢复后的盘面</div>;
    }

    try {
      render(
        <div>
          <input aria-label="草稿输入框" defaultValue="未保存的笔记" />
          <WorkspaceChunk label="星运盘面">
            <FlakyPanel />
          </WorkspaceChunk>
        </div>,
      );

      expect(await screen.findByRole("alert")).toHaveTextContent("星运盘面加载失败");
      const retryBtn = screen.getByRole("button", { name: "重试加载" });
      expect(retryBtn).toBeVisible();
      expect(screen.getByRole("button", { name: "刷新页面" })).toBeVisible();

      shouldFail = false;
      fireEvent.click(retryBtn);

      expect(await screen.findByText("恢复后的盘面")).toBeVisible();
      expect(screen.getByLabelText("草稿输入框")).toHaveValue("未保存的笔记");
    } finally {
      spy.mockRestore();
    }
  });
});

describe("Export & Poster Hygiene (aiExport + posterCanvasExport + AiPosterModal)", () => {
  it("aiExport formats Chinese gender, house/zodiac labels, local timestamp, and scrubs internal leaks", async () => {
    const fixedNow = new Date(2026, 9, 23, 14, 5, 9);
    const astroDoc = buildAiExportDocument({
      kind: "astrology",
      chart: SAMPLE_CHART,
      profileName: "玄语测试",
      now: fixedNow,
    });
    const baziDoc = buildAiExportDocument({
      kind: "bazi",
      chart: { ...BAZI_NO_NOBLES_CHART, params: { ...BAZI_NO_NOBLES_CHART.params, gender: "male" } },
      profileName: "玄语测试",
      now: fixedNow,
    });

    expect(baziDoc.text).toContain("性别：男");
    expect(baziDoc.text).not.toContain("性别：male");
    expect(astroDoc.text).toContain("口径：阿尔卡比特制 · 回归黄道");
    expect(astroDoc.text).not.toContain("宫制 1");
    expect(astroDoc.text).not.toContain("黄道 0");
    expect(astroDoc.text).not.toContain("internal-core-v9.9.9");
    expect(astroDoc.text).not.toContain("（astrology）");
    expect(astroDoc.text).not.toContain("判读快照");
    expect(astroDoc.text).not.toContain("判读文本快照");
    expect(astroDoc.text).toContain("导出时间：2026-10-23 14:05:09");
    expect(astroDoc.text).not.toContain("T");

    // PDF print fallback uses real inline hex colors instead of undefined CSS variables
    const view = { document: { open: vi.fn(), write: vi.fn(), close: vi.fn() } };
    vi.spyOn(window, "open").mockReturnValue(view as unknown as Window);
    const delivery = await exportAiDocument({ ...astroDoc, text: "包含表情 😀" }, "pdf");
    expect(delivery).toBe("print");
    const writtenHtml = String(view.document.write.mock.calls[0]?.[0] ?? "");
    expect(writtenHtml).not.toContain("var(--xy-text)");
    expect(writtenHtml).toContain("color:#171A19");
  });

  it("posterCanvasExport purges HOROLOGICAL OBSERVATORY and uses local date in filename", () => {
    const drawnTexts: string[] = [];
    const fakeCtx = {
      fillStyle: "",
      strokeStyle: "",
      lineWidth: 1,
      font: "",
      textAlign: "left",
      textBaseline: "alphabetic",
      save: vi.fn(),
      restore: vi.fn(),
      fillRect: vi.fn(),
      strokeRect: vi.fn(),
      beginPath: vi.fn(),
      arc: vi.fn(),
      moveTo: vi.fn(),
      lineTo: vi.fn(),
      stroke: vi.fn(),
      drawImage: vi.fn(),
      measureText: vi.fn((text: string) => ({ width: text.length * 16 })),
      fillText: vi.fn((text: string) => { drawnTexts.push(text); }),
    };
    const origCreate = document.createElement.bind(document);
    let capturedDownload = "";
    vi.spyOn(document, "createElement").mockImplementation(((tag: string) => {
      if (tag === "canvas") {
        return {
          width: 0,
          height: 0,
          getContext: () => fakeCtx,
          toDataURL: () => "data:image/png;base64,FAKE",
        } as unknown as HTMLCanvasElement;
      }
      const el = origCreate(tag);
      if (tag === "a") {
        vi.spyOn(el as HTMLAnchorElement, "click").mockImplementation(() => {
          capturedDownload = (el as HTMLAnchorElement).download;
        });
      }
      return el;
    }) as typeof document.createElement);

    const spec = {
      edition: "obsidian" as const,
      chartName: "林清",
      zodiacText: "太阳白羊 · 上升天秤",
      solarTermLabel: "谷雨 · 初候",
      dateLabel: "2026/04/20",
      coreQuote: "顺势而为，守正待时。",
      excerpt: "命盘主轴清晰，宜稳步推进核心目标。",
    };
    const localDate = new Date(2026, 3, 20, 0, 15, 0);
    renderMingShuPosterDataUrl(spec);
    downloadMingShuPosterPng(spec, localDate);
    renderLiveChartPosterDataUrl({
      edition: "codex",
      title: "春分本命盘",
      techniqueLabel: "西洋占星",
      metaLines: ["排盘时间：1994-03-21 08:30:00 +08:00"],
    });

    expect(drawnTexts.join("\n")).not.toContain("HOROLOGICAL OBSERVATORY");
    expect(drawnTexts.join("\n")).not.toContain("SONG CODEX");
    expect(drawnTexts).toContain(POSTER_COLOPHON_SUBTITLE);
    expect(capturedDownload).toContain(formatLocalDateStamp(localDate));
  });

  it("AiPosterModal does not fake copy success when clipboard and execCommand fail", async () => {
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: vi.fn(async () => { throw new Error("denied"); }) },
      configurable: true,
    });
    Object.defineProperty(document, "execCommand", {
      value: vi.fn(() => false),
      configurable: true,
    });

    render(
      <AppToastProvider>
        <AiPosterModal
          isOpen
          onClose={vi.fn()}
          chartName="命主"
          messageContent="这是一段超过十个字的真实灵枢解读正文内容。"
        />
      </AppToastProvider>,
    );

    expect(screen.queryByText(/HOROLOGICAL OBSERVATORY/i)).toBeNull();
    expect(screen.getByText(POSTER_COLOPHON_SUBTITLE)).toBeVisible();

    fireEvent.click(screen.getByRole("button", { name: "复制典藏文稿" }));
    expect(await screen.findByText(/复制失败/)).toBeVisible();
    expect(screen.queryByRole("button", { name: "已复制文稿" })).toBeNull();
  });
});

describe("Self-contained Share URL & Unified ShareExportStudioModal", () => {
  it("serializes chart parameters cleanly without xuanyu.local or local UUIDs and round-trips", () => {
    const url = buildChartShareUrl({
      chart: SAMPLE_CHART,
      menu: "astrochart",
      origin: "https://xuanyu.example",
      pathname: "/app/",
    });

    expect(url).toContain("https://xuanyu.example/app/#share?");
    expect(url).not.toContain("xuanyu.local");
    expect(url).not.toContain("#chart/local/");
    expect(url).not.toContain("#chart/view/");

    const hash = url.slice(url.indexOf("#"));
    const parsed = parseChartShareHash(hash);
    expect(parsed).toEqual({
      kind: "astrology",
      menu: "astrochart",
      name: "春分本命盘",
      date: "1994-03-21",
      time: "08:30:00",
      zone: "+08:00",
      latitude: 31.2304,
      longitude: 121.4737,
      cityName: "上海市",
      hsys: 1,
      zodiacal: 0,
    });

    // Never falls back to https://xuanyu.local/ on non-http origins
    const desktopUrl = buildChartShareUrl({
      chart: SAMPLE_CHART,
      origin: "tauri://localhost",
      pathname: "/",
    });
    expect(desktopUrl.startsWith("#share?")).toBe(true);
    expect(desktopUrl).not.toContain("xuanyu.local");
  });

  it("ShareExportStudioModal renders all 3 tabs cleanly", () => {
    render(
      <AppToastProvider>
        <ShareExportStudioModal
          open
          onClose={vi.fn()}
          kind="astrology"
          chart={SAMPLE_CHART}
          profileName="春分本命盘"
        />
      </AppToastProvider>,
    );

    expect(screen.getByRole("dialog", { name: "分享与导出" })).toBeVisible();
    expect(screen.getByTestId("share-studio-poster-preview")).toBeVisible();
    expect(screen.getByRole("button", { name: "导出高清长图 PNG" })).toBeVisible();

    fireEvent.click(screen.getByRole("button", { name: "文档导出" }));
    expect(screen.getByRole("button", { name: "复制文稿" })).toBeVisible();
    expect(screen.getByRole("button", { name: "导出 TXT" })).toBeVisible();
    expect(screen.getByRole("button", { name: "导出 Word" })).toBeVisible();
    expect(screen.getByRole("button", { name: "导出 PDF" })).toBeVisible();

    fireEvent.click(screen.getByRole("button", { name: "跨端分享" }));
    expect(screen.getByTestId("brand-share-url")).toHaveTextContent("#share?");
  });

  it("TopBarActions exposes 分享与导出 on both desktop and mobile and dispatches OPEN_SHARE_EXPORT_EVENT", () => {
    const received: ShareExportTab[] = [];
    const listener = (event: Event) => {
      event.preventDefault();
      const detail = (event as CustomEvent<{ tab?: ShareExportTab }>).detail;
      received.push(detail?.tab ?? "poster");
    };
    window.addEventListener(OPEN_SHARE_EXPORT_EVENT, listener);
    const baseProps: TopBarActionsProps = {
      kindLabel: "西洋占星",
      isDesktop: true,
      isDark: false,
      paperTone: "xuan",
      onToggleTheme: vi.fn(),
      onPaperToneChange: vi.fn(),
      onNewChart: vi.fn(),
      onRecalculate: vi.fn(),
      onSaveChart: vi.fn(),
      onOpenChartList: vi.fn(),
      onOpenHelp: vi.fn(),
      onOpenSettings: vi.fn(),
      onOpenMembership: vi.fn(),
      onOpenAbout: vi.fn(),
      onExportCopy: vi.fn(),
      onExportFormat: vi.fn(),
      canSave: true,
      canRecalculate: true,
      shareUrl: "https://xuanyu.app/#share?kind=astrology",
      signedIn: false,
      onOpenProfile: vi.fn(),
      onSignIn: vi.fn(),
      onSignOut: vi.fn(),
    };
    try {
      const desktop = render(<TopBarActions {...baseProps} />);
      fireEvent.click(screen.getByRole("button", { name: "分享与导出" }));
      expect(received).toEqual(["poster"]);
      desktop.unmount();

      vi.stubGlobal("matchMedia", (query: string) => ({
        media: query,
        matches: query === "(max-width: 1023px)",
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      }));
      const mobile = render(<TopBarActions {...baseProps} isDesktop={false} />);
      fireEvent.click(screen.getByRole("button", { name: "页面操作" }));
      const sheet = screen.getByRole("dialog", { name: "页面操作" });
      fireEvent.click(within(sheet).getByRole("button", { name: "分享与导出" }));
      expect(received).toEqual(["poster", "poster"]);
      mobile.unmount();
    } finally {
      window.removeEventListener(OPEN_SHARE_EXPORT_EVENT, listener);
      vi.unstubAllGlobals();
    }
  });
});

describe("CosmicEssenceBar — zero fabricated noble stars", () => {
  it("omits noble star card instead of fabricating 天月二德祥和 when chart has 0 noble stars", () => {
    render(<CosmicEssenceBar chart={BAZI_NO_NOBLES_CHART} />);
    expect(screen.queryByText("天月二德祥和")).toBeNull();
    expect(screen.queryByText(/吉曜辐辏/)).toBeNull();
  });

  it("displays genuine noble stars when present in fourColumns", () => {
    const withNoble: Chart = {
      ...BAZI_NO_NOBLES_CHART,
      result: {
        bazi: {
          fourColumns: {
            year: { gan: "乙", zhi: "亥", shensha: ["天乙贵人"] },
            month: { gan: "辛", zhi: "巳", shensha: [] },
            day: { gan: "甲", zhi: "子", shensha: ["文昌贵人"] },
            hour: { gan: "己", zhi: "巳", shensha: [] },
          },
        },
      },
    };
    render(<CosmicEssenceBar chart={withNoble} />);
    expect(screen.getByText("天乙贵人 · 文昌贵人")).toBeVisible();
  });
});

describe("SavePanel & ChartNotePanel — double-click guard, quick tags, ⌘S & autosave", () => {
  beforeEach(() => {
    vi.stubGlobal("indexedDB", new IDBFactory());
  });

  it("SavePanel prevents duplicate records on double-click, supports quick tags, and shows 查看档案 CTA", async () => {
    const saveLocalSpy = vi.spyOn(archiveRepository, "saveLocal");
    const onViewArchive = vi.fn();
    const savedCalc: SavedCalculation = {
      kind: "astrology",
      name: "防重测试盘",
      params: SAMPLE_CHART.params,
      coreVersion: "test-1",
      calculatedAt: SAMPLE_CHART.calculatedAt,
      result: { ok: true },
    };

    render(
      <AppToastProvider>
        <SavePanel
          chart={savedCalc}
          generation={1}
          operations={[]}
          provenance={{ origin: "anonymous" }}
          onLogin={vi.fn()}
          onClose={vi.fn()}
          onViewArchive={onViewArchive}
        />
      </AppToastProvider>,
    );

    fireEvent.click(screen.getByRole("button", { name: "#本人" }));
    expect(screen.getByLabelText("保存备注")).toHaveValue("#本人");

    const localBtn = screen.getByRole("button", { name: "保存到本地" });
    fireEvent.click(localBtn);
    fireEvent.click(localBtn);

    await screen.findByText(/本地已保存/);
    expect(saveLocalSpy).toHaveBeenCalledTimes(1);

    // Clicking again with identical data also reuses existing localId without duplicating
    fireEvent.click(screen.getByRole("button", { name: "保存到本地" }));
    await waitFor(() => expect(saveLocalSpy).toHaveBeenCalledTimes(1));

    const viewArchiveBtn = screen.getByRole("button", { name: "查看档案" });
    expect(viewArchiveBtn).toBeVisible();
    fireEvent.click(viewArchiveBtn);
    expect(onViewArchive).toHaveBeenCalledOnce();
  });

  it("ChartNotePanel omits duplicate preview, shows unsaved badge, and supports ⌘S and debounced autosave", async () => {
    const repo = createArchiveRepository({ indexedDB: new IDBFactory() });
    const saved = await repo.saveLocal(SAMPLE_CHART as any, { name: SAMPLE_CHART.name, notes: "初始内容" });

    render(
      <ChartNotePanel
        chart={saved.chart as unknown as Chart}
        repository={repo}
        hash={`#chart/local/${saved.id}`}
        autoSaveDelayMs={150}
      />,
    );

    const textarea = await screen.findByLabelText("命盘笔记");
    await waitFor(() => expect(textarea).toHaveValue("初始内容"));
    // Duplicate preview paragraph above textarea is gone
    expect(screen.queryByLabelText("命盘笔记内容")).toBeNull();

    // Test ⌘S shortcut
    fireEvent.change(textarea, { target: { value: "快捷键保存内容" } });
    expect(screen.getByTestId("chart-note-unsaved")).toHaveTextContent("未保存");
    fireEvent.keyDown(textarea, { key: "s", metaKey: true });

    await waitFor(async () => {
      expect((await repo.getLocal(saved.id))?.notes).toBe("快捷键保存内容");
    });
    expect(screen.queryByTestId("chart-note-unsaved")).toBeNull();

    // Test debounced autosave
    fireEvent.change(textarea, { target: { value: "自动保存内容" } });
    expect(screen.getByTestId("chart-note-unsaved")).toBeVisible();
    await waitFor(
      async () => {
        expect((await repo.getLocal(saved.id))?.notes).toBe("自动保存内容");
      },
      { timeout: 1500 },
    );
  });
});

describe("ResultStates, ResultToolbar, DataView & Friendly Calculation Errors", () => {
  it("ResultStates renders spinner loading text and retry button on error", () => {
    const onRetry = vi.fn();
    const { rerender } = render(<ResultStates loading />);
    expect(screen.getByRole("status")).toHaveTextContent(RESULT_STATE_TEXT.loading);
    expect(RESULT_STATE_TEXT.loading).toBe("正在排盘计算…");

    rerender(<ResultStates error="计算超时" onRetry={onRetry} />);
    expect(screen.getByRole("alert")).toHaveTextContent("计算超时");
    fireEvent.click(screen.getByRole("button", { name: "重试" }));
    expect(onRetry).toHaveBeenCalledOnce();
  });

  it("techniqueCalculationErrorMessage converts raw English backend/exception errors into friendly Chinese", () => {
    const unsupported = techniqueCalculationErrorMessage("unsupported native technique: foo", "foo", "示例技法");
    expect(unsupported).not.toMatch(/unsupported/i);
    expect(unsupported).toContain("暂不支持");

    const unknownKind = techniqueCalculationErrorMessage("unknown chart kind: bar", "bar", "示例技法");
    expect(unknownKind).not.toMatch(/unknown chart kind/i);

    const typeErr = techniqueCalculationErrorMessage(new TypeError("Cannot read properties of undefined"), "bazi", "四柱八字");
    expect(typeErr).not.toMatch(/TypeError|Cannot read/i);
    expect(typeErr).toContain("排盘计算遇到异常");

    const netErr = techniqueCalculationErrorMessage(new Error("Failed to fetch"), "bazi", "四柱八字");
    expect(netErr).not.toMatch(/Failed to fetch/i);
    expect(netErr).toContain("网络连接异常");
  });

  it("ResultToolbar and DataView contain zero internal jargon", () => {
    render(
      <AppToastProvider>
        <ResultToolbar kind="astrology" chart={null} />
        <DataView value={{ raw: { customMetric: 12 } }} label="测试" />
        <DataView value={{}} />
      </AppToastProvider>,
    );

    expect(screen.queryByText(/当前版本暂不支持/)).toBeNull();
    expect(screen.queryByText(/核心原始字段/)).toBeNull();
    expect(screen.queryByText(/无字段/)).toBeNull();
    expect(screen.getByText("详细数据")).toBeVisible();
    expect(screen.getByText("暂无内容")).toBeVisible();
    expect(screen.getByRole("table", { name: "测试详情表" })).toBeVisible();
  });
});
