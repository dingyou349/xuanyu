import React from "react";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { VedicSettingsSidebar } from "../src/renderers/vedic/VedicSettingsSidebar";
import {chooseSelectOption} from "./helpers/select";

afterEach(cleanup);

const openEditor = () => fireEvent.click(screen.getByRole("button", {name: "时间"}));
const closeEditor = () => fireEvent.keyDown(screen.getByRole("dialog", {name: "印占时间编辑器"}), {key:"Escape"});

it("rejects invalid quick times and commits a valid one", () => {
  const changed = vi.fn();
  const view = render(<VedicSettingsSidebar fields={{date: "1990-01-01", time: "12:00:00", zone: "+08:00"}} onFieldsChange={changed} />);
  fireEvent.doubleClick(screen.getByRole("button", {name: "时间"}));
  const input = screen.getByRole("textbox", {name: "印占快捷时间"});
  fireEvent.change(input, {target: {value: "20230230123000"}});
  expect(changed).not.toHaveBeenCalled();
  expect(screen.getByRole("alert")).toHaveTextContent("快捷时间无效");
  fireEvent.change(input, {target: {value: "20010203040500"}});
  expect(changed).toHaveBeenCalledWith({date: "2001-02-03", time: "04:05:00"});
  view.rerender(<VedicSettingsSidebar fields={{date: "2010-01-01", time: "00:00:00", zone: "+08:00"}} onFieldsChange={changed} />);
  expect(screen.getByRole("button", {name: "时间"})).toHaveTextContent("2010-01-01 00:00:00");
});

it("preserves newer drafts when a previously submitted time returns", () => {
  const changed = vi.fn();
  const initial = {date: "1990-01-01", time: "12:00:00", zone:"+08:00"};
  const view = render(<VedicSettingsSidebar fields={initial} onFieldsChange={changed} />);
  openEditor(); chooseSelectOption("月份", "2月");
  expect(changed).not.toHaveBeenCalled();
  fireEvent.click(within(screen.getByRole("dialog", {name:"印占时间编辑器"})).getByRole("button", {name:"确定"}));
  chooseSelectOption("月份", "3月");
  view.rerender(<VedicSettingsSidebar fields={{...initial,date:"1990-02-01"}} onFieldsChange={changed} />);
  expect(screen.getByRole("button", {name: "时间"})).toHaveTextContent("1990-03-01 12:00:00");
  view.rerender(<VedicSettingsSidebar fields={{...initial,date:"2010-01-01",time:"00:00:00"}} onFieldsChange={changed} />);
  expect(screen.getByRole("button", {name: "时间"})).toHaveTextContent("2010-01-01 00:00:00");
});

it("stages editor and zone changes until external confirmation", () => {
  const changed = vi.fn();
  render(<VedicSettingsSidebar fields={{date: "1990-01-01", time: "12:00:00",zone:"+08:00"}} onFieldsChange={changed} />);
  openEditor(); chooseSelectOption("月份", "2月"); chooseSelectOption("时区", "-05:00");
  expect(changed).not.toHaveBeenCalled();
  closeEditor();
  fireEvent.click(screen.getByRole("button", {name: "确定"}));
  expect(changed).toHaveBeenCalledTimes(1);
  expect(changed).toHaveBeenCalledWith({date: "1990-02-01", time: "12:00:00",zone:"-05:00"});
});

it("steps the staged moment by four minutes and commits its staged zone", () => {
  const changed = vi.fn();
  render(<VedicSettingsSidebar fields={{date: "1990-01-01", time: "12:00:00",zone:"+08:00"}} onFieldsChange={changed} />);
  openEditor(); chooseSelectOption("月份", "4月"); chooseSelectOption("时区", "-05:00"); closeEditor();
  fireEvent.click(screen.getByRole("button", {name:"前进一个时间步长"}));
  expect(changed).toHaveBeenCalledWith({date:"1990-04-01",time:"12:04:00",zone:"-05:00"});
});

it("commits a selected location with the date's zone while preserving the chart clock", () => {
  const changed = vi.fn();
  render(<VedicSettingsSidebar fields={{date: "2020-07-01", time: "12:34:56", zone: "+08:00", cityName: "上海", longitude: 121.47, latitude: 31.23}} onFieldsChange={changed} />);
  fireEvent.click(screen.getByRole("button", {name: "修改地理位置"}));
  const picker = screen.getByRole("dialog", {name: "经纬度查找"});
  fireEvent.change(within(picker).getByLabelText("手输经度"), {target: {value: "-74"}});
  fireEvent.change(within(picker).getByLabelText("手输纬度"), {target: {value: "40.71"}});
  fireEvent.click(within(picker).getByRole("button", {name: "应用"}));
  expect(changed).not.toHaveBeenCalled();
  fireEvent.click(within(picker).getByRole("button", {name: "确定"}));
  expect(changed).toHaveBeenCalledTimes(1);
  expect(changed).toHaveBeenCalledWith(expect.objectContaining({longitude: -74, latitude: 40.71, zone: "-04:00"}));
  expect(changed.mock.lastCall?.[0]).not.toHaveProperty("date");
  expect(changed.mock.lastCall?.[0]).not.toHaveProperty("time");
  expect(screen.getByRole("button", {name: "时间"})).toHaveTextContent("2020-07-01 12:34:56");
});

it("place confirmation applies the staged date and its daylight-saving zone", () => {
  const changed = vi.fn();
  render(<VedicSettingsSidebar fields={{date:"2020-07-01",time:"12:34:56",zone:"+08:00",longitude:121.47,latitude:31.23}} onFieldsChange={changed}/>);
  openEditor(); chooseSelectOption("月份", "11月"); closeEditor();
  fireEvent.click(screen.getByRole("button", {name:"修改地理位置"}));
  const picker = screen.getByRole("dialog", {name:"经纬度查找"});
  fireEvent.change(within(picker).getByLabelText("手输经度"), {target:{value:"-74"}});
  fireEvent.change(within(picker).getByLabelText("手输纬度"), {target:{value:"40.71"}});
  fireEvent.click(within(picker).getByRole("button", {name:"应用"}));
  fireEvent.click(within(picker).getByRole("button", {name:"确定"}));
  expect(changed).toHaveBeenCalledTimes(1);
  expect(changed).toHaveBeenCalledWith(expect.objectContaining({date:"2020-11-01",time:"12:34:56",zone:"-05:00"}));
});

it("retains directional coordinate notation when opening the shared place picker", () => {
  render(<VedicSettingsSidebar fields={{date:"2020-07-01",time:"12:34:56",zone:"-05:00",longitude:"74w00",latitude:"40n30"}} onFieldsChange={vi.fn()}/>);
  fireEvent.click(screen.getByRole("button", {name:"修改地理位置"}));
  const picker=screen.getByRole("dialog", {name:"经纬度查找"});
  expect(within(picker).getByLabelText("手输经度")).toHaveValue("-74");
  expect(within(picker).getByLabelText("手输纬度")).toHaveValue("40.5");
});
