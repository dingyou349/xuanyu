import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import App from "../src/App";
import { COMPLETE_MODULE_DIRECTORY } from "../src/components/module-form/completeModuleDirectory";
import { archiveRepository } from "../src/archive/repository";
import { loadWorkbenchView, saveWorkbenchView } from "../src/routes/workbenchSession";
import { getSessionGeneration, setSession } from "../src/api";

let staleUpdate: (() => void) | undefined;
vi.mock("../src/ResultPanel", () => ({
  ResultPanel: ({ chart, onLiuyaoWorkspaceChange }: any) => <div>
    <div data-testid="liuyao-result">{chart.name} {chart.params.date} {chart.params.time}</div>
    <button onClick={() => onLiuyaoWorkspaceChange(chart, {...chart.params, time:"23:03:00"})}>变更时刻</button>
    <button onClick={() => {
      onLiuyaoWorkspaceChange(chart, {...chart.params, time:"23:03:00"});
      onLiuyaoWorkspaceChange(chart, {...chart.params, time:"23:07:00"});
    }}>连续变更时刻</button>
    <button onClick={() => { staleUpdate = () => onLiuyaoWorkspaceChange(chart, {...chart.params, time:"23:11:00"}); }}>记录旧回调</button>
  </div>,
}));

const chart = () => ({kind:"guazhan", name:"合成盘", coreVersion:"test", calculatedAt:"2026-11-06T00:00:00Z",
  params:{date:"2026-11-06", time:"22:59:00", zone:"+08:00", latitude:39.9, longitude:116.4, gender:"male"}, result:{}} as any);

beforeEach(() => {
  sessionStorage.clear(); localStorage.clear(); staleUpdate = undefined;
  vi.stubGlobal("fetch", async (input: string) => String(input).endsWith("/modules")
    ? Response.json(COMPLETE_MODULE_DIRECTORY) : Response.json([]));
});

it("同一源盘的连续更新以最后时刻为准", async () => {
  saveWorkbenchView("liuyao-view", {chart:chart(), provenance:{origin:"anonymous"}});
  history.replaceState({xuanyu:{page:"chart", step:"result", viewId:"liuyao-view", menu:"guazhan"}}, "", "/#chart/result/guazhan");
  render(<App />);
  expect(await screen.findByTestId("liuyao-result")).toHaveTextContent("22:59:00");
  fireEvent.click(screen.getByRole("button", {name:"连续变更时刻"}));
  expect(screen.getByTestId("liuyao-result")).toHaveTextContent("23:07:00");
  expect(loadWorkbenchView("liuyao-view", undefined, 0)?.chart.params.time).toBe("23:07:00");
});

it("切换并返回后丢弃旧源盘的迟到更新", async () => {
  saveWorkbenchView("liuyao-a", {chart:chart(), provenance:{origin:"anonymous"}});
  const other = {...chart(), name:"另一张盘"};
  saveWorkbenchView("liuyao-b", {chart:other, provenance:{origin:"anonymous"}});
  const route = (viewId: string) => ({page:"chart", step:"result", viewId, menu:"guazhan"});
  history.replaceState({xuanyu:route("liuyao-a")}, "", "/#chart/result/guazhan");
  render(<App />);
  expect(await screen.findByTestId("liuyao-result")).toHaveTextContent("22:59:00");
  fireEvent.click(screen.getByRole("button", {name:"记录旧回调"}));
  fireEvent.click(screen.getByRole("button", {name:"变更时刻"}));
  act(() => { history.pushState({xuanyu:route("liuyao-b")}, "", location.href); window.dispatchEvent(new PopStateEvent("popstate")); });
  await waitFor(() => expect(screen.getByTestId("liuyao-result")).toHaveTextContent("另一张盘"));
  act(() => { history.pushState({xuanyu:route("liuyao-a")}, "", location.href); window.dispatchEvent(new PopStateEvent("popstate")); });
  await waitFor(() => expect(screen.getByTestId("liuyao-result")).toHaveTextContent("23:03:00"));
  act(() => staleUpdate?.());
  expect(screen.getByTestId("liuyao-result")).toHaveTextContent("23:03:00");
  expect(loadWorkbenchView("liuyao-a", undefined, 0)?.chart.params.time).toBe("23:03:00");
});
afterEach(() => { setSession(null); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

it("匿名盘的工作台时刻写回当前会话，刷新恢复且不增加历史记录", async () => {
  saveWorkbenchView("liuyao-view", {chart:chart(), provenance:{origin:"anonymous"}});
  history.replaceState({xuanyu:{page:"chart", step:"result", viewId:"liuyao-view", menu:"guazhan"}}, "", "/#chart/result/guazhan");
  const first = render(<App />);
  expect(await screen.findByTestId("liuyao-result")).toHaveTextContent("22:59:00");
  const length = history.length;
  fireEvent.click(screen.getByRole("button", {name:"变更时刻"}));
  expect(screen.getByTestId("liuyao-result")).toHaveTextContent("23:03:00");
  expect(history.length).toBe(length);
  expect(loadWorkbenchView("liuyao-view", undefined, 0)?.chart.params.time).toBe("23:03:00");
  first.unmount();
  render(<App />);
  expect(await screen.findByTestId("liuyao-result")).toHaveTextContent("23:03:00");
});

it("打开的本地档案编辑后作为独立会话恢复，不改写档案原件", async () => {
  const original = chart();
  const get = vi.spyOn(archiveRepository, "getLocal").mockResolvedValue({id:"local-case", name:original.name, chart:original} as any);
  const save = vi.spyOn(archiveRepository, "saveLocal");
  history.replaceState({xuanyu:{page:"chart", step:"result", localId:"local-case", menu:"guazhan"}}, "", "/#chart/local/local-case");
  const first = render(<App />);
  expect(await screen.findByTestId("liuyao-result")).toHaveTextContent("22:59:00");
  fireEvent.click(screen.getByRole("button", {name:"变更时刻"}));
  expect(screen.getByTestId("liuyao-result")).toHaveTextContent("23:03:00");
  expect(original.params.time).toBe("22:59:00");
  expect(save).not.toHaveBeenCalled();
  expect(history.state.xuanyu.localId).toBeUndefined();
  const id = history.state.xuanyu.viewId;
  expect(loadWorkbenchView(id, undefined, 0)?.chart.params.time).toBe("23:03:00");
  first.unmount();
  render(<App />);
  await waitFor(() => expect(screen.getByTestId("liuyao-result")).toHaveTextContent("23:03:00"));
  expect(get).toHaveBeenCalledTimes(1);
});


it("云端盘修改后的会话仍只属于原账号，换账号后立即清除", async () => {
  const account = (id: string) => ({
    accessToken:`token-${id}`, refreshToken:`refresh-${id}`, expiresIn:900,
    user:{id, email:`${id}@test.invalid`, displayName:id, role:"USER" as const, status:"ACTIVE" as const},
  });
  setSession(account("A"));
  saveWorkbenchView("cloud-liuyao", {chart:chart(), provenance:{origin:"cloud", id:"cloud-case", userId:"A", generation:getSessionGeneration()}});
  history.replaceState({xuanyu:{page:"chart", step:"result", viewId:"cloud-liuyao", menu:"guazhan"}}, "", "/#chart/result/guazhan");
  const first = render(<App />);
  expect(await screen.findByTestId("liuyao-result")).toHaveTextContent("22:59:00");
  fireEvent.click(screen.getByRole("button", {name:"变更时刻"}));
  expect(loadWorkbenchView("cloud-liuyao", "A", getSessionGeneration())).toMatchObject({
    chart:{params:{time:"23:03:00"}}, provenance:{origin:"cloud", userId:"A"},
  });
  first.unmount();
  render(<App />);
  expect(await screen.findByTestId("liuyao-result")).toHaveTextContent("23:03:00");
  act(() => { setSession(account("B")); });
  await waitFor(() => expect(screen.queryByTestId("liuyao-result")).not.toBeInTheDocument());
  expect(loadWorkbenchView("cloud-liuyao", "B", getSessionGeneration())).toBeNull();
});
