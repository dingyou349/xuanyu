import { beforeEach, afterEach, expect, vi } from "vitest";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import {
  IDBFactory,
  IDBDatabase as FakeDatabase,
} from "fake-indexeddb";
import { setSession } from "../../src/api";
import type { Chart, Session } from "../../src/types";
import { cloudSaveReceipt, isCloudSummaries } from "./cloudArchiveResponses";

export const chart: Chart = {
  kind: "astrology",
  name: "本次结果",
  params: {
    date: "1990-01-01",
    time: "12:00:00",
    zone: "+08:00",
    latitude: 39.9,
    longitude: 116.4,
    gender: "male",
  },
  coreVersion: "real-v1",
  result: { planets: [{ name: "Sun", longitude: 280 }] },
  calculatedAt: "2026-10-02T00:00:00Z",
  settings: { custom: { colors: ["green", "gray"] } },
};
export const account = (id: string): Session => ({
  accessToken: `token-${id}`,
  refreshToken: `refresh-${id}`,
  expiresIn: 900,
  user: {
    id,
    email: `${id}@test.cn`,
    displayName: id,
    role: "USER",
    status: "ACTIVE",
  },
});
export const a = account("A"),
  b = account("B");
export let uploads: any[];
export function server(upload?: (body: any) => Promise<Response>) {
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    if (url.endsWith("/calculate")) return Response.json(chart);
    if (url.endsWith("/auth/login")) return Response.json(a);
    if (url.endsWith("/charts") && init?.method === "POST") {
      const body = JSON.parse(init.body as string);
      uploads.push(body);
      return upload
        ? upload(body)
        : cloudSaveReceipt(body);
    }
    if (isCloudSummaries(url)) return Response.json([]);
    return Response.json({ coreConfigured: true });
  });
}
beforeEach(() => {
  vi.stubGlobal("indexedDB", new IDBFactory());
  uploads = [];
  setSession(null);
  window.history.replaceState(null, "", "/");
  window.location.hash = "#chart/input";
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});
/**
 * 「结果已渲染」的同步锚点：结果态下技法页头会显示当前命盘名（`chart.name`）。
 *
 * 原先用 `coreVersion`（夹具里的 `real-v1`）当锚点，但顶栏那枚显示核心版本号的 badge
 * 已随 UI 统一化移除（`ResultShell` 不再渲染 studio-compact-action-bar），结果页面上
 * 不再出现版本号 —— 锚点必须换成用户真实看得见的东西。
 */
export const resultAnchor = chart.name;

/**
 * 盘名现在会同时出现在两处：技法页头的「本次结果 · <盘名>」与右栏「信息 › 基本信息 › 名称」
 * （后者是参考端 `AstroInfo.js:1077` 的字段，本轮按原版口径改为只显示盘名本身）。
 * 因此「结果已渲染」必须按「至少存在一处」判定，不能再用 getByText 的唯一性断言。
 */
export async function waitForResultAnchor() {
  await waitFor(() => expect(screen.getAllByText(resultAnchor).length).toBeGreaterThan(0));
}

export function resultAnchorEl() {
  return screen.getAllByText(resultAnchor)[0];
}

export async function calculate() {
  fireEvent.click(screen.getByRole("button", { name: "开始排盘" }));
  await waitForResultAnchor();
  // 保存入口＝技法页头结果态的「保存」（原名「保存命盘」，在 studio-compact-action-bar 里，已移除）。
  const save = screen.getByRole("button", { name: "保存" });
  await waitFor(() => expect(save).toBeEnabled());
  fireEvent.click(save);
  await screen.findByRole("dialog", { name: "保存档案" });
}
/** Delay delivery of a real completed records read, keeping IDB requests/data intact. */
export function delayRouteRead() {
  const original = FakeDatabase.prototype.transaction;
  let release!: () => void;
  let entered!: () => void;
  const completed = new Promise<void>((resolve) => {
    entered = resolve;
  });
  let delayed = false;
  vi.spyOn(FakeDatabase.prototype, "transaction").mockImplementation(function (
    this: IDBDatabase,
    ...args
  ) {
    const transaction = original.apply(this, args);
    const stores =
      typeof args[0] === "string" ? [args[0]] : Array.from(args[0]);
    if (
      !delayed &&
      args[1] === "readonly" &&
      stores.length === 1 &&
      stores[0] === "records"
    ) {
      delayed = true;
      let callback: IDBTransaction["oncomplete"] = null;
      let wrapped: IDBTransaction["oncomplete"] = null;
      Object.defineProperty(transaction, "oncomplete", {
        get: () => wrapped,
        set: (handler: IDBTransaction["oncomplete"]) => {
          callback = handler;
          wrapped = (event) => {
            release = () => callback?.call(transaction, event);
            entered();
          };
        },
      });
    }
    return transaction;
  });
  return { completed, release: () => release() };
}
