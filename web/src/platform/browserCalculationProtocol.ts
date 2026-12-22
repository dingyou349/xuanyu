/**
 * Worker message protocol types & download consent coordinator shared by
 * `browserCalculation.ts` and `browserCalculation.worker.ts`.
 */
import type { BrowserAssetGroup, BrowserCalculationAssets } from "./browserCalculationAssets";
import type { BrowserAssetDownloadPlan, BrowserAssetProgress } from "./browserCalculationCache";
import { browserDownloadPromptKey, requestBrowserDownloadConsent } from "./browserCalculationDownloads";

export interface BrowserCalculationRequest {
  id: number;
  path: string;
  body: string;
  query?: Record<string, string>;
  root: string;
  assets: BrowserCalculationAssets;
  bundledAssets?: boolean;
  compiledWasm?: WebAssembly.Module;
  parseJson?: boolean;
  enrichBaziParams?: unknown;
}

export type BrowserWarmEngineRequest = {
  id: number;
  type: "warm-engine";
  root: string;
  assets: BrowserCalculationAssets;
  bundledAssets?: boolean;
  onlyIfCached?: boolean;
  compiledWasm?: WebAssembly.Module;
};

export type BrowserDownloadDecision = { id: number; type: "asset-download-decision"; approved: boolean };
export type WarmEngineDoneMessage = { id: number; type: "warm-engine-done"; warmed: boolean };
export type DownloadRequestMessage = {
  id: number;
  type: "asset-download-request";
  group: BrowserAssetGroup;
  plan: BrowserAssetDownloadPlan;
};
export type CompiledModuleMessage = { type: "wasm-module-compiled"; sha256: string; module: WebAssembly.Module };
export type PersistWarningMessage = { id: number; type: "persist-warning"; message: string };
export type AssetProgressMessage = {
  id: number;
  type: "asset-progress";
  group: BrowserAssetGroup;
  progress: BrowserAssetProgress | null;
};
export type BrowserCalculationReply =
  | { id: number; status: number; json: string }
  | { id: number; status: number; data: unknown; jsonBytes: number };

export type BrowserCalculationWorkerMessage =
  | BrowserCalculationReply
  | DownloadRequestMessage
  | CompiledModuleMessage
  | PersistWarningMessage
  | WarmEngineDoneMessage
  | AssetProgressMessage;

export interface ConsentTrackedCalculation {
  request: BrowserCalculationRequest;
  consent?: AbortController;
}

export function createDownloadConsentCoordinator(
  getNextId: () => number,
  onUnavailable: (entry: ConsentTrackedCalculation | undefined) => void,
) {
  const decisions = new Map<BrowserAssetGroup, { key: string; throughId: number; approved: boolean }>();

  return function handleDownloadConsent<T extends ConsentTrackedCalculation>(
    worker: Worker,
    pending: Map<number, T>,
    reply: DownloadRequestMessage,
  ): void {
    const { id, group, plan } = reply;
    const calculation = pending.get(id);
    const send = (approved: boolean) => {
      try {
        worker.postMessage({ id, type: "asset-download-decision", approved } satisfies BrowserDownloadDecision);
      } catch {
        onUnavailable(pending.get(id));
      }
    };
    if (!calculation) { send(false); return; }
    // 核心排盘引擎（WASM + 现代星历）免弹窗静默下载并仅在顶栏显示进度；
    // 仅超远历史星历（>100MB，group === "history"）保留用户显式确认弹窗。
    if (calculation.request.bundledAssets || group === "core") { send(true); return; }

    const key = browserDownloadPromptKey(group, plan);
    const previous = decisions.get(group);
    if (previous && (!previous.approved || (id <= previous.throughId && previous.key === key))) {
      send(previous.approved);
      return;
    }

    const controller = new AbortController();
    calculation.consent = controller;
    void requestBrowserDownloadConsent(group, plan, controller.signal).then((approved) => {
      if (approved !== undefined && !controller.signal.aborted) {
        // Approval covers this batch. Deferral also stops later background retries in this tab.
        decisions.set(group, { key, throughId: getNextId(), approved });
        send(approved);
      } else {
        send(false);
      }
    });
  };
}
