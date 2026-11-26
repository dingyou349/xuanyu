import React, { useState } from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import { XQSegmented, XQSelect } from "../src/platform/fengshui/liqiXqUi";
import { chooseSelectValue } from "./helpers/select";

afterEach(cleanup);

it("理气兼容控件保留选项原值类型、空值和分段单选语义", () => {
  const changes: unknown[] = [];
  function Example() {
    const [period, setPeriod] = useState(9);
    const [mode, setMode] = useState("");
    return <>
      <label><span>元运</span><XQSelect value={period} options={[{ value: 8, label: "八运" }, { value: 9, label: "九运" }]}
        onChange={(event: any) => { changes.push(event.target.value); setPeriod(event.target.value); }} /></label>
      <XQSegmented ariaLabel="方式" value={mode} options={[{ value: "", label: "自动" }, { value: "manual", label: "手动" }]}
        onChange={(event: any) => { changes.push(event.target.value); setMode(event.target.value); }} />
    </>;
  }
  render(<Example />);
  chooseSelectValue("元运", "8");
  expect(screen.getByRole("combobox", { name: "元运" })).toHaveAttribute("data-value", "8");
  expect(changes[0]).toBe(8);
  expect(screen.getByRole("radiogroup", { name: "方式" })).toBeVisible();
  expect(screen.getByRole("radio", { name: "自动" })).toHaveAttribute("aria-checked", "true");
  fireEvent.click(screen.getByRole("radio", { name: "手动" }));
  fireEvent.click(screen.getByRole("radio", { name: "自动" }));
  expect(changes.slice(1)).toEqual(["manual", ""]);
});

it("兼容分组子选项并保留空值", () => {
  const changes: unknown[] = [];
  function Example() {
    const [mode, setMode] = useState<Value>("manual");
    return <label><span>向法</span><XQSelect value={mode} onChange={(event) => { changes.push(event.target.value); setMode(event.target.value); }}>
      <XQSelect.Option value=""><b>按水势自动</b></XQSelect.Option>
      <XQSelect.OptGroup label="手动"><XQSelect.Option value="manual">手选</XQSelect.Option></XQSelect.OptGroup>
    </XQSelect></label>;
  }
  render(<Example />);
  chooseSelectValue("向法", "");
  expect(changes).toEqual([""]);
  expect(screen.getByRole("combobox", { name: "向法" })).toHaveTextContent("按水势自动");
});

type Value = string | number;
