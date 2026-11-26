import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { DateTimePickerModal } from "../src/components/DateTimePickerModal";

function open(date = "2000-01-01", time = "12:00:37") {
  const onConfirm = vi.fn();
  const props = { isOpen: true, initialValue: { date, time }, onConfirm, onCancel: vi.fn() };
  const view = render(<DateTimePickerModal {...props} />);
  return { ...view, props, onConfirm };
}
const confirm = () => fireEvent.click(screen.getByRole("button", { name: "确定" }));
function fill(date: string, time = "12:34:56") {
  fireEvent.change(screen.getByLabelText("民用日期"), { target: { value: date } });
  fireEvent.change(screen.getByLabelText("钟表时刻（含秒）"), { target: { value: time } });
}

describe("v3.12 日期弹窗真实民用历输入", () => {
  it.each(["农历", "干支"])("重复选择当前%s仍恢复通用模式", (calendar) => {
    open();
    const choice = screen.getByRole("radio", { name: calendar });
    fireEvent.click(choice);
    fireEvent.click(screen.getByRole("radio", { name: "专业" }));
    expect(choice).toBeChecked();
    fireEvent.click(choice);
    expect(screen.getByRole("radio", { name: "通用" })).toBeChecked();
  });
  it.each(["13:55:12", "14:35:37"])("重复选择当前时辰仍将 %s 归整到时辰定位点", (time) => {
    const { onConfirm } = open("2000-01-01", time);
    fireEvent.click(screen.getByRole("radio", { name: "干支" }));
    const current = screen.getByRole("radio", { name: /未时/ });
    expect(current).toBeChecked();
    fireEvent.click(current);
    confirm();
    expect(onConfirm).toHaveBeenCalledWith("2000-01-01", "14:00:00");
  });
  it("精度、历法与时辰选择暴露单选状态并保留选定时间", () => {
    const { onConfirm } = open("2000-01-01", "12:00:37");
    const common = screen.getByRole("radio", { name: "通用" });
    const professional = screen.getByRole("radio", { name: "专业" });
    expect(common).toBeChecked();
    fireEvent.click(professional);
    expect(professional).toBeChecked();
    fireEvent.click(common);

    expect(screen.getByRole("radio", { name: "公历" })).toBeChecked();
    fireEvent.click(screen.getByRole("radio", { name: "干支" }));
    expect(screen.getByRole("radio", { name: "干支" })).toBeChecked();
    expect(screen.getByRole("radio", { name: /午时/ })).toBeChecked();
    fireEvent.click(screen.getByRole("radio", { name: /子时/ }));
    expect(screen.getByRole("radio", { name: /子时/ })).toBeChecked();
    confirm();
    expect(onConfirm).toHaveBeenCalledWith("2000-01-01", "00:00:00");
  });
  it("打开及重开 BCE 档案保留负号和秒", () => {
    const { props, rerender, onConfirm } = open("-0044-03-15", "12:34:56");
    confirm();
    expect(onConfirm).toHaveBeenLastCalledWith("-0044-03-15", "12:34:56");
    rerender(<DateTimePickerModal {...props} isOpen={false} />);
    rerender(<DateTimePickerModal {...props} />);
    expect(screen.getByLabelText("民用日期")).toHaveValue("-0044-03-15");
    expect(screen.getByLabelText("钟表时刻（含秒）")).toHaveValue("12:34:56");
    confirm();
    expect(onConfirm).toHaveBeenLastCalledWith("-0044-03-15", "12:34:56");
  });
  it.each(["1500-02-29", "-0044-03-15", "10001-03-15"])("手动输入 %s 原值确认，不显示域外农历或校时", date => {
    const { onConfirm } = open();
    fill(date);
    confirm();
    expect(onConfirm).toHaveBeenCalledWith(date, "12:34:56");
    expect(screen.getByRole("radio", { name: "农历" })).toBeDisabled();
    expect(screen.getByRole("radio", { name: "干支" })).toBeDisabled();
    expect(screen.queryByText("采用校正")).toBeNull();
    expect(screen.queryByText(/^农历 \d/)).toBeNull();
  });
  it.each(["0000-01-01", "1582-10-10", "1900-02-29", "2000-02-30", "100001-01-01", ""])("非法日期 %s 留在输入框，可改正后确认", date => {
    const { onConfirm } = open();
    fill(date);
    confirm();
    expect(onConfirm).not.toHaveBeenCalled();
    expect(screen.getByLabelText("民用日期")).toHaveValue(date);
    expect(screen.getByRole("alert")).toHaveTextContent("日期");
    fill("1500-02-29");
    confirm();
    expect(onConfirm).toHaveBeenCalledWith("1500-02-29", "12:34:56");
  });
  it.each(["24:00:00", "12:60:00", "12:00:60", ""])("非法时刻 %s 留在输入框并禁止回调", time => {
    const { onConfirm } = open();
    fill("1500-02-29", time);
    confirm();
    expect(onConfirm).not.toHaveBeenCalled();
    expect(screen.getByLabelText("钟表时刻（含秒）")).toHaveValue(time);
    expect(screen.getByRole("alert")).toHaveTextContent("时刻");
  });
  it("日/分微调跨改历与纪元，没有零年，保留秒", () => {
    const { onConfirm } = open("1582-10-04", "23:59:37");
    fireEvent.click(screen.getByTitle("加1天"));
    confirm();
    expect(onConfirm).toHaveBeenLastCalledWith("1582-10-15", "23:59:37");
    fill("-0001-12-31", "23:59:37");
    fireEvent.click(screen.getByTitle("加10分钟"));
    confirm();
    expect(onConfirm).toHaveBeenLastCalledWith("0001-01-01", "00:09:37");
  });
  it("年/月微调不夹到现代年，遵守儒略闰月和无零年", () => {
    const { onConfirm } = open("1500-01-31", "08:09:10");
    fireEvent.click(screen.getByTitle("加1月"));
    confirm();
    expect(onConfirm).toHaveBeenLastCalledWith("1500-02-29", "08:09:10");
    fill("-0001-03-15", "08:09:10");
    fireEvent.click(screen.getByTitle("加1年"));
    confirm();
    expect(onConfirm).toHaveBeenLastCalledWith("0001-03-15", "08:09:10");
  });
  it("现代滚轮仍可操作，修改分钟不抹秒", () => {
    const { onConfirm } = open("2000-01-01", "12:00:37");
    fireEvent.wheel(screen.getByLabelText("出生分钟选择"), { deltaY: 100 });
    confirm();
    expect(onConfirm).toHaveBeenCalledWith("2000-01-01", "12:01:37");
  });
});
