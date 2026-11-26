import { TechniqueQuickFunctionsProvider } from "../src/components/result/TechniqueQuickFunctions";
import React from "react";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { TaiYiNativeBoard } from "../src/renderers/taiyi/TaiYiNativeBoard";
import { chartZoneCurrentCivil } from "../src/renderers/astroOriginalRadixParams";
import { computeTaiyiPan } from "../src/platform/taiyi/compute";
import reference from "./fixtures/taiyi-historical-v312.json";

const params = { date: "1990-01-01", time: "12:00:00", zone: "+08:00", latitude: 30, longitude: 120, style: 3, tn: 0 };

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  localStorage.removeItem("horosa.taiyi.settings.v1");
  history.replaceState(null, "", "/");
});

describe("太乙快捷操作", () => {
  it("此刻起局使用本盘时区，并保留地点后重新请求", async () => {
    const requests: Array<Record<string, any>> = [];
    const pan = computeTaiyiPan(params).pan;
    vi.stubGlobal("fetch", async (_input: string, init?: RequestInit) => {
      requests.push(JSON.parse(String(init?.body)));
      return Response.json({ kind: "taiyi", result: pan });
    });
    render(<TechniqueQuickFunctionsProvider kind="taiyi"><TaiYiNativeBoard chart={{ kind: "taiyi", params }} /></TechniqueQuickFunctionsProvider>);
    await waitFor(() => expect(requests.length).toBeGreaterThan(0));
    const before = chartZoneCurrentCivil(new Date(), params.zone);
    fireEvent.click(within(screen.getByRole("group", { name: "太乙快捷功能" })).getByRole("button", { name: "此刻起局" }));
    await waitFor(() => expect(requests.at(-1)?.params?.date).not.toBe(params.date));
    const after = chartZoneCurrentCivil(new Date(), params.zone);
    const requested = requests.at(-1)?.params;
    expect([`${before.date} ${before.time}`, `${after.date} ${after.time}`]).toContain(`${requested.date} ${requested.time}`);
    expect(requested).toMatchObject({ zone: "+08:00", latitude: 30, longitude: 120 });
  });

  it("保存打开事盘表单，载入和 AI 助手进入对应页面", async () => {
    // Saving requires the full backend assembly, including its sections.
    const { params: savedParams, result: pan } = reference.cases[0];
    vi.stubGlobal("fetch", async () => Response.json({ kind: "taiyi", result: pan }));
    const onLoad = vi.fn(), onOpenAi = vi.fn();
    render(<TechniqueQuickFunctionsProvider kind="taiyi" onLoad={onLoad} onOpenAi={onOpenAi}><TaiYiNativeBoard chart={{ kind: "taiyi", params: savedParams }} /></TechniqueQuickFunctionsProvider>);
    const dock = within(screen.getByRole("group", { name: "太乙快捷功能" }));
    await waitFor(() => expect(dock.getByRole("button", { name: "保存" })).toBeEnabled());
    fireEvent.click(dock.getByRole("button", { name: "保存" }));
    expect(screen.getByRole("dialog", { name: "保存太乙事盘" })).toBeVisible();
    expect(screen.getByRole("textbox", { name: "事盘名称" })).toHaveValue(`太乙 ${savedParams.date} ${savedParams.time}`);
    fireEvent.click(screen.getByRole("button", { name: "取消" }));
    fireEvent.click(dock.getByRole("button", { name: "载入" }));
    expect(onLoad).toHaveBeenCalledOnce();
    fireEvent.click(dock.getByRole("button", { name: "AI助手" }));
    expect(onOpenAi).toHaveBeenCalledOnce();
  });
});
