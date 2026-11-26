import React, { useState } from "react";
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { ChartDisplayOptions } from "../src/renderers/astroSettings/ChartDisplayOptions";
import { useRelativeWorkbenchSettings } from "../src/renderers/relative/RelativeSettingsSidebar";
import { __resetClassicalGlobalsCacheForTest, CLASSICAL_GLOBALS_STORAGE_KEY } from "../src/renderers/astroClassical/classicalChartGlobals.js";

function ReaderToggle() {
  const [show, setShow] = useState(false);
  return <>
    <button onClick={() => setShow(true)}>读取设置</button>
    {show && <ChartDisplayOptions />}
  </>;
}

function Harness() {
  const settings = useRelativeWorkbenchSettings({ params: {} });
  return <><output aria-label="当前界限制">{String(settings.values.termsVariant)}</output><ReaderToggle /></>;
}

afterEach(() => { cleanup(); localStorage.clear(); __resetClassicalGlobalsCacheForTest(); vi.restoreAllMocks(); });

it("外部恢复设置后，读取组件不会在渲染时更新合盘，同时同步新值", async () => {
  localStorage.clear();
  __resetClassicalGlobalsCacheForTest();
  let now = 10000;
  vi.spyOn(Date, "now").mockImplementation(() => now);
  const errors = vi.spyOn(console, "error").mockImplementation(() => {});
  render(<Harness />);
  expect(screen.getByLabelText("当前界限制")).toHaveTextContent("0");
  localStorage.setItem(CLASSICAL_GLOBALS_STORAGE_KEY, JSON.stringify({ termsVariant: 1 }));
  now += 2000;
  fireEvent.click(screen.getByRole("button", { name: "读取设置" }));
  await waitFor(() => expect(screen.getByLabelText("当前界限制")).toHaveTextContent("1"));
  expect(errors.mock.calls.flat().join(" ")).not.toMatch(/Cannot update a component/);
});
