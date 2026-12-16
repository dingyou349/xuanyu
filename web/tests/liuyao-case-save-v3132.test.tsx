import React from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { writeStudioPinnedSidebar, writeStudioViewMode } from "../src/hooks/useStudioPreferences";
import { stubLiuyaoDesktop } from "./helpers/liuyaoDesktop";
beforeEach(() => { stubLiuyaoDesktop(); });
afterEach(() => { vi.unstubAllGlobals(); });
beforeEach(() => { writeStudioViewMode("liuyao", "pro"); writeStudioPinnedSidebar("liuyao", true); });
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { IDBFactory } from "fake-indexeddb";
import App from "../src/App";
import { archiveRepository } from "../src/archive/repository";
import { saveWorkbenchView } from "../src/routes/workbenchSession";
import { applyPreset } from "../src/platform/liuyao/liuyaoSchools.js";
import { __resetTechniqueSnapshots } from "../src/ai/techniqueSnapshots";
import { chooseSelectOption } from "./helpers/select";

let lateSave: (() => void) | undefined;
vi.mock("../src/ResultPanel", async () => {
  const { LiuYaoNativeBoard } = await import("../src/renderers/liuyao/LiuYaoNativeBoard");
  const { TechniqueQuickFunctionsProvider } = await import("../src/components/workbench/TechniqueQuickFunctions");
  return { ResultPanel: ({chart, onOpenAi, onLiuyaoWorkspaceChange, onLiuyaoSaveParams}: any) =>
    <><button onClick={() => { lateSave = () => onLiuyaoSaveParams(chart, {...chart.params, options:{liuyaoSettings:"迟到旧盘"}}); }}>记录旧保存回调</button>
      <TechniqueQuickFunctionsProvider kind={chart.kind} onOpenAi={onOpenAi}>
        <LiuYaoNativeBoard chart={chart} onWorkspaceChange={params => onLiuyaoWorkspaceChange(chart, params)}
          onSaveParams={params => onLiuyaoSaveParams(chart, params)} />
      </TechniqueQuickFunctionsProvider></> };
});
vi.mock("../src/AIPanel", async () => {
  const { buildSavedLiuyaoContext } = await import("../src/ai/savedLiuyaoContext");
  return { AIPanel: ({ currentChart }: any) => <div data-testid="liuyao-ai-case" data-record-type={currentChart?.recordType}>
    {buildSavedLiuyaoContext(currentChart).content}
  </div> };
});

const chart = (settings?: string) => ({ kind:"guazhan", name:"合成事盘", coreVersion:"test", calculatedAt:"2026-11-06T00:00:00Z",
  params:{date:"2026-11-06", time:"22:59:00", zone:"+08:00", latitude:39.9, longitude:116.4, gender:"male", timeAlg:1,
    options:{castMode:"number", numberValue:"123456", ...(settings === undefined ? {} : {liuyaoSettings:settings})}}, result:{} } as any);

beforeEach(() => {
  sessionStorage.clear(); localStorage.clear(); writeStudioViewMode("liuyao", "pro"); writeStudioPinnedSidebar("liuyao", true); __resetTechniqueSnapshots(); lateSave = undefined;
  vi.stubGlobal("indexedDB", new IDBFactory());
  vi.stubGlobal("fetch", async () => Response.json([]));
});
afterEach(() => { __resetTechniqueSnapshots(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

function open(value: any) {
  saveWorkbenchView("case-view", {chart:value, provenance:{origin:"anonymous"}});
  history.replaceState({xuanyu:{page:"chart", step:"result", viewId:"case-view", menu:"guazhan"}}, "", "/#chart/result/guazhan");
  render(<App />);
}

it("直接保存未编辑的六爻盘时，档案携带当时流派和已成卦", async () => {
  const chosen = {...applyPreset("yiyin", null), askType:"illness"};
  localStorage.setItem("horosa.liuyao.settings.v1", JSON.stringify(chosen));
  const value = chart();
  value.params.after23NewDay = 0;
  value.params.lateZiHourUseNextDay = 0;
  open(value);
  expect(await screen.findByLabelText("六爻流派预设")).toHaveAttribute("data-value", "yiyin");
  const top = screen.getByTestId("studio-command-bar");
  fireEvent.click(within(top).getAllByRole("button", {name:"保存"}).at(-1)!);
  fireEvent.click(await screen.findByRole("button", {name:"保存到本地"}));
  await screen.findByText(/本地已保存/);
  const [saved] = await archiveRepository.listLocal();
  if (!saved?.chart) throw new Error("本地档案未包含命盘");
  const options = saved.chart.params.options as Record<string,string>;
  expect(JSON.parse(options.liuyaoSettings)).toMatchObject({version:1, settings:{school:"yiyin", askType:"illness"}});
  expect(options).toMatchObject({timeAlg:1, after23NewDay:0, lateZiHourUseNextDay:0});
  expect(JSON.parse(options.liuyaoFrozenCast)).toMatchObject({version:1, lines:expect.any(Array), moving:expect.any(Array)});
});

it("坏事盘设置不能作为当前有效六爻盘保存", async () => {
  open(chart("{损坏"));
  await screen.findAllByText(/事盘设置无效/);
  fireEvent.click(within(screen.getByTestId("studio-command-bar")).getAllByRole("button", {name:"保存"}).at(-1)!);
  await waitFor(() => expect(screen.getByText(/当前六爻尚未成盘/)).toBeInTheDocument());
  expect(screen.queryByRole("dialog", {name:"保存档案"})).toBeNull();
  expect(await archiveRepository.listLocal()).toHaveLength(0);
});

it("从六爻 AI 助手带入本次直选号与动爻，按事盘上下文装载", async () => {
  open({ ...chart(), recordType: "chart" });
  await screen.findByRole("combobox", { name: "六十四卦" });
  chooseSelectOption("六十四卦", "乾为天 · 乾宫金");
  fireEvent.click(screen.getByRole("checkbox", { name: "初爻动" }));
  expect(await screen.findByRole("list", { name: "变卦六爻 天风姤" })).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "AI助手" }));
  const context = await screen.findByTestId("liuyao-ai-case");
  expect(context).toHaveAttribute("data-record-type", "case");
  expect(context).toHaveTextContent("乾为天");
  expect(context).toHaveTextContent("天风姤");
  expect(context).toHaveTextContent(/第1爻：阳爻（动）/);
});

it("切换盘后迟到的旧保存数据不能覆盖新盘", async () => {
  const first = chart(JSON.stringify({version:1, settings:applyPreset("yiyin", null)}));
  const second = {...chart(JSON.stringify({version:1, settings:applyPreset("mangpai", null)})), name:"另一张合成盘"};
  saveWorkbenchView("other-view", {chart:second, provenance:{origin:"anonymous"}});
  open(first);
  expect(await screen.findByLabelText("六爻流派预设")).toHaveAttribute("data-value", "yiyin");
  fireEvent.click(screen.getByRole("button", {name:"记录旧保存回调"}));
  const route = {page:"chart", step:"result", viewId:"other-view", menu:"guazhan"};
  act(() => { history.pushState({xuanyu:route}, "", location.href); window.dispatchEvent(new PopStateEvent("popstate")); });
  await waitFor(() => expect(screen.getByLabelText("六爻流派预设")).toHaveAttribute("data-value", "mangpai"));
  act(() => lateSave?.());
  fireEvent.click(within(screen.getByTestId("studio-command-bar")).getAllByRole("button", {name:"保存"}).at(-1)!);
  fireEvent.click(await screen.findByRole("button", {name:"保存到本地"}));
  await screen.findByText(/本地已保存/);
  const [saved] = await archiveRepository.listLocal();
  if (!saved?.chart) throw new Error("本地档案未包含命盘");
  expect(saved.chart.name).toBe("另一张合成盘");
  const options = saved.chart.params.options as Record<string, unknown>;
  expect(JSON.parse(String(options.liuyaoSettings))).toMatchObject({settings:{school:"mangpai"}});
});
