import { renderWorkspace } from "./helpers/render-workspace";
import { expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { ModuleResults } from "../src/ModuleResults";

vi.mock("../src/renderers/liuyao/LiuYaoNativeBoard", () => ({
  LiuYaoNativeBoard: ({ onWorkspaceChange, onSaveParams }: any) => <>
    <button onClick={() => onWorkspaceChange({time:"23:03:00"})}>修改六爻时刻</button>
    <button onClick={() => onSaveParams({options:{liuyaoSettings:"test"}})}>提供六爻保存数据</button>
  </>,
}));

it("结果分发器将六爻工作台的参数更新交给宿主", async () => {
  const chart = {kind:"guazhan", params:{}, result:{}} as any;
  const update = vi.fn();
  await renderWorkspace(<ModuleResults chart={chart} onLiuyaoWorkspaceChange={update} />);
  fireEvent.click(screen.getByRole("button", {name:"修改六爻时刻"}));
  expect(update).toHaveBeenCalledWith(chart, {time:"23:03:00"});
});

it("结果分发器将当前盘的六爻保存数据交给宿主", async () => {
  const chart = {kind:"guazhan", params:{}, result:{}} as any;
  const save = vi.fn();
  await renderWorkspace(<ModuleResults chart={chart} onLiuyaoSaveParams={save} />);
  fireEvent.click(screen.getByRole("button", {name:"提供六爻保存数据"}));
  expect(save).toHaveBeenCalledWith(chart, {options:{liuyaoSettings:"test"}});
});
