import React from "react";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { runInNewContext } from "node:vm";
import { act, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AstrodataView } from "../src/database/AstrodataView";

const state = vi.hoisted(() => ({
  profiles: [] as any[],
  save: vi.fn(),
  activate: vi.fn(),
}));
vi.mock("../src/profile/profileManager", () => ({
  getStoredProfiles: () => state.profiles,
  saveProfile: state.save,
  setActiveProfileId: state.activate,
}));
vi.mock("../src/platform/tauriBridge", () => ({ triggerHaptic: vi.fn(), openExternalUrl: vi.fn() }));

const chart = { cid: 101, name: "测试人物", birth: "1879-03-14 11:30:00", zone: "+01:00", lat: 48, lon: 9 };

describe("名人库导入反馈", () => {
  beforeEach(() => { state.profiles = []; state.save.mockReset(); state.activate.mockReset(); });
  afterEach(() => { vi.useRealTimers(); });

  it("等待保存结果后才回复成功，失败时不切换命盘", async () => {
    let finish!: (saved: boolean) => void;
    state.save.mockReturnValue(new Promise<boolean>((resolveSave) => { finish = resolveSave; }));
    const imported = vi.fn();
    render(<AstrodataView onProfileImported={imported} />);
    const frame = screen.getByTitle("Astrodata 名人星盘数据库") as HTMLIFrameElement;
    const reply = vi.spyOn(frame.contentWindow!, "postMessage");
    reply.mockClear();
    act(() => window.dispatchEvent(new MessageEvent("message", {
      source: frame.contentWindow, data: { type: "astrodata:importChart", chart, requestId: "test-1" },
    })));
    expect(reply).not.toHaveBeenCalled();
    expect(imported).not.toHaveBeenCalled();
    await act(async () => { finish(false); });
    const expectedOrigin = window.location.origin && window.location.origin !== "null" ? window.location.origin : "*";
    await waitFor(() => expect(reply).toHaveBeenCalledWith(expect.objectContaining({
      type: "astrodata:importResult", status: "failed", requestId: "test-1",
    }), expectedOrigin));
    expect(imported).not.toHaveBeenCalled();
    expect(state.activate).not.toHaveBeenCalled();
  });

  it("重复加入同一人物时保留已有名称和备注", async () => {
    const existing = { id: "astrodata-101", name: "自定义名称", notes: "个人备注", date: "1879-03-14" };
    state.profiles = [existing];
    const imported = vi.fn();
    render(<AstrodataView onProfileImported={imported} />);
    const frame = screen.getByTitle("Astrodata 名人星盘数据库") as HTMLIFrameElement;
    const reply = vi.spyOn(frame.contentWindow!, "postMessage");
    reply.mockClear();
    act(() => window.dispatchEvent(new MessageEvent("message", {
      source: frame.contentWindow, data: { type: "astrodata:importChart", chart, requestId: "test-2" },
    })));
    expect(state.save).not.toHaveBeenCalled();
    expect(imported).toHaveBeenCalledWith(existing);
    const expectedOrigin = window.location.origin && window.location.origin !== "null" ? window.location.origin : "*";
    expect(reply).toHaveBeenCalledWith(expect.objectContaining({ status: "exists", requestId: "test-2" }), expectedOrigin);
  });

  it("内嵌页只在宿主回报后显示结果，并阻止重复提交", () => {
    vi.useFakeTimers();
    const html = readFileSync(resolve(process.cwd(), "public/astrodata/index.html"), "utf8");
    const source = html.slice(html.indexOf("function importChart(r){"), html.indexOf("function toast("));
    const messages: any[] = [];
    const toasts: string[] = [];
    let receive!: (event: any) => void;
    const parent = { postMessage: (message: any) => messages.push(message) };
    const context: any = {
      EMBEDDED: true, window: { parent, addEventListener: (_: string, callback: any) => { receive = callback; } },
      setTimeout, clearTimeout, Date, nm: (r: any) => r.name, ps: (r: any) => r.pos,
      ui: { setImportPending: vi.fn() },
      T: () => ({ imported: "成功", importFailed: "失败", importUnconfirmed: "未确认", importExists: "已存在" }),
      toast: (message: string) => toasts.push(message),
    };
    runInNewContext(source, context);
    context.importChart({ ...chart, birth_chart: chart.birth, has_time: 1 });
    context.importChart({ ...chart, birth_chart: chart.birth, has_time: 1 });
    expect(messages).toHaveLength(1);
    expect(toasts).toEqual([]);
    receive({ source: {}, data: { type: "astrodata:importResult", status: "imported", requestId: messages[0].requestId } });
    expect(toasts).toEqual([]);
    receive({ source: parent, data: { type: "astrodata:importResult", status: "failed", requestId: messages[0].requestId } });
    expect(toasts).toEqual(["失败"]);
    context.importChart({ ...chart, birth_chart: chart.birth, has_time: 1 });
    vi.advanceTimersByTime(10000);
    expect(toasts).toEqual(["失败", "未确认"]);
  });
});
