import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { XQField as Field } from "../src/components/xq-ui";
import { FieldRow } from "../src/components/shared/FieldLayout";
import { Input } from "../src/components/ui/input";

describe("Field", () => {
  it("links label and input", () => {
    render(<Field label="姓名" name="name" defaultValue="张三" />);
    expect(screen.getByLabelText("姓名")).toHaveValue("张三");
  });
  it("shows an error", () => {
    render(<Field label="日期" name="date" error="日期无效" />);
    expect(screen.getByText("日期无效")).toBeTruthy();
  });
});


it("implicit shared labels preserve native forms and distinct hint IDs across repeated fields", () => {
  const view = render(<form><FieldRow label="第一份预算" hint="可以留空" wrapControl><Input name="first" defaultValue="12" /></FieldRow>
    <FieldRow label="第二份预算" hint="允许小数" wrapControl><Input name="second" defaultValue="0.5" /></FieldRow></form>);
  expect(screen.getByLabelText("第一份预算")).toHaveValue("12");
  expect(screen.getByLabelText("第一份预算")).toHaveAccessibleDescription("可以留空");
  expect(screen.getByLabelText("第二份预算")).toHaveValue("0.5");
  expect(screen.getByLabelText("第二份预算")).toHaveAccessibleDescription("允许小数");
  const hintIds = [screen.getByText("可以留空").id, screen.getByText("允许小数").id];
  expect(new Set(hintIds).size).toBe(2);
  expect(hintIds.every(id => id && !id.includes("undefined"))).toBe(true);
  expect([...new FormData(view.container.querySelector("form")!).entries()]).toEqual([["first", "12"], ["second", "0.5"]]);
});


it("shared field descriptions merge existing ids and prefer the active error", () => {
  const view=render(<><p id="domain-detail">领域说明</p><FieldRow label="角度" htmlFor="angle" hint="可以输入负数"><Input id="angle" aria-describedby="domain-detail" /></FieldRow></>);
  expect(screen.getByLabelText("角度")).toHaveAccessibleDescription("领域说明 可以输入负数");
  view.rerender(<><p id="domain-detail">领域说明</p><FieldRow label="角度" htmlFor="angle" hint="可以输入负数" error="超出范围"><Input id="angle" aria-describedby="domain-detail" /></FieldRow></>);
  expect(screen.getByLabelText("角度")).toHaveAccessibleDescription("领域说明 超出范围");
  expect(screen.getByLabelText("角度")).toHaveAttribute("aria-invalid","true");
});
