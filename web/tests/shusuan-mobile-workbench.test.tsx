import React from "react";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { ShuSuanBoard } from "../src/renderers/ShuSuanBoard";
import { chooseSelectOption } from "./helpers/select";
import { TechniqueQuickFunctionsProvider } from "../src/components/result/TechniqueQuickFunctions";

const params = { date: "1990-01-01", time: "12:00:00", zone: "+08:00", gender: "male" };
const result = {
  dateStr: "1990-01-01", timeStr: "12:00:00",
  nanji: { palaceSection: "巳部", modeLabel: "公历精算", fourPillars: { year: "己巳" } },
  sections: [
    { title: "起盘", rows: [{ label: "宫部", value: "巳部" }] },
    { title: "条文查询", rows: [{ label: "执井", value: "查询条文" }] },
  ],
};

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

it("手机先显示南极盘面，参数和判读在抽屉中保留状态", () => {
  vi.stubGlobal("matchMedia", (query: string) => ({ media: query, matches: true,
    addEventListener: vi.fn(), removeEventListener: vi.fn() }));
  const recalculate = vi.fn();
  const selectSchool = vi.fn();
  render(<ShuSuanBoard chart={{ kind: "nanji", params, result }} onRecalculate={recalculate} onSelectSchool={selectSchool} />);

  expect(screen.getByLabelText("南极神数盘面")).toBeVisible();
  expect(screen.queryByRole("dialog", { name: "数算参数" })).toBeNull();
  expect(screen.queryByRole("complementary", { name: "数算信息" })).toBeNull();
  const navigation = screen.getByRole("navigation", { name: "数算技法导航" });
  expect(within(navigation).getByRole("combobox", { name: "数算技法" })).toHaveTextContent("南极神数");
  fireEvent.click(screen.getByRole("button", { name: "数算参数" }));
  let settings = screen.getByRole("dialog", { name: "数算参数" });
  expect(within(settings).queryByRole("navigation", { name: "数算技法导航" })).toBeNull();
  chooseSelectOption("宫部", "午部");
  fireEvent.click(within(settings).getByRole("button", { name: "关闭" }));
  fireEvent.click(screen.getByRole("button", { name: "数算参数" }));
  settings = screen.getByRole("dialog", { name: "数算参数" });
  expect(within(settings).getByRole("combobox", { name: "宫部" })).toHaveTextContent("午部");
  fireEvent.click(within(settings).getByRole("button", { name: "起盘" }));
  expect(recalculate).toHaveBeenCalledWith(expect.objectContaining({ options: expect.objectContaining({ nanjiSection: "午部" }) }));
  fireEvent.click(within(settings).getByRole("button", { name: "关闭" }));

  fireEvent.click(screen.getByRole("button", { name: "数算判读" }));
  let details = screen.getByRole("dialog", { name: "数算判读" });
  fireEvent.click(within(details).getByRole("tab", { name: "查询" }));
  expect(within(details).getByText("查询条文")).toBeVisible();
  fireEvent.click(within(details).getByRole("button", { name: "关闭" }));
  fireEvent.click(screen.getByRole("button", { name: "数算判读" }));
  details = screen.getByRole("dialog", { name: "数算判读" });
  expect(within(details).getByRole("tab", { name: "查询" })).toHaveAttribute("aria-selected", "true");
  fireEvent.keyDown(details, { key: "Escape" });
  expect(screen.queryByRole("dialog", { name: "数算判读" })).toBeNull();

  chooseSelectOption("数算技法", "北极神数");
  expect(selectSchool).toHaveBeenCalledWith("beiji");
  expect(within(navigation).getByRole("combobox", { name: "数算技法" })).toHaveTextContent("北极神数");
});

it("主邵子手机判读提供四个参考结果页", () => {
  vi.stubGlobal("matchMedia", (query: string) => ({ media: query, matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
  render(<ShuSuanBoard chart={{kind:"shaozi",params,result:{shaozi:{tiaowenId:"2771"},sections:[
    {title:"起盘",rows:[]},{title:"四柱",rows:[]},{title:"四位起数",rows:[]},
    {title:"条文",rows:[{label:"条文",value:"主邵子正文"}]},
  ]}}} />);
  expect(screen.getByLabelText("邵子神数盘面")).toBeVisible();
  fireEvent.click(screen.getByRole("button",{name:"数算判读"}));
  const details=screen.getByRole("dialog",{name:"数算判读"});
  for (const name of ["概览","四柱","起数","条文"]) expect(within(details).getByRole("tab",{name})).toBeVisible();
  fireEvent.click(within(details).getByRole("tab",{name:"条文"}));
  expect(details).toHaveTextContent("主邵子正文");
});

it("手机顶部查询快捷项直接打开对应判读，不要求再点底部入口", () => {
  vi.stubGlobal("matchMedia", (query: string) => ({media:query, matches:true,
    addEventListener:vi.fn(), removeEventListener:vi.fn()}));
  render(<TechniqueQuickFunctionsProvider kind="nanji">
    <ShuSuanBoard chart={{kind:"nanji", params, result}} />
  </TechniqueQuickFunctionsProvider>);
  const quick = within(screen.getByRole("group", {name:"南极神数快捷功能"}));
  fireEvent.click(quick.getByRole("button", {name:"查询"}));
  const details = screen.getByRole("dialog", {name:"数算判读"});
  expect(within(details).getByRole("tab", {name:"查询"})).toHaveAttribute("aria-selected", "true");
  expect(within(details).getByText("查询条文")).toBeVisible();
  expect(quick.queryByRole("button", {name:"AI助手"})).toBeNull();
});
