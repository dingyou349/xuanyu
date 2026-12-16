import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import App from "../src/App";
import { COMPLETE_MODULE_DIRECTORY } from "../src/components/module-form/completeModuleDirectory";

const fixture = vi.hoisted(() => {
  let resolve!: (module: { default: () => React.ReactNode }) => void;
  const promise = new Promise<{ default: () => React.ReactNode }>(finish => { resolve = finish; });
  return { promise, resolve, chart: { kind: "astrology", name: "资料", params: {}, result: { chart: { objects: [], houses: [] } } } };
});
vi.mock("../src/direction/useDirectionRadix", () => ({
  useDirectionRadix: () => ({ chart: fixture.chart, profileKey: "test", requestId: 1, status: "ready" }),
}));
vi.mock("../src/direction/AstroDirectBoard", async () => {
  const { lazy } = await import("react");
  const { WorkspaceChunk } = await import("../src/components/WorkspaceChunk");
  const PendingPanel = lazy(() => fixture.promise);
  return { AstroDirectBoard: ({ currentTab, onActiveTechniqueChange, onTechniqueStatusChange }: any) => <>
    <button onClick={() => onActiveTechniqueChange("progressions")}>切换技法</button>
    <WorkspaceChunk label="星运技法" onStatusChange={onTechniqueStatusChange}>
      {currentTab === "progressions" ? <PendingPanel /> : <div>初始技法就绪</div>}
    </WorkspaceChunk>
  </> };
});

beforeEach(() => {
  sessionStorage.clear(); localStorage.clear();
  history.replaceState(null, "", "/#chart/direction");
  vi.stubGlobal("fetch", async (input: string) => String(input).endsWith("/modules")
    ? Response.json(COMPLETE_MODULE_DIRECTORY) : Response.json([]));
});
afterEach(() => vi.unstubAllGlobals());

it("disables AI actions immediately after choosing a still-loading technique", async () => {
  render(<App />);
  expect(await screen.findByText("初始技法就绪")).toBeVisible();
  await waitFor(() => expect(screen.getByRole("button", { name: "问 AI" })).toBeEnabled());
  fireEvent.click(screen.getByRole("button", { name: "切换技法" }));
  expect(screen.getByRole("button", { name: "切换技法" })).toBeEnabled();
  expect(screen.getByRole("button", { name: "问 AI" })).toBeDisabled();
  expect(screen.getByRole("button", { name: "AI 导出" })).toBeDisabled();
  await act(async () => fixture.resolve({ default: () => <div>新技法就绪</div> }));
  expect(await screen.findByText("新技法就绪")).toBeVisible();
  await waitFor(() => expect(screen.getByRole("button", { name: "问 AI" })).toBeEnabled());
});
