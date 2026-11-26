import React, { createRef } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import PlanetariumBabylon from "../src/planetarium/PlanetariumBabylon";
import { DateTime } from "../src/planetarium/dateTime";
import {chooseSelectOption,chooseSelectValue,openSelect} from "./helpers/select";

vi.mock("../src/planetarium/PlanetariumRenderer", () => ({
  default: class {}, asterismColor: vi.fn(), toSkyVector: vi.fn(), toSkyVectorInto: vi.fn(),
}));

afterEach(() => { cleanup(); vi.restoreAllMocks(); });

function mountAt(time: DateTime) {
  const prototype = PlanetariumBabylon.prototype as unknown as {
    componentDidMount: () => void;
    requestState: (options: unknown) => void;
  };
  vi.spyOn(prototype, "componentDidMount").mockImplementation(() => {});
  const request = vi.spyOn(prototype, "requestState").mockImplementation(() => {});
  const ref = createRef<PlanetariumBabylon>();
  render(<PlanetariumBabylon ref={ref} fields={{time: {value: time}, zone: {value: time.zone}}} />);
  return { ref, request };
}

describe("天文馆时间编辑", () => {
  it("使用共享观测浮层，白昼和民用晨昏下提高底色密度", () => {
    const { ref } = mountAt(new DateTime({year:2024,month:6,date:1,hour:12,zone:"+08:00"}));
    const readout = screen.getByText("JD").parentElement;
    expect(readout).toHaveAttribute("data-canvas-glass", "dense");
    for (const [mode, material] of [["night", "standard"], ["day", "dense"], ["civilTwilight", "dense"]]) {
      act(() => ref.current!.setState({ data: { sky: { mode } } }));
      expect(readout).toHaveAttribute("data-canvas-glass", material);
    }
  });

  it("四分钟步进立即更新观测钟面，确定立即提交完整天空请求并恢复焦点", async () => {
    const {ref,request} = mountAt(new DateTime({year:1999,month:12,date:31,hour:23,minute:59,second:59,zone:"+05:30"}));
    const trigger=screen.getByRole("button",{name:/^修改观测时间/});
    trigger.focus(); fireEvent.click(trigger);
    const dialog=await screen.findByRole("dialog",{name:"调整观测时间"});
    await waitFor(()=>expect(dialog.contains(document.activeElement)).toBe(true));
    expect(within(dialog).getByRole("combobox",{name:"时区"})).toHaveTextContent("+05:30");
    openSelect("观测时间步长");
    expect(screen.getAllByRole("option").map(option=>option.getAttribute("data-value"))).toEqual(["1y","1mo","1d","1h","4m"]);
    fireEvent.keyDown(screen.getByRole("combobox",{name:"观测时间步长"}),{key:"Escape"});
    fireEvent.click(within(dialog).getByRole("button",{name:"观测时间向后"}));
    expect(ref.current!.state.time.format("YYYY-MM-DD HH:mm:ss")).toBe("2000-01-01 00:03:59");
    expect(request).not.toHaveBeenCalled();
    fireEvent.click(within(dialog).getByRole("button",{name:"确定"}));
    expect(request).toHaveBeenCalledWith(expect.objectContaining({requestKind:"full",reason:"time-edit"}));
    await waitFor(()=>expect(screen.queryByRole("dialog",{name:"调整观测时间"})).not.toBeInTheDocument());
    expect(trigger).toHaveFocus();
  });

  it("编辑字段及完整时区即时更新钟面，确定前采用去抖，Esc 关闭并恢复焦点", async () => {
    const {ref,request}=mountAt(new DateTime({year:2024,month:12,date:31,hour:12,zone:"+08:00"}));
    const trigger=screen.getByRole("button",{name:/^修改观测时间/});
    trigger.focus(); fireEvent.click(trigger);
    const dialog=await screen.findByRole("dialog",{name:"调整观测时间"});
    chooseSelectOption("月份","3月");chooseSelectOption("日期","5");
    chooseSelectOption("小时","8点");chooseSelectOption("分钟","6分");chooseSelectOption("秒","4秒");chooseSelectOption("时区","+05:30");
    expect(ref.current!.state.time.format("YYYY-MM-DD HH:mm:ss")).toBe("2024-03-05 08:06:04");
    expect(ref.current!.state.time.zone).toBe("+05:30");
    expect(request).not.toHaveBeenCalled();
    fireEvent.keyDown(document.activeElement!,{key:"Escape"});
    await waitFor(()=>expect(screen.queryByRole("dialog",{name:"调整观测时间"})).not.toBeInTheDocument());
    expect(trigger).toHaveFocus();
  });

  it("年步进跨越公元纪年时没有零年", async () => {
    const {ref}=mountAt(new DateTime({ad:-1,year:1,month:12,date:15,hour:12,zone:"+08:00"}));
    fireEvent.click(screen.getByRole("button",{name:/^修改观测时间/}));
    const dialog=await screen.findByRole("dialog",{name:"调整观测时间"});
    chooseSelectValue("观测时间步长","1y");
    fireEvent.click(within(dialog).getByRole("button",{name:"观测时间向后"}));
    expect(ref.current!.state.time.ad).toBe(1);expect(ref.current!.state.time.year).toBe(1);
    fireEvent.click(within(dialog).getByRole("button",{name:"观测时间向前"}));
    expect(ref.current!.state.time.ad).toBe(-1);expect(ref.current!.state.time.year).toBe(1);
  });

  it("步进不会越过天文馆支持的年份范围", async () => {
    const {ref,request}=mountAt(new DateTime({year:16799,month:1,date:1,hour:12,zone:"+08:00"}));
    fireEvent.click(screen.getByRole("button",{name:/^修改观测时间/}));
    const dialog=await screen.findByRole("dialog",{name:"调整观测时间"});
    chooseSelectValue("观测时间步长","1y");
    fireEvent.click(within(dialog).getByRole("button",{name:"观测时间向后"}));
    expect(ref.current!.state.time.year).toBe(16799);
    expect(within(dialog).getByRole("alert")).toHaveTextContent("年份超出范围");
    expect(request).not.toHaveBeenCalled();
  });
});
