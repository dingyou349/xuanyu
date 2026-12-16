import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { CityPickerModal } from "../src/components/CityPickerModal";
import { AuxiliaryDerivedSidebar } from "../src/renderers/auxiliary/AuxiliaryDerivedSidebar";

it("selects a hot city chip with matching coordinates and auto-detected timezone", () => {
  const confirm = vi.fn();
  render(<CityPickerModal isOpen initialCityName="北京" initialLongitude={116.4} initialLatitude={39.9}
    onConfirm={confirm} onCancel={() => {}} />);
  const hotCities = screen.getByRole("group", { name: "常用城市快选" });
  fireEvent.click(within(hotCities).getByRole("button", { name: "杭州" }));
  expect(screen.getByText(/120°9′/)).toBeVisible();
  expect(screen.getByText(/30°16′/)).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "确定" }));
  expect(confirm).toHaveBeenCalledWith(expect.objectContaining({
    city: "杭州", fullName: "杭州", zone: "+08:00",
    longitude: 120.1551, latitude: 30.2741,
  }));
});

it("finds cities in a province via global city search and confirms accurate coordinates", async () => {
  const confirm = vi.fn();
  render(<CityPickerModal isOpen initialCityName="北京" initialLongitude={116.4} initialLatitude={39.9}
    onConfirm={confirm} onCancel={() => {}} />);
  const search = screen.getByRole("combobox", { name: "搜索城市地区" });
  fireEvent.change(search, { target: { value: "杭州" } });
  const option = await screen.findByRole("option", { name: /杭州/ });
  fireEvent.click(option);
  fireEvent.click(screen.getByRole("button", { name: "确定" }));
  expect(confirm).toHaveBeenCalledWith(expect.objectContaining({
    city: expect.stringContaining("杭州"), zone: "+08:00",
  }));
});

it("lets a user search and select an overseas city with automatic DST-aware timezone", async () => {
  const confirm = vi.fn();
  render(<CityPickerModal isOpen onConfirm={confirm} onCancel={() => {}} />);
  const search = screen.getByRole("combobox", { name: "搜索城市地区" });
  fireEvent.change(search, { target: { value: "东京" } });
  const tokyo = await screen.findByRole("option", { name: /东京/ });
  fireEvent.click(tokyo);
  fireEvent.click(screen.getByRole("button", { name: "确定" }));
  expect(confirm).toHaveBeenCalledWith(expect.objectContaining({
    fullName: expect.stringContaining("东京"),
    zone: "+09:00",
  }));
});

it("associates the visible custom location label with its input", () => {
  render(<CityPickerModal isOpen onConfirm={() => {}} onCancel={() => {}} />);
  expect(screen.getByRole("textbox", { name: "地点名称" })).toBeVisible();
});

it("lets a user clear search text via the clear button while keeping the picker open", () => {
  const cancel = vi.fn();
  render(<CityPickerModal isOpen onConfirm={() => {}} onCancel={cancel} />);
  const search = screen.getByRole("combobox", { name: "搜索城市地区" });
  fireEvent.change(search, { target: { value: "东京" } });
  expect(search).toHaveValue("东京");
  fireEvent.click(screen.getByRole("button", { name: "清除城市搜索" }));
  expect(search).toHaveValue("");
  expect(cancel).not.toHaveBeenCalled();
  expect(screen.getByRole("dialog", { name: "出生地点选择" })).toBeVisible();
});

it("does not apply manual coordinates during IME composition on Enter", async () => {
  const confirm = vi.fn();
  render(<CityPickerModal isOpen initialCityName="北京" initialLongitude={116.4} initialLatitude={39.9}
    onConfirm={confirm} onCancel={() => {}} />);
  const nameInput = screen.getByRole("textbox", { name: "地点名称" });
  fireEvent.change(nameInput, { target: { value: "东京测试" } });
  fireEvent.keyDown(nameInput, { key: "Enter", keyCode: 229, isComposing: true });
  await waitFor(() => expect(confirm).not.toHaveBeenCalled());
  expect(screen.getByText(/116°24′/)).toBeVisible();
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
