import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import App from "../src/App";
import { COMPLETE_MODULE_DIRECTORY } from "../src/components/module-form/completeModuleDirectory";

const deferred = vi.hoisted(() => {
  let resolve!: (value: any) => void;
  const promise = new Promise<any>(finish => { resolve = finish; });
  return { promise, resolve };
});
vi.mock("../src/ResultPanel", async () => await deferred.promise);
beforeEach(() => {
  sessionStorage.clear(); localStorage.clear();
  history.replaceState(null, "", "/#chart/input/auxchart/hellenastro");
  vi.stubGlobal("fetch", async (input: string, init?: RequestInit) => {
    const url = String(input);
    if (url.endsWith("/modules")) return Response.json(COMPLETE_MODULE_DIRECTORY);
    if (url.endsWith("/calculate")) return Response.json({ ...JSON.parse(String(init?.body)),
      result: { marker: "新盘结果" }, coreVersion: "test", calculatedAt: "2026-11-05T00:00:00Z" });
    return Response.json([]);
  });
});
afterEach(() => vi.unstubAllGlobals());

it("结果分包加载完成之前不开放工作台的问 AI 操作", async () => {
  render(<App />);
  fireEvent.click(await screen.findByRole("button", { name: "开始排盘" }));
  expect(await screen.findByText("正在加载盘面…")).toBeVisible();
  expect(screen.getByRole("button", { name: "问 AI" })).toBeDisabled();
  expect(screen.getByRole("button", { name: "AI 导出" })).toBeDisabled();
  await act(async () => { deferred.resolve({ ResultPanel: () => <div>盘面已就绪</div> }); });
  expect(await screen.findByText("盘面已就绪")).toBeVisible();
  await waitFor(() => expect(screen.getByRole("button", { name: "问 AI" })).toBeEnabled());
  expect(screen.getByRole("button", { name: "AI 导出" })).toBeEnabled();
});
