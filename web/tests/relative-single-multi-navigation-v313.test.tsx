import React from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { fireEvent, render, renderHook, screen, waitFor } from "@testing-library/react";
import App from "../src/App";
import { COMPLETE_MODULE_DIRECTORY } from "../src/components/moduleForm/completeModuleDirectory";
import { saveWorkbenchView } from "../src/routes/workbenchSession";
import { clearSubTabMemory, rememberSubTab } from "../src/design/subTabMemory";
import { setSession } from "../src/api";
import { archiveRepository } from "../src/archive/repository";
import { useRelativeWorkbenchSettings } from "../src/renderers/relative/RelativeSettingsSidebar";
import { relativeComparisonOptions } from "../src/platform/relative/relativeMobile";

const single = vi.hoisted(() => ({ settings: { hsys: 1 } as Record<string, unknown>, returnSettings: {} as Record<string, unknown>, requests: [] as any[] }));
vi.mock("../src/ResultPanel", () => ({ ResultPanel: ({chart, variant, onOpenMulti, onOpenSingle}: any) =>
  <div data-testid="result">{chart.name} · {variant}
    {chart.kind === "astrology" && <button onClick={() => onOpenMulti(single.returnSettings)}>返回多盘</button>}
    {chart.kind === "synastry" && <button onClick={() => onOpenSingle(single.settings)}>打开单盘</button>}
  </div> }));
const chart = (kind: string, name: string) => ({ kind, name, coreVersion:"test", calculatedAt:"2026-11-03T00:00:00Z",
  params:{ date:"1990-01-01", time:"12:00:00", zone:"+08:00", latitude:30, longitude:120, gender:"male" }, result:{marker:name} } as any);
let calculations = 0;
beforeEach(() => {
  sessionStorage.clear(); localStorage.clear(); calculations = 0;
  single.settings = { hsys: 1 }; single.returnSettings = {}; single.requests = [];
  vi.stubGlobal("fetch", async (input: string, init?: RequestInit) => {
    if (String(input).endsWith("/modules")) return Response.json(COMPLETE_MODULE_DIRECTORY);
    if (String(input).endsWith("/pc/operations")) {
      single.requests.push(JSON.parse(String(init?.body)));
      return Response.json({ coreVersion:"test", receivedAt:"2026-11-03T00:00:00Z", response:{ResultCode:0, Result:{chart:{objects:[{id:"Sun",lon:20}]}}} });
    }
    if (String(input).endsWith("/calculate")) calculations++;
    return Response.json([]);
  });
});

it("从合盘打开单盘时，保留当前界表、容许度和古典参数并覆盖旧值", async () => {
  const oldPair = chart("synastry", "此前合盘");
  oldPair.params.termsVariant = 2;
  oldPair.params.options = { termsVariant: 2, fixedStarOrb: 0.5 };
  const day = Array.from({ length: 12 }, () => [["jupiter", 6], ["venus", 6], ["mercury", 6], ["mars", 6], ["saturn", 6]]);
  single.settings = { hsys: 1, termsVariant: 4, customTermsDay: day, customTermsNight: null,
    orbs: { Venus: 7 }, fixedStarOrb: 1.5, sunriseMode: "apparent" };
  saveWorkbenchView("old-pair", { chart: oldPair, provenance: { origin: "anonymous" } });
  history.replaceState({ horosa: { page: "chart", step: "result", viewId: "old-pair", menu: "relativechart", subtab: "Composite" } }, "", "/#chart/result/relativechart/Composite");
  render(<App />);
  fireEvent.click(await screen.findByRole("button", { name: "打开单盘" }));
  await waitFor(() => expect(single.requests).toHaveLength(1));
  expect(single.requests[0].params).toMatchObject({ termsVariant: 4, customTermsDay: day,
    customTermsNight: null, orbs: { Venus: 7 }, starOrb: 1.5, sunriseMode: "apparent" });
});

it("从合盘切回默认口径时，不沿用旧界系及逐星容许度", async () => {
  const oldPair = chart("synastry", "此前合盘");
  oldPair.params.termsVariant = 2;
  oldPair.params.orbs = { Venus: 7 };
  oldPair.params.options = { termsVariant: 2, orbs: { Venus: 7 } };
  single.settings = { hsys: 1, termsVariant: 0, orbs: null };
  saveWorkbenchView("old-pair", { chart: oldPair, provenance: { origin: "anonymous" } });
  history.replaceState({ horosa: { page: "chart", step: "result", viewId: "old-pair", menu: "relativechart", subtab: "Composite" } }, "", "/#chart/result/relativechart/Composite");
  render(<App />);
  fireEvent.click(await screen.findByRole("button", { name: "打开单盘" }));
  await waitFor(() => expect(single.requests).toHaveLength(1));
  expect(single.requests[0].params).toMatchObject({ termsVariant: 0, orbs: null });
});
afterEach(() => { clearSubTabMemory("relativechart"); setSession(null); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

it("从单盘返回多盘，恢复之前的合盘和所选子页", async () => {
  saveWorkbenchView("old-pair", {chart:chart("synastry", "此前合盘"), provenance:{origin:"anonymous"}});
  saveWorkbenchView("single", {chart:chart("astrology", "当前单盘"), provenance:{origin:"anonymous"}});
  rememberSubTab("relativechart", "Marks");
  const route={page:"chart", step:"result", menu:"astrochart", viewId:"single"};
  history.replaceState({horosa:route}, "", "/#chart/result/astrochart");
  render(<App />);
  fireEvent.click(await screen.findByRole("button", {name:"返回多盘"}));
  expect(await screen.findByTestId("result")).toHaveTextContent("此前合盘 · marks");
  expect(history.state.horosa).toMatchObject({menu:"relativechart", subtab:"Marks", viewId:"old-pair"});
  expect(calculations).toBe(0);
});

it("从单盘返回同一合盘时传递当前容许度，即使此前合盘会话有旧覆盖", async () => {
  const pair = chart("synastry", "此前合盘");
  pair.params.options = { secondDate: "1987-03-15", secondTime: "12:00:00", secondZone: "+08:00",
    secondLatitude: 26, secondLongitude: 119, orbs: { Moon: 5 }, orbScale: 0.5 };
  saveWorkbenchView("old-pair", { chart: pair, provenance: { origin: "anonymous" } });
  const oldSession = renderHook(() => useRelativeWorkbenchSettings(pair));
  oldSession.unmount();
  history.replaceState({ horosa: { page: "chart", step: "result", viewId: "old-pair", menu: "relativechart", subtab: "Composite" } }, "", "/#chart/result/relativechart/Composite");
  const first = render(<App />);
  fireEvent.click(await screen.findByRole("button", { name: "打开单盘" }));
  await screen.findByRole("button", { name: "返回多盘" });
  first.unmount();

  single.returnSettings = { orbs: { Venus: 7 }, orbScale: 2 };
  render(<App />);
  fireEvent.click(await screen.findByRole("button", { name: "返回多盘" }));
  expect(await screen.findByTestId("result")).toHaveTextContent("此前合盘");
  const restored = renderHook(() => useRelativeWorkbenchSettings(pair));
  expect(relativeComparisonOptions(restored.result.current.params)).toMatchObject({ orbs: { Venus: 7 }, orbScale: 2 });
  restored.unmount();
});

it("没有先前合盘时返回合盘输入页", async () => {
  saveWorkbenchView("single", {chart:chart("astrology", "当前单盘"), provenance:{origin:"anonymous"}});
  const route={page:"chart", step:"result", menu:"astrochart", viewId:"single"};
  history.replaceState({horosa:route}, "", "/#chart/result/astrochart");
  render(<App />);
  fireEvent.click(await screen.findByRole("button", {name:"返回多盘"}));
  expect(await screen.findByLabelText("第二人出生日期")).toBeInTheDocument();
  expect(history.state.horosa).toMatchObject({page:"chart", step:"input", menu:"relativechart"});
  expect(calculations).toBe(0);
});


it("本地合盘切到单盘并刷新后，返回此前的本地合盘", async () => {
  const local = chart("synastry", "本地合盘");
  vi.spyOn(archiveRepository, "getLocal").mockResolvedValue({
    id:"local-pair", name:local.name, recordType:"chart", notes:"", settings:{}, chart:local,
  } as any);
  rememberSubTab("relativechart", "Composite");
  const route = {page:"chart", step:"result", localId:"local-pair", menu:"relativechart", subtab:"Composite"};
  history.replaceState({horosa:route}, "", "/#chart/local/local-pair");
  const first = render(<App />);
  fireEvent.click(await screen.findByRole("button", {name:"打开单盘"}));
  await screen.findByRole("button", {name:"返回多盘"});
  first.unmount();

  render(<App />);
  fireEvent.click(await screen.findByRole("button", {name:"返回多盘"}));
  expect(await screen.findByTestId("result")).toHaveTextContent("本地合盘 · composite");
  expect(history.state.horosa).toMatchObject({menu:"relativechart", subtab:"Composite", localId:"local-pair"});
});


it("从较早的合盘切换单盘并刷新，返回的是切换前那张盘", async () => {
  saveWorkbenchView("old-pair", {chart:chart("synastry", "正在查看的合盘"), provenance:{origin:"anonymous"}});
  saveWorkbenchView("newer-pair", {chart:chart("synastry", "后来创建的另一张合盘"), provenance:{origin:"anonymous"}});
  rememberSubTab("relativechart", "Marks");
  const route = {page:"chart", step:"result", viewId:"old-pair", menu:"relativechart", subtab:"Marks"};
  history.replaceState({horosa:route}, "", "/#chart/result/relativechart/Marks");
  const first = render(<App />);
  fireEvent.click(await screen.findByRole("button", {name:"打开单盘"}));
  await screen.findByRole("button", {name:"返回多盘"});
  first.unmount();

  render(<App />);
  fireEvent.click(await screen.findByRole("button", {name:"返回多盘"}));
  expect(await screen.findByTestId("result")).toHaveTextContent("正在查看的合盘 · marks");
  expect(history.state.horosa).toMatchObject({viewId:"old-pair", subtab:"Marks"});
});
