import React from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { FengshuiRemainderSchoolsPanel } from "../src/renderers/luopan/FengshuiRemainderSchoolsPanel";
import { chooseSelectValue } from "./helpers/select";

beforeEach(() => {
  localStorage.clear();
  vi.stubGlobal("matchMedia", (query: string) => ({ media: query, matches: query === "(max-width: 767px)",
    addEventListener: () => {}, removeEventListener: () => {} }));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

it("诸派手机优先显示可读结果，参数修改与流派切换保留输入", () => {
  render(<FengshuiRemainderSchoolsPanel />);
  expect(screen.getByLabelText("未录入输入提示")).toHaveTextContent("四方水法");
  expect(screen.getByRole("region", { name: "乾坤国宝结果" })).toHaveTextContent("未判（未录来去水）");
  expect(screen.queryByText(/原始输出|完整结果数据/)).not.toBeInTheDocument();
  expect(screen.queryByRole("combobox", { name: "风水参数 坐卦" })).toBeNull();
  expect(document.body.textContent).not.toContain("宜见来水");
  fireEvent.click(screen.getByRole("button", { name: "诸派参数" }));
  const settings = screen.getByRole("dialog", { name: "诸派参数" });
  fireEvent.change(within(settings).getByLabelText("风水参数 九水位来去水"), {
    target: { value: '{"xianTian":"come","houTian":"come","anJie":"go","tianJie":"go"}' },
  });
  fireEvent.click(within(settings).getByRole("button", { name: "关闭" }));
  expect(screen.queryByLabelText("未录入输入提示")).toBeNull();
  expect(screen.getByRole("region", { name: "乾坤国宝结果" })).toHaveTextContent("合局是");
  chooseSelectValue("风水其余流派", "xingshi");
  expect(screen.getByLabelText("未录入输入提示")).toHaveTextContent("形势条目");
  chooseSelectValue("风水其余流派", "qiankun");
  fireEvent.click(screen.getByRole("button", { name: "诸派参数" }));
  expect(screen.getByLabelText("风水参数 九水位来去水")).toHaveValue('{"xianTian":"come","houTian":"come","anJie":"go","tianJie":"go"}');
});

it("参数有非法 JSON 时明确提示，切离工作台后不留下抽屉", () => {
  const view = render(<FengshuiRemainderSchoolsPanel active />);
  fireEvent.click(screen.getByRole("button", { name: "诸派参数" }));
  fireEvent.change(screen.getByLabelText("风水参数 九水位来去水"), { target: { value: "not-json" } });
  expect(screen.getByText("格式有误")).toBeVisible();
  fireEvent.click(within(screen.getByRole("dialog", { name: "诸派参数" })).getByRole("button", { name: "关闭" }));
  expect(screen.getByRole("alert")).toHaveTextContent("输入格式有误：九水位来去水");
  fireEvent.click(screen.getByRole("button", { name: "诸派参数" }));
  view.rerender(<FengshuiRemainderSchoolsPanel active={false} />);
  expect(screen.queryByRole("button", { name: "诸派参数" })).toBeNull();
  expect(screen.queryByRole("dialog", { name: "诸派参数" })).toBeNull();
});
