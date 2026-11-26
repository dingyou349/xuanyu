import React from "react";
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import {
  buildShaoziPrefill,
  ShaoziNativePanel,
} from "../src/renderers/shusuan/ShaoziNativePanel";

/**
 * 邵子神数预填（P3 缺口 2）：
 *  - 四柱/性别/农历/闰月由 chart.params + 本地金标历法引擎预填；
 *  - 父龄/母龄无来源，保持空并标注需补录；元运无历法来源，保持手选；
 *  - 同一盘内用户手改不被预填覆盖；换盘时跟随新盘。
 */
const baseParams = { date: "2003-11-28", time: "16:30:25", gender: "male" };
const draw = (params: unknown, dateStr = "2003-11-28", timeStr = "16:30:25") =>
  render(
    <ShaoziNativePanel
      chart={{ params, result: {} }}
      dateStr={dateStr}
      timeStr={timeStr}
      gender="male"
    />,
  );
const inputValue = (label: string) => (screen.getByLabelText(label) as HTMLInputElement).value;

afterEach(cleanup);

describe("邵子神数 · 本地历法预填", () => {
  it("从 date/time/gender 预填四柱、农历月日与闰月；父龄/母龄留空并标注补录", () => {
    draw(baseParams);
    expect(inputValue("邵子年柱")).toBe("癸未");
    expect(inputValue("邵子月柱")).toBe("癸亥");
    expect(inputValue("邵子日柱")).toBe("乙巳");
    expect(inputValue("邵子时柱")).toBe("甲申");
    expect(inputValue("邵子农历月")).toBe("11");
    expect(inputValue("邵子农历日")).toBe("5");
    expect((screen.getByLabelText("邵子闰月") as HTMLSelectElement).value).toBe("no");
    expect((screen.getByLabelText("邵子性别") as HTMLSelectElement).value).toBe("男");
    expect(inputValue("邵子父龄")).toBe("");
    expect(inputValue("邵子母龄")).toBe("");
    const status = screen.getByLabelText("邵子入参状态");
    expect(status.textContent).toContain("父龄");
    expect(status.textContent).toContain("母龄");
    expect(status.textContent).toContain("需补录");
    // 元运无历法来源，保持未选
    expect((screen.getByLabelText("邵子元运") as HTMLSelectElement).value).toBe("");
  });

  it("chart.params 显式原版入参优先于本地推导（逐字段）", () => {
    const prefill = buildShaoziPrefill({
      ...baseParams,
      pillars: ["甲子", "乙丑", "丙寅", "丁卯"],
      lunarMonth: 7,
      lunarDay: 8,
      isLeapMonth: true,
      fatherAge: 31,
      motherAge: 29,
      yuan: "xia",
    }, "male");
    expect(prefill.inputs.pillars).toEqual(["甲子", "乙丑", "丙寅", "丁卯"]);
    expect(prefill.inputs.lunarMonth).toBe("7");
    expect(prefill.inputs.lunarDay).toBe("8");
    expect(prefill.inputs.isLeapMonth).toBe("yes");
    expect(prefill.inputs.fatherAge).toBe("31");
    expect(prefill.inputs.motherAge).toBe("29");
    expect(prefill.inputs.yuan).toBe("xia");
    expect(prefill.pillarsDerived).toBe(false);
    expect(prefill.lunarDerived).toBe(false);
  });

  it("同一盘内用户手改后，重渲染不被预填覆盖", () => {
    const { rerender } = draw(baseParams);
    fireEvent.change(screen.getByLabelText("邵子年柱"), { target: { value: "甲子" } });
    expect(inputValue("邵子年柱")).toBe("甲子");
    rerender(
      <ShaoziNativePanel
        chart={{ params: { ...baseParams }, result: {} }}
        dateStr="2003-11-28"
        timeStr="16:30:25"
        gender="male"
      />,
    );
    expect(inputValue("邵子年柱")).toBe("甲子");
  });

  it("换盘时跟随新盘重新预填", () => {
    const { rerender } = draw(baseParams);
    fireEvent.change(screen.getByLabelText("邵子年柱"), { target: { value: "甲子" } });
    fireEvent.change(screen.getByLabelText("邵子农历月"), { target: { value: "1" } });
    rerender(
      <ShaoziNativePanel
        chart={{ params: { date: "1985-06-20", time: "08:00:00", gender: "male" }, result: {} }}
        dateStr="1985-06-20"
        timeStr="08:00:00"
        gender="male"
      />,
    );
    expect(inputValue("邵子年柱")).toBe("乙丑");
    expect(inputValue("邵子月柱")).toBe("壬午");
    expect(inputValue("邵子日柱")).toBe("庚寅");
    expect(inputValue("邵子时柱")).toBe("庚辰");
    expect(inputValue("邵子农历月")).not.toBe("1");
  });

  it("缺时刻时不做伪推导：四柱留空并显式说明原因", () => {
    draw({ date: "2003-11-28", gender: "male" }, "2003-11-28", "");
    expect(inputValue("邵子年柱")).toBe("");
    expect(inputValue("邵子农历月")).toBe("");
    const status = screen.getByLabelText("邵子入参状态");
    expect(status.textContent).toContain("缺少出生日期或时刻");
    expect(status.textContent).toContain("未取数");
  });
});
