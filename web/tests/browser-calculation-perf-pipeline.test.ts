import { afterEach, expect, it, vi } from "vitest";
import { __resetBrowserCalculationDedupForTest } from "../src/platform/browserCalculationDedup";

afterEach(() => {
  __resetBrowserCalculationDedupForTest();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.resetModules();
});

class MockWorker {
  postMessage = vi.fn();
  terminate = vi.fn();
  onmessage: ((event: MessageEvent) => void) | null = null;
  onerror: ((event: Event) => void) | null = null;

  respondData(callIndex: number, data: unknown, status = 200, jsonBytes = 256) {
    const { id } = this.postMessage.mock.calls[callIndex][0];
    this.onmessage?.(new MessageEvent("message", { data: { id, status, data, jsonBytes } }));
  }

  respondJson(callIndex: number, json: string, status = 200) {
    const { id } = this.postMessage.mock.calls[callIndex][0];
    this.onmessage?.(new MessageEvent("message", { data: { id, status, json } }));
  }
}

async function setupBrowserJsonEnv() {
  const workers: MockWorker[] = [];
  vi.stubGlobal("Worker", function () {
    const w = new MockWorker();
    workers.push(w);
    return w;
  });
  const assets = { wasm: { url: "engine/test.wasm", size: 16, sha256: "b".repeat(64) }, ephemeris: [] };
  vi.stubGlobal("__XUANYU_BROWSER_CALCULATION__", assets);
  const mod = await import("../src/platform/browserCalculation");
  return { workers, assets, ...mod };
}

it("deduplicates identical concurrent JSON calculations and isolates subscriber payloads & aborts", async () => {
  const { workers, assets, calculateJsonInBrowser } = await setupBrowserJsonEnv();
  const c1 = new AbortController();
  const bodyA = JSON.stringify({ kind: "astrology", params: { date: "1990-01-01", time: "12:00:00" } });
  // Same semantics with reversed key order should share the single Worker invocation.
  const bodyB = JSON.stringify({ params: { time: "12:00:00", date: "1990-01-01" }, kind: "astrology" });

  const p1 = calculateJsonInBrowser<{ chart: { tag: string } }>("/api/v1/charts/calculate", assets, {
    method: "POST", body: bodyA, signal: c1.signal,
  });
  const p2 = calculateJsonInBrowser<{ chart: { tag: string } }>("/api/v1/charts/calculate", assets, {
    method: "POST", body: bodyB,
  });
  const p3 = calculateJsonInBrowser<{ chart: { tag: string } }>("/api/v1/charts/calculate", assets, {
    method: "POST", body: bodyA,
  });

  expect(workers).toHaveLength(1);
  expect(workers[0].postMessage).toHaveBeenCalledTimes(1);
  expect(workers[0].postMessage.mock.calls[0][0]).toMatchObject({ parseJson: true });

  // Aborting one subscriber does not cancel the shared Worker request.
  c1.abort();
  await expect(p1).rejects.toMatchObject({ name: "AbortError" });

  workers[0].respondData(0, { chart: { tag: "natal" } }, 200, 1024);
  const [r2, r3] = await Promise.all([p2, p3]);
  expect(r2.status).toBe(200);
  expect(r2.jsonBytes).toBe(1024);
  expect(r2.data).toEqual({ chart: { tag: "natal" } });
  expect(r3.data).toEqual({ chart: { tag: "natal" } });
  // Isolated clones prevent cross-caller mutation.
  r2.data.chart.tag = "mutated";
  expect(r3.data.chart.tag).toBe("natal");
});

it("queues idle prewarm calculations behind active foreground work and flushes once idle", async () => {
  const { workers, assets, calculateJsonInBrowser } = await setupBrowserJsonEnv();
  const fg = calculateJsonInBrowser("/api/v1/charts/calculate", assets, {
    method: "POST",
    body: JSON.stringify({ kind: "astrology", params: { date: "1990-01-01" } }),
  }, { priority: "high" });
  const bg = calculateJsonInBrowser("/api/v1/charts/calculate", assets, {
    method: "POST",
    body: JSON.stringify({ kind: "ziwei", params: { date: "1990-01-01" } }),
  }, { priority: "idle" });

  expect(workers).toHaveLength(1);
  // Only the foreground request is posted while the worker is busy.
  expect(workers[0].postMessage).toHaveBeenCalledTimes(1);
  expect(workers[0].postMessage.mock.calls[0][0].body).toContain("astrology");

  workers[0].respondData(0, { ok: "astro" });
  await expect(fg).resolves.toMatchObject({ status: 200, data: { ok: "astro" } });

  // Once the foreground job finishes, the queued idle job dispatches automatically.
  expect(workers[0].postMessage).toHaveBeenCalledTimes(2);
  expect(workers[0].postMessage.mock.calls[1][0].body).toContain("ziwei");

  workers[0].respondJson(1, '{"ok":"ziwei"}');
  await expect(bg).resolves.toMatchObject({ status: 200, data: { ok: "ziwei" } });
});

it("degrades background prewarm on saveData or low-core mobile devices", async () => {
  const origCores = navigator.hardwareConcurrency;
  Object.defineProperty(navigator, "hardwareConcurrency", { value: 2, configurable: true });
  try {
    const { canRunBackgroundPrewarm } = await import("../src/techniquePrewarm");
    expect(canRunBackgroundPrewarm()).toBe(false);
  } finally {
    Object.defineProperty(navigator, "hardwareConcurrency", { value: origCores, configurable: true });
  }
});
