import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { CityPickerModal } from "../src/components/CityPickerModal";
import { AuxiliaryDerivedSidebar } from "../src/renderers/auxiliary/AuxiliaryDerivedSidebar";

it("matches the default district and displayed coordinates to a city selected by name", () => {
  const confirm = vi.fn();
  render(<CityPickerModal isOpen initialCityName="杭州" initialLongitude={0} initialLatitude={0}
    onConfirm={confirm} onCancel={() => {}} />);
  expect(screen.getByText(/浙江 · 杭州 · 上城区/)).toBeVisible();
  expect(screen.getByText(/E 120\.17° · N 30\.24°/)).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "确定" }));
  expect(confirm).toHaveBeenCalledWith(expect.objectContaining({
    province: "浙江", city: "杭州", district: "上城区", fullName: "浙江 杭州 上城区",
    longitude: 120.1693, latitude: 30.2425,
  }));
});

it("resets the default city and district together when only a province is named", () => {
  const confirm = vi.fn();
  render(<CityPickerModal isOpen initialCityName="浙江" initialLongitude={0} initialLatitude={0}
    onConfirm={confirm} onCancel={() => {}} />);
  expect(screen.getByText(/浙江 · 杭州 · 上城区/)).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "确定" }));
  expect(confirm).toHaveBeenCalledWith(expect.objectContaining({province: "浙江", city: "杭州", district: "上城区"}));
});

it("lets a keyboard user select a city search result", () => {
  const confirm = vi.fn();
  render(<CityPickerModal isOpen onConfirm={confirm} onCancel={() => {}} />);
  const search = screen.getByRole("combobox", { name: "搜索城市地区" });
  expect(search).toHaveAttribute("aria-expanded", "false");
  fireEvent.change(search, { target: { value: "东京" } });
  expect(search).toHaveAttribute("aria-expanded", "true");
  expect(screen.getAllByRole("option").length).toBeGreaterThan(0);
  fireEvent.keyDown(search, { key: "ArrowDown" });
  expect(search.getAttribute("aria-activedescendant")).toBeTruthy();
  fireEvent.keyDown(search, { key: "Enter" });
  expect(confirm).toHaveBeenCalledWith(expect.objectContaining({ fullName: expect.stringContaining("东京") }));
});

it("associates the visible custom location label with its input", () => {
  render(<CityPickerModal isOpen onConfirm={() => {}} onCancel={() => {}} />);
  fireEvent.click(screen.getByRole("button", { name: /自定义地址/ }));
  expect(screen.getByRole("textbox", { name: "地点名称" })).toBeVisible();
});


it("lets Escape dismiss city suggestions while preserving the location picker", () => {
  const cancel = vi.fn();
  render(<CityPickerModal isOpen onConfirm={() => {}} onCancel={cancel} />);
  const search = screen.getByRole("combobox", { name: "搜索城市地区" });
  fireEvent.change(search, { target: { value: "东京" } });
  search.focus();
  fireEvent.keyDown(search, { key: "Escape" });
  expect(screen.queryByRole("option")).not.toBeInTheDocument();
  expect(search).toHaveValue("东京");
  expect(cancel).not.toHaveBeenCalled();
  expect(search).toHaveAttribute("aria-expanded", "false");
  fireEvent.keyDown(search, { key: "Escape" });
  expect(cancel).toHaveBeenCalledTimes(1);
});


it("does not confirm a highlighted city during IME composition", () => {
  const confirm = vi.fn();
  render(<CityPickerModal isOpen onConfirm={confirm} onCancel={() => {}} />);
  const search = screen.getByRole("combobox", { name: "搜索城市地区" });
  fireEvent.change(search, { target: { value: "东京" } });
  search.focus();
  fireEvent.keyDown(search, { key: "ArrowDown" });
  fireEvent.keyDown(search, { key: "Enter", keyCode: 13, which: 13, isComposing: true });
  expect(confirm).not.toHaveBeenCalled();
  expect(search).toHaveValue("东京");
});

it("changes a divisional chart's location and date-specific zone without changing its clock", () => {
  const apply = vi.fn();
  render(<AuxiliaryDerivedSidebar params={{date:"2020-07-01", time:"12:34:56", zone:"+08:00", latitude:31.23, longitude:121.47}} onApply={apply} />);
  fireEvent.click(screen.getByRole("button", {name:"选择地点"}));
  fireEvent.change(screen.getByLabelText("手输经度"), {target:{value:"-74"}});
  fireEvent.change(screen.getByLabelText("手输纬度"), {target:{value:"40.71"}});
  fireEvent.click(screen.getByRole("button", {name:"应用"}));
  expect(apply).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", {name:"确定"}));
  expect(apply).toHaveBeenCalledWith(expect.objectContaining({longitude:-74, latitude:40.71, zone:"-04:00"}));
  expect(apply.mock.lastCall?.[0]).not.toHaveProperty("date");
  expect(apply.mock.lastCall?.[0]).not.toHaveProperty("time");
});
