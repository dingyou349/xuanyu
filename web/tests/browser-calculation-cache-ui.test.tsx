import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AppModal } from "../src/components/shared";
import {
  checkBrowserEngineUpdate,
  prepareBrowserEngineUpdate,
  requestBrowserDownloadConsent,
  requestEnginePersistentStorage,
  verifyBrowserCalculationCache,
} from "../src/platform/browserCalculationDownloads";
import { AppShell } from "../src/shell/AppShell";
import { GlobalSettingsDialog } from "../src/shell/GlobalSettingsDialog";
import { ProfileSettings } from "../src/pages/profile/ProfileSettings";

type Progress = {
  key: string;
  group: "core" | "history";
  received: number;
  total: number;
  source: "calculation" | "settings";
};

const localEngine = vi.hoisted(() => {
  const listeners = new Set<() => void>();
  let progress: Progress[] = [];
  return {
    enabled: vi.fn(),
    inspect: vi.fn(),
    download: vi.fn(),
    remove: vi.fn(),
    verify: vi.fn(),
    checkUpdate: vi.fn(),
    prepareUpdate: vi.fn(),
    persistStorage: vi.fn(),
    getProgress: () => progress,
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    publish: (next: Progress[]) => {
      progress = next;
      listeners.forEach(listener => listener());
    },
  };
});

vi.mock("../src/platform/apiTransport", async importOriginal => ({
  ...await importOriginal<typeof import("../src/platform/apiTransport")>(),
  usesBrowserCalculation: localEngine.enabled,
}));
vi.mock("../src/platform/browserCalculationDownloads", async importOriginal => {
  const downloads = await importOriginal<typeof import("../src/platform/browserCalculationDownloads")>();
  return {
    ...downloads,
    inspectBrowserCalculationCache: localEngine.inspect,
    downloadBrowserCalculationCache: localEngine.download,
    removeBrowserCalculationCache: localEngine.remove,
    verifyBrowserCalculationCache: localEngine.verify,
    checkBrowserEngineUpdate: localEngine.checkUpdate,
    prepareBrowserEngineUpdate: localEngine.prepareUpdate,
    requestEnginePersistentStorage: localEngine.persistStorage,
    getBrowserDownloads: localEngine.getProgress,
    subscribeBrowserDownloads: (listener: () => void) => {
      const unsubscribeProgress = localEngine.subscribe(listener);
      const unsubscribePrompt = downloads.subscribeBrowserDownloads(listener);
      return () => { unsubscribeProgress(); unsubscribePrompt(); };
    },
  };
});

const mb = 1_000_000;
const initialCache = {
  available: true,
  core: { cachedBytes: 2 * mb, totalBytes: 10 * mb, cachedFiles: 1, totalFiles: 3 },
  history: { cachedBytes: 0, totalBytes: 20 * mb, cachedFiles: 0, totalFiles: 4 },
  obsoleteBytes: 3 * mb,
  obsoleteFiles: 1,
};

function shell() {
  return (
    <AppShell page="chart" onNavigate={vi.fn()} onMore={vi.fn()} moreOpen={false} onCloseMore={vi.fn()} showFooter={false}>
      <button type="button">排盘表单</button>
    </AppShell>
  );
}

beforeEach(() => {
  localEngine.enabled.mockReset().mockReturnValue(true);
  localEngine.inspect.mockReset().mockResolvedValue(initialCache);
  localEngine.download.mockReset();
  localEngine.remove.mockReset();
  localEngine.verify.mockReset();
  localEngine.checkUpdate.mockReset();
  localEngine.prepareUpdate.mockReset();
  localEngine.persistStorage.mockReset();
  localEngine.publish([]);
});

describe("浏览器本地计算资源", () => {
  it("在开始自动下载前展示大小，并区分暂缓和确认", async () => {
    render(shell());
    const chart = screen.getByRole("button", { name: "排盘表单" });
    chart.focus();
    const controller = new AbortController();
    const ask = () => requestBrowserDownloadConsent("core", { bytes: 8 * mb, files: ["engine/xuanyu.wasm"] }, controller.signal);
    let approval!: Promise<boolean | undefined>;
    try {
      act(() => { approval = ask(); });
      const dialog = await screen.findByRole("dialog", { name: "下载计算资源" });
      expect(dialog).toHaveAccessibleDescription(/约 8 MB 的基础引擎/);
      expect(screen.queryByRole("progressbar")).toBeNull();
      fireEvent.click(within(dialog).getByRole("button", { name: "稍后" }));
      expect(await approval).toBe(false);
      await waitFor(() => expect(screen.queryByRole("dialog", { name: "下载计算资源" })).toBeNull());
      await waitFor(() => expect(chart).toHaveFocus());

      act(() => { approval = requestBrowserDownloadConsent("history", { bytes: 20 * mb, files: ["engine/history.bin"] }, controller.signal); });
      fireEvent.click(await screen.findByRole("button", { name: "确认下载" }));
      expect(await approval).toBe(true);
    } finally {
      act(() => controller.abort());
    }
  });

  it("允许从我的设置管理缓存，无需先触发排盘", async () => {
    render(<ProfileSettings theme="ink" version="test" onThemeChange={vi.fn()} onOpenAbout={vi.fn()} onOpenLegal={vi.fn()} />);
    const cache = await screen.findByRole("region", { name: "本地计算资源" });
    expect(await within(cache).findByRole("button", { name: "下载历史星历" })).toBeEnabled();
  });

  it("在排盘过程中显示下载量，并且传输更新不改动屏幕阅读器的播报", () => {
    const view = render(shell());
    const chart = screen.getByRole("button", { name: "排盘表单" });
    const automatic: Progress = { key: "chart", group: "core", received: 2 * mb, total: 10 * mb, source: "calculation" };
    chart.focus();

    act(() => localEngine.publish([automatic, { ...automatic, key: "other", received: mb }]));
    const indicator = screen.getByRole("progressbar", { name: /基础引擎/ });
    const announcement = screen.getByRole("status");
    expect(announcement).toHaveTextContent("正在下载本地计算资源");
    expect(indicator).toHaveAttribute("value", String(2 * mb));
    expect(indicator).toHaveAttribute("max", String(10 * mb));
    expect(view.container).not.toContainElement(indicator);
    expect(chart).toHaveFocus();

    const liveText = announcement.firstChild;
    act(() => localEngine.publish([{ ...automatic, received: 6 * mb }]));
    expect(indicator).toHaveAttribute("value", String(6 * mb));
    expect(announcement.firstChild).toBe(liveText);

    act(() => localEngine.publish([{ ...automatic, source: "settings" }]));
    expect(screen.queryByRole("progressbar")).toBeNull();
  });

  it("排盘弹窗打开时仍可播报下载状态，并保留弹窗内的焦点", async () => {
    function chart(open: boolean) {
      return <>
        {shell()}
        <AppModal open={open} title="高级排盘">
          <button type="button">选择日期</button>
        </AppModal>
      </>;
    }

    const view = render(chart(false));
    const status = screen.getByRole("status");
    view.rerender(chart(true));
    const dialog = await screen.findByRole("dialog", { name: "高级排盘" });
    const date = within(dialog).getByRole("button", { name: "选择日期" });
    date.focus();

    act(() => localEngine.publish([{ key: "chart", group: "history", received: mb, total: 10 * mb, source: "calculation" }]));
    expect(status.closest('[aria-hidden="true"]')).toBeNull();
    expect(status).toHaveTextContent("正在下载本地计算资源");
    expect(date).toHaveFocus();
  });

  it("可在全局设置下载、暂停和继续，完成后更新缓存大小并可移除", async () => {
    localEngine.download.mockImplementationOnce((_group, signal: AbortSignal) => new Promise((_resolve, reject) => {
      signal.addEventListener("abort", () => reject(signal.reason), { once: true });
    }));
    const onClose = vi.fn();
    const view = render(<GlobalSettingsDialog open onClose={onClose} />);
    let core = await screen.findByRole("group", { name: "基础引擎" });
    const history = screen.getByRole("group", { name: "历史星历" });
    expect(core).toHaveTextContent("已缓存 2 MB / 10 MB");
    expect(history).toHaveTextContent("已缓存 0 MB / 20 MB");
    expect(within(history).getByRole("button", { name: /下载/ })).toBeEnabled();
    fireEvent.click(within(core).getByRole("button", { name: /继续下载/ }));
    expect(localEngine.download).toHaveBeenCalledExactlyOnceWith("core", expect.any(AbortSignal));

    act(() => localEngine.publish([{ key: "settings", group: "core", received: 5 * mb, total: 10 * mb, source: "settings" }]));
    expect(within(core).getByRole("progressbar", { name: /基础引擎/ })).toHaveAttribute("value", String(5 * mb));
    view.rerender(<GlobalSettingsDialog open={false} onClose={onClose} />);
    const signal = localEngine.download.mock.calls[0][1] as AbortSignal;
    expect(signal.aborted).toBe(false);
    view.rerender(<GlobalSettingsDialog open onClose={onClose} />);
    core = await screen.findByRole("group", { name: "基础引擎" });
    fireEvent.click(within(core).getByRole("button", { name: /暂停/ }));
    expect(signal.aborted).toBe(true);
    act(() => localEngine.publish([]));
    await within(core).findByText("已暂停");
    expect(core).toHaveTextContent("已缓存 2 MB / 10 MB");

    localEngine.download.mockImplementationOnce(async () => {
      localEngine.inspect.mockResolvedValue({
        ...initialCache,
        core: { ...initialCache.core, cachedBytes: 10 * mb, cachedFiles: 3 },
      });
    });
    fireEvent.click(within(core).getByRole("button", { name: /继续下载/ }));
    await within(core).findByText("已缓存 10 MB / 10 MB");
    expect(within(core).queryByRole("button", { name: /下载/ })).toBeNull();

    localEngine.remove.mockImplementation(async group => {
      const cache = {
        ...initialCache,
        core: { ...initialCache.core, cachedBytes: 0, cachedFiles: 0 },
      };
      localEngine.inspect.mockResolvedValue(group === "obsolete" ? { ...cache, obsoleteBytes: 0, obsoleteFiles: 0 } : cache);
    });
    fireEvent.click(within(core).getByRole("button", { name: /移除/ }));
    await within(core).findByText("已缓存 0 MB / 10 MB");
    expect(localEngine.remove).toHaveBeenLastCalledWith("core");

    expect(screen.getByText(/旧版本缓存 3 MB/)).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "清理旧缓存" }));
    await waitFor(() => expect(screen.queryByRole("button", { name: "清理旧缓存" })).toBeNull());
    expect(localEngine.remove).toHaveBeenLastCalledWith("obsolete");
  });

  it("缓存不可用时说明限制，外部后端则隐藏浏览器计算设置", async () => {
    localEngine.inspect.mockResolvedValue({ ...initialCache, available: false });
    const onClose = vi.fn();
    const view = render(<GlobalSettingsDialog open onClose={onClose} />);
    expect(await screen.findByText(/浏览器缓存不可用/)).toBeVisible();
    expect(screen.queryByRole("button", { name: /下载/ })).toBeNull();

    localEngine.enabled.mockReturnValue(false);
    view.rerender(<GlobalSettingsDialog open onClose={onClose} />);
    expect(screen.queryByRole("heading", { name: "本地计算资源" })).toBeNull();
  });

  it("显示资源未能写入浏览器的原因并允许重试", async () => {
    const message = "部分文件未能保存。请检查浏览器的剩余空间后继续下载。";
    localEngine.download.mockRejectedValueOnce(new Error(message));
    render(<GlobalSettingsDialog open onClose={vi.fn()} />);
    const history = await screen.findByRole("group", { name: "历史星历" });
    fireEvent.click(within(history).getByRole("button", { name: /下载/ }));
    expect(await within(history).findByRole("alert")).toHaveTextContent(message);
    await waitFor(() => expect(within(history).getByRole("button", { name: /下载/ })).toBeEnabled());
  });

  it("支持完整性校验、开启防清理保护，以及检查更新后增量预下载新版引擎", async () => {
    localEngine.inspect.mockResolvedValue({
      ...initialCache,
      engineVersion: "wasm+1234567890abcdef",
      storagePersisted: false,
      availableDelta: { fromSha256: "b".repeat(64), patchBytes: 2 * mb, fullBytes: 10 * mb, savedBytes: 8 * mb },
      files: [{ url: "engine/test-xuanyu.wasm", name: "核心计算引擎", group: "core", size: 8 * mb, sha256: "a".repeat(64), state: "missing" }],
    });
    localEngine.persistStorage.mockResolvedValue(true);
    localEngine.verify.mockResolvedValue({
      available: true,
      checkedFiles: 2,
      validFiles: 1,
      missingFiles: 0,
      corruptedFiles: 1,
      wasmValid: false,
      checkedAt: Date.now(),
      files: [],
    });
    const remoteAssets = {
      wasm: { url: "engine/new-xuanyu.wasm", size: 10 * mb, sha256: "c".repeat(64) },
      ephemeris: [],
    };
    localEngine.checkUpdate
      .mockResolvedValueOnce({
        kind: "engine-update",
        remoteVersion: "d".repeat(24),
        remoteEngineVersion: "wasm+new",
        changedFiles: ["engine/new-xuanyu.wasm"],
        reusedFiles: 6,
        reusedBytes: 2 * mb,
        downloadBytes: 2 * mb,
        fullBytes: 10 * mb,
        usesDelta: true,
        alreadyPrepared: false,
        remoteAssets,
      })
      .mockResolvedValueOnce({
        kind: "engine-update",
        remoteVersion: "d".repeat(24),
        remoteEngineVersion: "wasm+new",
        changedFiles: [],
        reusedFiles: 7,
        reusedBytes: 12 * mb,
        downloadBytes: 0,
        fullBytes: 10 * mb,
        usesDelta: true,
        alreadyPrepared: true,
        remoteAssets,
      });
    localEngine.prepareUpdate.mockResolvedValue(undefined);

    render(<GlobalSettingsDialog open onClose={vi.fn()} />);
    expect(await screen.findByText(/可增量更新：预计仅需下载 2 MB（节省 8 MB）/)).toBeVisible();

    fireEvent.click(screen.getByRole("button", { name: "开启防清理保护" }));
    await waitFor(() => expect(requestEnginePersistentStorage).toHaveBeenCalledOnce());

    fireEvent.click(screen.getByRole("button", { name: "校验完整性" }));
    expect(await screen.findByText(/发现 1 个损坏或异常文件并已清理/)).toBeVisible();
    expect(verifyBrowserCalculationCache).toHaveBeenCalledOnce();

    fireEvent.click(screen.getByRole("button", { name: "检查更新" }));
    expect(await screen.findByText(/发现新版计算引擎（增量更新约 2 MB，节省 8 MB）/)).toBeVisible();
    expect(checkBrowserEngineUpdate).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole("button", { name: "预下载新版引擎" }));
    await waitFor(() => expect(prepareBrowserEngineUpdate).toHaveBeenCalledWith(remoteAssets));
    expect(await screen.findByRole("button", { name: "立即刷新切换新版" })).toBeVisible();
  });
});
