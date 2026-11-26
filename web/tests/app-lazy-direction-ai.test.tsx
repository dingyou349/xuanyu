import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import App from "../src/App";
import { COMPLETE_MODULE_DIRECTORY } from "../src/components/moduleForm/completeModuleDirectory";

const deferred = vi.hoisted(() => {
  let reject!: (reason: Error) => void;
  const promise = new Promise<never>((_, fail) => { reject = fail; });
  return { promise, reject };
});
vi.mock("../src/direction/AstroDirectBoard", async () => await deferred.promise);
vi.mock("../src/direction/useDirectionRadix", () => ({
  useDirectionRadix: () => ({
    chart: { kind: "astrology", name: "资料", params: {}, result: { chart: { objects: [], houses: [] } } },
    profileKey: "test", requestId: 1, status: "ready",
  }),
}));
vi.mock("../src/AIPanel", () => ({ AIPanel: () => <div data-testid="ai-panel">AI 已就绪</div> }));

beforeEach(() => {
  sessionStorage.clear(); localStorage.clear();
  history.replaceState(null, "", "/#chart/direction");
  vi.stubGlobal("fetch", async (input: string) => String(input).endsWith("/modules")
    ? Response.json(COMPLETE_MODULE_DIRECTORY) : Response.json([]));
});
afterEach(() => vi.unstubAllGlobals());

it("进入 AI 后星运分包仍在加载或失败时，显示可见状态且不提前提供不完整来源", async () => {
  const spy = vi.spyOn(console, "error").mockImplementation(() => {});
  try {
    render(<App />);
    expect(await screen.findByText("正在加载星运工作台…")).toBeVisible();
    expect(screen.getByRole("button", { name: "问 AI" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "AI 导出" })).toBeDisabled();
    act(() => {
      history.pushState({ horosa: { page: "ai", step: "input", mode: "direction", menu: "direction" }, aiUsesDirectionSource: true }, "", "/#ai");
      window.dispatchEvent(new PopStateEvent("popstate"));
    });
    await waitFor(() => expect(location.hash).toBe("#ai"));
    const aiStatus = screen.getAllByText("正在加载星运工作台…").find(element => element.closest(".xy-ai-transition"));
    expect(aiStatus).toBeVisible();
    expect(screen.queryByTestId("ai-panel")).not.toBeInTheDocument();

    const navigate = (name: string) => fireEvent.click(within(screen.getByRole("navigation", { name: "主导航" })).getByRole("button", { name }));
    navigate("历典");
    expect(await screen.findByRole("heading", { name: "历典栏目" })).toBeVisible();
    navigate("问策");
    expect(screen.getAllByText("正在加载星运工作台…").find(element => element.closest(".xy-ai-transition"))).toBeVisible();
    expect(screen.queryByTestId("ai-panel")).not.toBeInTheDocument();

    await act(async () => { deferred.reject(new Error("chunk unavailable")); });
    const visibleAlert = await screen.findByRole("alert");
    expect(visibleAlert).toHaveTextContent("星运工作台加载失败");
    expect(screen.getByRole("button", { name: "刷新页面" })).toBeVisible();
    expect(screen.getByRole("button", { name: "AI 导出" })).toBeDisabled();
    expect(screen.queryByTestId("ai-panel")).not.toBeInTheDocument();
  } finally { spy.mockRestore(); }
});
