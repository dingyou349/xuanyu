import { fireEvent, render, screen, within } from "@testing-library/react";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { BaZiSettingsSidebar, DEFAULT_BAZI_OPT } from "../src/renderers/BaZiSettingsSidebar";
import { chooseSelectOption } from "./helpers/select";

const chartData = {
  params: { date: "1990-01-01", time: "12:00:00", cityName: "测试城市", latitude: 30, longitude: 120, zone: "+08:00" },
};

describe("八字设置的时间与地点控件", () => {
  it.each([true, false])("分层后计算口径仍触发排盘，显示选项只更新偏好（手机=%s）", (isDrawerMode) => {
    const recalculate = vi.fn();
    function Harness() {
      const [options, setOptions] = useState(DEFAULT_BAZI_OPT);
      return <BaZiSettingsSidebar chartData={chartData} baziOpt={options} onUpdateBaziOpt={setOptions}
        onRecalculate={recalculate} isDrawerMode={isDrawerMode} />;
    }
    render(<Harness />);
    const tabs = within(screen.getByRole("tablist", { name: "八字参数分类" }));
    expect(tabs.getByRole("tab", { name: "起盘" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("button", { name: "出生日期与时间" })).toBeVisible();
    expect(screen.queryByRole("combobox", { name: "藏干版本" })).toBeNull();
    fireEvent.click(tabs.getByRole("tab", { name: "口径" }));
    chooseSelectOption("藏干版本", "分野加权");
    expect(recalculate).toHaveBeenLastCalledWith(expect.objectContaining({
      options: expect.objectContaining({ cangVersion: "fenye" }),
    }));
    fireEvent.click(tabs.getByRole("tab", { name: "显示" }));
    chooseSelectOption("神煞", "隐藏");
    expect(recalculate).toHaveBeenCalledOnce();
    expect(screen.queryByRole("combobox", { name: "神煞查法" })).toBeNull();
    fireEvent.click(tabs.getByRole("tab", { name: "口径" }));
    expect(screen.getByRole("combobox", { name: "藏干版本" })).toHaveTextContent("分野加权");
    fireEvent.click(tabs.getByRole("tab", { name: "显示" }));
    expect(screen.getByRole("combobox", { name: "神煞" })).toHaveTextContent("隐藏");
  });

  it("提供明确名称并保持步长、时间和坐标操作", () => {
    const recalculate = vi.fn();
    render(<BaZiSettingsSidebar chartData={chartData} baziOpt={DEFAULT_BAZI_OPT} onUpdateBaziOpt={vi.fn()}
      onRecalculate={recalculate} isDrawerMode />);
    const clock = screen.getByRole("button", { name: "出生日期与时间" });
    expect(clock).toHaveTextContent("1990-01-01 12:00:00");
    chooseSelectOption("时间步长", "一小时");
    fireEvent.click(screen.getByRole("button", { name: "前进一个时间步长" }));
    expect(clock).toHaveTextContent("1990-01-01 13:00:00");
    expect(recalculate).toHaveBeenLastCalledWith(expect.objectContaining({date:"1990-01-01",time:"13:00:00"}));
    fireEvent.click(screen.getByRole("button", { name: "后退一个时间步长" }));
    expect(clock).toHaveTextContent("1990-01-01 12:00:00");

    recalculate.mockClear();
    fireEvent.click(screen.getByRole("button", { name: "选择地点" }));
    const picker = within(screen.getByRole("dialog", { name: "经纬度查找" }));
    expect(picker.getByLabelText("手输经度")).toHaveValue("120");
    fireEvent.click(picker.getByRole("option", { name: /^东京/ }));
    expect(recalculate).not.toHaveBeenCalled();
    fireEvent.click(picker.getByRole("button", { name: "确定" }));
    expect(recalculate).toHaveBeenCalledOnce();
    expect(recalculate).toHaveBeenLastCalledWith(expect.objectContaining({
      longitude: 139.6503, latitude: 35.6762, zone: "+09:00", date: "1990-01-01", time: "12:00:00",
    }));
    expect(screen.queryByRole("dialog", { name: "经纬度查找" })).toBeNull();
  });

  it("弹层分项先改草稿，确认时提交时区和钟面", () => {
    const recalculate = vi.fn();
    render(<BaZiSettingsSidebar chartData={chartData} baziOpt={DEFAULT_BAZI_OPT} onUpdateBaziOpt={vi.fn()}
      onRecalculate={recalculate} isDrawerMode />);
    fireEvent.click(screen.getByRole("button", { name: "出生日期与时间" }));
    const editor = within(screen.getByRole("dialog", { name: "出生时间编辑器" }));
    chooseSelectOption("月份", "7月");
    chooseSelectOption("时区", "-05:00");
    expect(recalculate).not.toHaveBeenCalled();
    fireEvent.click(editor.getByRole("button", { name: "确定" }));
    expect(recalculate).toHaveBeenCalledOnce();
    expect(recalculate).toHaveBeenLastCalledWith(expect.objectContaining({ date: "1990-07-01", time: "12:00:00", zone: "-05:00" }));
  });
});
