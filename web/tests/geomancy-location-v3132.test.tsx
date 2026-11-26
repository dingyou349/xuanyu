import React from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CityPickerModal } from "../src/components/CityPickerModal";
import { chooseSelectValue } from "./helpers/select";

vi.mock("../src/direction/ReturnLocationMap", () => ({ ReturnLocationMap: () => <div>地图占位</div> }));
afterEach(cleanup);

describe("地占地点选择", () => {
  it("按所选日期返回地点的夏令时偏移并允许明确手选", () => {
    const confirm=vi.fn();
    render(<CityPickerModal staged isOpen initialCityName="杭州" initialLatitude={30} initialLongitude={120}
      initialZone="+08:00" applySelectedZone timeZoneDate="2026-07-01" onCancel={()=>{}} onConfirm={confirm} />);
    fireEvent.click(screen.getByRole("option", {name:/伦敦/}));
    const zone=screen.getByRole("combobox",{name:"地点时区"});
    expect(zone).toHaveAttribute("data-value","+01:00");
    chooseSelectValue("地点时区","-05:00");
    fireEvent.click(screen.getByRole("button",{name:"确定"}));
    expect(confirm).toHaveBeenCalledWith(expect.objectContaining({city:"伦敦",zone:"-05:00"}));
  });

  it("缺少初始坐标时不会虚构地点；手输坐标必须完整且在范围内", () => {
    const confirm=vi.fn();
    render(<CityPickerModal staged isOpen applySelectedZone timeZoneDate="2026-07-01"
      initialZone="+08:00" onCancel={()=>{}} onConfirm={confirm} />);
    const submit=screen.getByRole("button",{name:"确定"});
    expect(screen.getByText("尚未选择地点")).toBeInTheDocument();
    expect(submit).toBeDisabled();
    fireEvent.click(screen.getByRole("button",{name:"应用"}));
    expect(screen.getByRole("alert")).toHaveTextContent("经纬度");
    fireEvent.change(screen.getByLabelText("手输纬度"),{target:{value:"91"}});
    fireEvent.change(screen.getByLabelText("手输经度"),{target:{value:"181"}});
    fireEvent.click(screen.getByRole("button",{name:"应用"}));
    expect(submit).toBeDisabled();
    fireEvent.change(screen.getByLabelText("手输纬度"),{target:{value:"0"}});
    fireEvent.change(screen.getByLabelText("手输经度"),{target:{value:"0"}});
    fireEvent.click(screen.getByRole("button",{name:"应用"}));
    expect(submit).toBeEnabled();
    fireEvent.click(submit);
    expect(confirm).toHaveBeenCalledWith(expect.objectContaining({latitude:0,longitude:0}));
  });

  it("赤道坐标作为有效初始地点，并按选定日期使用自动时区", () => {
    const confirm=vi.fn();
    render(<CityPickerModal staged isOpen initialCityName="赤道" initialLatitude={0} initialLongitude={78}
      initialZone="+08:00" applySelectedZone timeZoneDate="1990-01-01" onCancel={()=>{}} onConfirm={confirm} />);
    expect(screen.getByLabelText("手输纬度")).toHaveValue("0");
    fireEvent.click(screen.getByRole("option",{name:/伦敦/}));
    fireEvent.click(screen.getByRole("button",{name:"确定"}));
    expect(confirm).toHaveBeenCalledWith(expect.objectContaining({city:"伦敦",zone:"+00:00"}));
  });
});
