/**
 * 中国玄学史 Rust WASM Web Worker 主线程客户端
 * - 自动在真实浏览器环境启用独立 Worker + Rust WASM 列式引擎；
 * - 测试/SSR/受限环境或 Worker 异常时自动静默降级至现有 TypeScript 处理器，零破坏性。
 */

import { resolveAssetUrl } from "../../utils/assetPath";

interface PendingCall {
  resolve: (value: unknown) => void;
  reject: (reason: unknown) => void;
}

interface WorkerResponse {
  id: number;
  ok: boolean;
  result?: unknown;
  error?: string;
}

let workerInstance: Worker | null = null;
let workerDisabled = false;
let nextRequestId = 1;
const pendingCalls = new Map<number, PendingCall>();

export function isXuanshiWorkerSupported(): boolean {
  if (workerDisabled) return false;
  if (typeof window === "undefined" || typeof Worker !== "function" || typeof WebAssembly !== "object") {
    return false;
  }
  if (typeof navigator !== "undefined" && /jsdom|happy-dom/i.test(navigator.userAgent)) {
    return false;
  }
  return true;
}

function resolveBinBaseUrl(): string {
  const rel = resolveAssetUrl("data/xuanshi/bin/");
  try {
    return new URL(rel, window.location.href).href;
  } catch {
    return rel;
  }
}

function getOrCreateWorker(): Worker | null {
  if (!isXuanshiWorkerSupported()) return null;
  if (workerInstance) return workerInstance;
  try {
    const worker = new Worker(new URL("./xuanshiData.worker.ts", import.meta.url), {
      type: "module",
      name: "xuanyu-xuanshi-wasm",
    });
    worker.addEventListener("message", (ev: MessageEvent<WorkerResponse>) => {
      const msg = ev.data;
      const entry = pendingCalls.get(msg.id);
      if (!entry) return;
      pendingCalls.delete(msg.id);
      if (msg.ok) entry.resolve(msg.result);
      else entry.reject(new Error(msg.error || "XuanShi WASM worker query failed"));
    });
    worker.addEventListener("error", (ev) => {
      workerDisabled = true;
      workerInstance = null;
      const err = new Error(ev.message || "XuanShi WASM worker crashed");
      for (const [, p] of pendingCalls) p.reject(err);
      pendingCalls.clear();
    });
    workerInstance = worker;
    return worker;
  } catch {
    workerDisabled = true;
    return null;
  }
}

export async function queryXuanshiWasm<T>(action: string, payload: unknown): Promise<T | null> {
  const worker = getOrCreateWorker();
  if (!worker) return null;
  const id = nextRequestId++;
  const baseUrl = resolveBinBaseUrl();
  try {
    const res = await new Promise<unknown>((resolve, reject) => {
      pendingCalls.set(id, { resolve, reject });
      worker.postMessage({ id, baseUrl, action, payload });
    });
    return res as T;
  } catch {
    return null;
  }
}
