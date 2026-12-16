import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { BaZiSettingsSidebar, DEFAULT_BAZI_OPT } from "../src/renderers/bazi/BaZiSettingsSidebar";
import { QiMenSettingsSidebar } from "../src/renderers/qimen/QiMenSettingsSidebar";
import { VedicSettingsSidebar } from "../src/renderers/vedic/VedicSettingsSidebar";
import { ShuSuanBoard } from "../src/renderers/shusuan/ShuSuanBoard";

const instant = new Date("2026-01-01T00:15:42Z");
const fields = { date: "2000-01-01", time: "12:00:25", latitude: 30, longitude: 120, cityName: "测试地点" };

afterEach(() => { cleanup(); vi.useRealTimers(); });
function freezeClock() { vi.useFakeTimers(); vi.setSystemTime(instant); }

describe("3.13.2 此刻按命盘时区取民用时间", () => {
  it("八字使用所选西五区，连同跨年日期和时区一起重算", () => {
    freezeClock();
    const recalculate = vi.fn();
    render(<BaZiSettingsSidebar chartData={{params:{...fields,zone:"-05:00"}}} baziOpt={DEFAULT_BAZI_OPT}
      onUpdateBaziOpt={vi.fn()} onRecalculate={recalculate}/>);
    fireEvent.click(screen.getByRole("button",{name:"此刻"}));
    expect(screen.getByLabelText("出生日期与时间")).toHaveTextContent("2025-12-31 19:15:42");
    expect(recalculate).toHaveBeenCalledTimes(1);
    expect(recalculate.mock.lastCall?.[0]).toMatchObject({date:"2025-12-31",time:"19:15:42",zone:"-05:00"});
  });

  it("奇门使用东五区半，保持秒数并将相同时刻传入计算", () => {
    freezeClock();
    const recalculate = vi.fn();
    render(<QiMenSettingsSidebar chartParams={{...fields,zone:"+05:30"}} onRecalculate={recalculate}/>);
    fireEvent.click(screen.getByRole("button",{name:"此刻"}));
    expect(recalculate).toHaveBeenCalledTimes(1);
    expect(recalculate.mock.lastCall?.[0]).toMatchObject({date:"2026-01-01",time:"05:45:42",zone:"+05:30"});
  });

  it("印占将面板时区的当前时刻传给宿主", () => {
    freezeClock();
    const change = vi.fn();
    render(<VedicSettingsSidebar fields={{...fields,zone:"-05:00"}} onFieldsChange={change}/>);
    fireEvent.click(screen.getByRole("button",{name:"此刻"}));
    expect(change).toHaveBeenCalledWith({date:"2025-12-31",time:"19:15:42"});
  });

  it("数算从实际命盘接收时区，确定时提交相同时间", () => {
    freezeClock();
    const recalculate = vi.fn();
    render(<ShuSuanBoard chart={{kind:"shusuan",params:{...fields,zone:"+05:30"},result:{}}} onRecalculate={recalculate}/>);
    fireEvent.click(screen.getByRole("button",{name:"此刻"}));
    expect(screen.getByRole("button",{name:"数算时间"})).toHaveTextContent("2026-01-01 05:45:42");
    fireEvent.click(screen.getByRole("button",{name:"确定"}));
    expect(recalculate.mock.lastCall?.[0]).toMatchObject({date:"2026-01-01",time:"05:45:42"});
  });

  it("奇门换盘后使用新时区，出错后也可重试", () => {
    freezeClock();
    const recalculate = vi.fn();
    const view = render(<QiMenSettingsSidebar chartParams={{...fields,zone:"+25:00"}} onRecalculate={recalculate}/>);
    fireEvent.click(screen.getByRole("button",{name:"此刻"}));
    expect(recalculate).not.toHaveBeenCalled();
    expect(screen.getByRole("alert")).toHaveTextContent(/时区/);
    view.rerender(<QiMenSettingsSidebar chartParams={{...fields,zone:"+00:00"}} onRecalculate={recalculate}/>);
    fireEvent.click(screen.getByRole("button",{name:"此刻"}));
    expect(recalculate.mock.lastCall?.[0]).toMatchObject({date:"2026-01-01",time:"00:15:42",zone:"+00:00"});
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("印占和数算遇到无效时区时保留原时刻", () => {
    freezeClock();
    const change = vi.fn();
    const vedic = render(<VedicSettingsSidebar fields={{...fields,zone:"+25:00"}} onFieldsChange={change}/>);
    fireEvent.click(screen.getByRole("button",{name:"此刻"}));
    expect(change).not.toHaveBeenCalled();
    expect(screen.getByRole("alert")).toHaveTextContent(/时区/);
    vedic.unmount();
    const recalculate = vi.fn();
    render(<ShuSuanBoard chart={{kind:"shusuan",params:{...fields,zone:"+25:00"},result:{}}} onRecalculate={recalculate}/>);
    fireEvent.click(screen.getByRole("button",{name:"此刻"}));
    expect(screen.getByRole("button",{name:"数算时间"})).toHaveTextContent("2000-01-01 12:00:25");
    expect(recalculate).not.toHaveBeenCalled();
    expect(screen.getByRole("alert")).toHaveTextContent(/时区/);
  });

  it("旧盘没有时区时按参考端默认东八区计算", () => {
    freezeClock();
    const change = vi.fn();
    render(<VedicSettingsSidebar fields={fields} onFieldsChange={change}/>);
    fireEvent.click(screen.getByRole("button",{name:"此刻"}));
    expect(change).toHaveBeenCalledWith({date:"2026-01-01",time:"08:15:42"});
  });

  it("无效时区不借用电脑时区起盘，并提示原因", () => {
    freezeClock();
    const recalculate = vi.fn();
    render(<BaZiSettingsSidebar chartData={{params:{...fields,zone:"+25:00"}}} baziOpt={DEFAULT_BAZI_OPT}
      onUpdateBaziOpt={vi.fn()} onRecalculate={recalculate}/>);
    fireEvent.click(screen.getByRole("button",{name:"此刻"}));
    expect(recalculate).not.toHaveBeenCalled();
    expect(screen.getByRole("alert")).toHaveTextContent(/时区/);
    expect(screen.getByLabelText("出生日期与时间")).toHaveTextContent("2000-01-01 12:00:25");
  });
});
