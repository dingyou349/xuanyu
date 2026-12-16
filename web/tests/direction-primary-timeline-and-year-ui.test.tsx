import React, { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import {
  AstroPrimaryEventTimeline, ORIGINAL_PRIMARY_TIMELINE_DEBOUNCE_MS,
  originalNearestPrimaryRowIndex, originalPrimaryBirthMs, originalPrimaryRowAge,
} from "../src/direction/AstroPrimaryEventTimeline";
import {
  TL_ZOOM_MAX, TL_ZOOM_MIN, chipModeOf, clampZoom, estSegsWidth, fitPxPerYear,
  layoutPrimaryTimeline, niceTickStep, packLanes, rowGlyphSegs,
} from "../src/direction/astroPrimaryTimelineLayout";
import { PdPaginationBar } from "../src/direction/components/PdPaginationBar";
import { PdYearsInput } from "../src/direction/components/PdYearsInput";
import { readOriginalPdSettings } from "../src/direction/pdOriginalSettings";
import type { PdEventRow, PdQueryParams } from "../src/direction/primaryDirectionEngine";
import { chooseSelectValue } from "./helpers/select";

const TL_PARAMS: PdQueryParams = { date: "2000/01/01", time: "00:00:00", birth: "2000/01/01 00:00:00", zone: "+08:00", lat: 31.2, lon: 121.48, pdYears: 100 };
afterEach(() => { vi.useRealTimers(); });

describe("direction-primary-lifecycle-timeline-original-oracle", () => {
  const params: PdQueryParams = { ...TL_PARAMS, lon: 121.4 };
  const rows = [
    { seq: 1, date: "2010/01/01 00:00:00", degree: 12.5, isConverse: false, promittorId: "N_Sun_0", significatorId: "N_Moon_0" },
    { seq: 2, date: "2015/07/01 00:00:00", degree: -8, isConverse: true, promittorId: "D_Mars_60", significatorId: "N_MC_0" },
    { seq: 3, date: "unparseable", degree: 28, isConverse: false, promittorId: "N_Venus_0", significatorId: "N_Asc_0" },
    { seq: 4, date: "2023/01/01 00:00:00", degree: 17, isConverse: false, promittorId: "N_Mercury_0", significatorId: "N_Sun_0" },
  ] as PdEventRow[];
  const close = (a: number, b: number) => expect(a).toBeCloseTo(b, 8);

  it(" rowAgeYears 365.2425日/年与真实日期执行金标一致", () => {
    const birth = originalPrimaryBirthMs(params); expect(birth).toBe(946656000000);
    [10.001574296529018, 15.496553659554953, 28, 23.00115676571045].forEach((g, i) => close(originalPrimaryRowAge(rows[i], birth), g));
    expect(originalPrimaryRowAge({ date: "1998-01-01", degree: -9 }, birth)).toBe(9);
  });

  it(" nearestRowIndexByAge: 真实表行索引、非法/空数组与相等距离选择第一条", () => {
    const birth = originalPrimaryBirthMs(params);
    [0, 10, 12.8, 20, 27.9, 99, NaN].forEach((age, i) => expect(originalNearestPrimaryRowIndex(rows, age, birth)).toBe([0, 0, 1, 3, 2, 2, -1][i]));
    expect(originalNearestPrimaryRowIndex([{ date: "bad", degree: 10 }, { date: "bad", degree: 12 }], 11, NaN)).toBe(0);
    expect(originalNearestPrimaryRowIndex([], 11, birth)).toBe(-1);
  });

  it("年龄轴仅渲染已计算事件，不插值合成新应期", () => {
    render(<AstroPrimaryEventTimeline rows={rows} params={params} axisYears={100} onSelect={vi.fn()} />);
    expect(screen.getByRole("region", { name: "主限真实事件生命时间轴" })).toBeTruthy();
    expect(screen.getByText(/4 条已计算事件/)).toBeTruthy();
    expect((screen.getByLabelText("主限真实事件年龄定位") as HTMLInputElement).max).toBe("100");
    expect(screen.getByLabelText("主限时间轴最近真实事件").textContent).toContain("N_Sun_0");
  });

  it("键盘改变年龄草稿后仍按原来的延迟提交真实事件", () => {
    vi.useFakeTimers(); const select = vi.fn();
    render(<AstroPrimaryEventTimeline rows={rows} params={params} axisYears={100} onSelect={select} />);
    const slider = screen.getByRole("slider", { name: "主限真实事件年龄定位" });
    fireEvent.keyDown(slider, { key: "End" }); expect(slider).toHaveValue("100"); expect(select).not.toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(ORIGINAL_PRIMARY_TIMELINE_DEBOUNCE_MS));
    expect(select).toHaveBeenCalledTimes(1); expect(select.mock.calls[0][0].seq).toBe(3);
  });

  it("拖动年龄后300ms才选最近原始事件，连续拖动只触发最后一条", () => {
    vi.useFakeTimers(); const select = vi.fn();
    render(<AstroPrimaryEventTimeline rows={rows} params={params} axisYears={100} onSelect={select} />);
    const slider = screen.getByLabelText("主限真实事件年龄定位");
    fireEvent.change(slider, { target: { value: "15" } }); act(() => vi.advanceTimersByTime(200)); expect(select).not.toHaveBeenCalled();
    fireEvent.change(slider, { target: { value: "22.9" } }); act(() => vi.advanceTimersByTime(ORIGINAL_PRIMARY_TIMELINE_DEBOUNCE_MS - 1)); expect(select).not.toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(1)); expect(select).toHaveBeenCalledTimes(1); expect(select.mock.calls[0][0].seq).toBe(4);
  });

  it("上下事件按真实日期年龄排序，反向弧同样显示在生命时间轴", () => {
    const select = vi.fn();
    render(<AstroPrimaryEventTimeline rows={rows} params={params} axisYears={100} selectedSeq={2} onSelect={select} />);
    expect(screen.getByLabelText("主限时间轴最近真实事件").textContent).toContain("逆向");
    fireEvent.click(screen.getByRole("button", { name: "下一实际事件" })); expect(select.mock.calls[0][0].seq).toBe(4);
    fireEvent.click(screen.getByRole("button", { name: "上一实际事件" })); expect(select.mock.calls[1][0].seq).toBe(1);
  });

  it("参数脏态、计算中、无年表均禁用时间轴，不提交伪选中", () => {
    const select = vi.fn();
    const { rerender } = render(<AstroPrimaryEventTimeline rows={rows} params={params} axisYears={100} disabled onSelect={select} />);
    expect((screen.getByLabelText("主限真实事件年龄定位") as HTMLInputElement).disabled).toBe(true); expect(screen.getByText(/参数已变化或正在计算/)).toBeTruthy();
    rerender(<AstroPrimaryEventTimeline rows={[]} params={params} axisYears={100} onSelect={select} />);
    expect((screen.getByLabelText("主限真实事件年龄定位") as HTMLInputElement).disabled).toBe(true); expect(screen.getByText(/尚无可定位的真实主限事件/)).toBeTruthy();
    expect(select).not.toHaveBeenCalled();
  });

  it("卸载和年表源参数更换时取消未提交的300ms事件选择", () => {
    vi.useFakeTimers(); const select = vi.fn();
    const view = render(<AstroPrimaryEventTimeline rows={rows} params={params} axisYears={100} onSelect={select} />);
    fireEvent.change(screen.getByLabelText("主限真实事件年龄定位"), { target: { value: "17" } });
    view.rerender(<AstroPrimaryEventTimeline rows={rows.slice(1)} params={{ ...params, date: "2001/01/01" }} axisYears={100} onSelect={select} />);
    act(() => vi.advanceTimersByTime(350)); expect(select).not.toHaveBeenCalled();
    view.unmount();
  });
});

describe("direction-primary-pagination-v312", () => {
  function Harness({ total = 680 }: { total?: number }) {
    const [page, setPage] = useState(1), [size, setSize] = useState(50), pages = Math.max(1, Math.ceil(total / size));
    return <><output data-testid="page">{page}</output><PdPaginationBar total={total} currentPage={Math.min(page, pages)} totalPages={pages} setPage={setPage} pageSize={size} setPageSize={setSize} /></>;
  }
  const pages = () => within(document.querySelector(".desktop-page-numbers") as HTMLElement).getAllByRole("button").map(b => b.textContent);

  it("首末页始终可达，省略号可前后跳五页，末尾不出现重复页码", () => {
    render(<Harness />); expect(pages()).toEqual(["1", "2", "3", "4", "5", "•••", "14"]);
    fireEvent.click(screen.getByRole("button", { name: "第14页" })); expect(screen.getByTestId("page").textContent).toBe("14"); expect(pages()).toEqual(["1", "•••", "10", "11", "12", "13", "14"]);
    fireEvent.click(screen.getByRole("button", { name: "向前5页" })); expect(screen.getByTestId("page").textContent).toBe("9"); expect(pages()).toEqual(["1", "•••", "7", "8", "9", "10", "11", "•••", "14"]);
    fireEvent.click(screen.getByRole("button", { name: "向后5页" })); expect(screen.getByTestId("page").textContent).toBe("14");
    fireEvent.click(screen.getByRole("button", { name: "第1页" })); expect(screen.getByTestId("page").textContent).toBe("1");
  });

  it("改变每页条数保留当前页，仅当新页数不足时收敛到末页", () => {
    render(<Harness />); fireEvent.click(screen.getByRole("button", { name: "第2页" }));
    expect(screen.getByRole("combobox", { name: "每页显示条数" })).toHaveAttribute("data-slot", "select-trigger");
    chooseSelectValue("每页显示条数", "20"); expect(screen.getByTestId("page").textContent).toBe("2");
    fireEvent.click(screen.getByRole("button", { name: "第34页" }));
    chooseSelectValue("每页显示条数", "100"); expect(screen.getByTestId("page").textContent).toBe("7"); expect(pages()).toEqual(["1", "2", "3", "4", "5", "6", "7"]);
  });
});

describe("direction-primary-timeline-g4-original-golden", () => {
  const row = (seq: number, age: number, conv = false): PdEventRow => ({
    seq, degree: conv ? -age : age, date: "bad", isConverse: conv,
    promittorId: seq % 2 ? "D_Mars_120" : "N_Sun_0", significatorId: seq % 3 ? "N_Moon_0" : "N_MC_0",
  } as PdEventRow);

  it("缩放限制和自适应宽度逐数匹配Windows真实源码输出", () => {
    expect(TL_ZOOM_MIN).toBe(2); expect(TL_ZOOM_MAX).toBe(4000);
    expect([0, 2, 4000, 4001, Number.NaN, 35.5].map(clampZoom)).toEqual([2, 2, 4000, 4000, 2, 35.5]);
    expect([[1000, 100], [0, 100], [120, 360], [280, 0]].map(v => fitPxPerYear(v[0], v[1]))).toEqual([10, 0.8, 0.8, 280]);
  });

  it("刻度1/2/5/10/20/50/100同样随像素密度调整", () => {
    expect([1, 2, 5, 7, 10, 25, 50, 100].map(v => niceTickStep(v))).toEqual([50, 50, 10, 10, 5, 2, 1, 1]);
  });

  it("LOD以较拥挤的一个泳道事件密度决定，而非仅看放大倍率", () => {
    expect([[6.9, 100, 100], [7, 100, 1], [17, 100, 681], [400, 100, 681], [120, 100, 681], [25, 100, 200]].map(v => chipModeOf(v[0], v[1], v[2])))
      .toEqual([false, true, false, true, true, false]);
  });

  it("三车道packLanes：四事件撞车第四降小点、不堵住后来事件", () => {
    expect(packLanes([{ id: "a", x: 10, w: 18 }, { id: "b", x: 10, w: 18 }, { id: "c", x: 10, w: 18 }, { id: "over", x: 10, w: 18 }, { id: "after", x: 40, w: 10 }], 3, 3).map(e => [e.id, e.lane, e.overflow]))
      .toEqual([["a", 0, false], ["b", 1, false], ["c", 2, false], ["over", 0, true], ["after", 0, false]]);
    expect(packLanes([{ id: "right", x: 40, w: 10 }, { id: "left", x: 0, w: 10 }], 3, 3).map(e => e.id)).toEqual(["left", "right"]);
  });

  it("ywastrochartASCII槽位而非Unicode符号：行星相位、映点和宫头", () => {
    const rows = [{ promittorId: "D_Mars_120", significatorId: "N_Sun_0" }, { promittorId: "A_Moon_0", significatorId: "N_MC_0" }, { promittorId: "FS_Aldebaran_0", significatorId: "HC_Cusp3_0" }];
    expect(rows.map(rowGlyphSegs)).toEqual([
      [{ t: "E", astro: true }, { t: "S", astro: true }, { t: "→", astro: false }, { t: "A", astro: true }],
      [{ t: "B", astro: true }, { t: "映", astro: false }, { t: "→", astro: false }, { t: "1", astro: true }],
      [{ t: "★Aldebaran", astro: false }, { t: "→", astro: false }, { t: "3宫头", astro: false }],
    ]);
    expect(estSegsWidth(rows[0] && rowGlyphSegs(rows[0]), 12.5, 14)).toBe(54);
    expect(estSegsWidth([{ t: "A", astro: true }, { t: "→", astro: false }, { t: "G", astro: true }], 12.5, 14)).toBe(45);
  });

  it("全局布局分顺逆两条独立泳道，每条三车道，拥挤局部小点兜底", () => {
    const dense = [row(1, 10), row(2, 10), row(3, 10), row(4, 10), row(5, 10, true), row(6, 10, true), row(7, 10, true), row(8, 10, true), row(9, 20)];
    const layout = layoutPrimaryTimeline(dense, NaN, 100, 1000, originalPrimaryRowAge), d = layout.events.filter(e => !e.conv), c = layout.events.filter(e => e.conv);
    expect(layout.chipMode).toBe(true); expect(d.length).toBe(5); expect(c.length).toBe(4);
    expect(d.some(e => e.overflow)).toBe(true); expect(c.some(e => e.overflow)).toBe(true);
    expect(new Set(d.map(e => e.lane)).size).toBe(3); expect(new Set(c.map(e => e.lane)).size).toBe(3);
    expect(Math.max(...d.map(e => e.y))).toBeLessThan(Math.min(...c.map(e => e.y)));
  });

  it("缩至点档时星体重要度分级、拥挤行也保留可点选数据", () => {
    const many = [row(1, 10), row(2, 10), row(3, 10, true), row(4, 10, true), row(5, 13)];
    const layout = layoutPrimaryTimeline(many, NaN, 100, 3, originalPrimaryRowAge);
    expect(layout.chipMode).toBe(false); expect(layout.events).toHaveLength(many.length);
    expect(layout.events.filter(e => e.conv).length).toBe(2); expect(layout.events.every(e => e.r > 0 && e.lane >= 0 && e.lane < 3)).toBe(true);
  });

  it("完整时间轴有双泳道G4和缩放适配控件，点事件仍回传真实row", () => {
    const select = vi.fn(), rows = [row(1, 10), row(2, 20, true), row(3, 30)];
    render(<AstroPrimaryEventTimeline rows={rows} params={TL_PARAMS} axisYears={100} selectedSeq={2} onSelect={select} />);
    expect(screen.getByLabelText("主限G4双泳道生命时间轴")).toBeTruthy(); expect(screen.getByRole("img", { name: "主限顺逆双泳道三车道" })).toBeTruthy();
    expect(screen.getByLabelText("主限时间轴缩放每年像素")).toBeTruthy(); expect(screen.getByRole("button", { name: "适配" })).toBeTruthy();
    const svg = screen.getByRole("img", { name: "主限顺逆双泳道三车道" });
    expect(svg.querySelectorAll("[data-event-lane=direct]")).toHaveLength(2); expect(svg.querySelectorAll("[data-event-lane=converse]")).toHaveLength(1);
    expect(svg.querySelector('[data-seq="2"]')?.getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(svg.querySelector('[data-seq="3"]')!); expect(select).toHaveBeenCalledTimes(1); expect(select.mock.calls[0][0]).toBe(rows[2]);
  });

  it("密集真实章触发LOD切换且保存缩放，空表不制造点位", () => {
    const select = vi.fn(), rows = [row(1, 10), row(2, 20, true), row(3, 30)];
    const view = render(<AstroPrimaryEventTimeline rows={rows} params={TL_PARAMS} axisYears={100} onSelect={select} />);
    const slider = screen.getByLabelText("主限时间轴缩放每年像素");
    fireEvent.change(slider, { target: { value: "200" } }); expect(localStorage.getItem("horosa.pdsphere.tlZoom")).toBe("200");
    expect(Number.isFinite(screen.getByLabelText("主限时间轴横向滚动视口").scrollLeft)).toBe(true); expect(screen.getByText("事件章")).toBeTruthy();
    fireEvent.change(slider, { target: { value: "2" } }); expect(screen.getByText("密度色点")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "适配" })); expect(localStorage.getItem("horosa.pdsphere.tlZoom")).toBe("");
    view.rerender(<AstroPrimaryEventTimeline rows={[]} params={TL_PARAMS} axisYears={100} onSelect={select} />);
    expect(screen.getByRole("img", { name: "主限顺逆双泳道三车道" }).querySelectorAll("[data-seq]")).toHaveLength(0); expect(select).not.toHaveBeenCalled();
  });

  it("轴拖动期间只高亮预览，松开300ms后才定案，不会拉盘反复计算", () => {
    vi.useFakeTimers(); const select = vi.fn(), rows = [row(1, 10), row(2, 20, true), row(3, 30)];
    render(<AstroPrimaryEventTimeline rows={rows} params={TL_PARAMS} axisYears={100} onSelect={select} />);
    const svg = screen.getByRole("img", { name: "主限顺逆双泳道三车道" });
    fireEvent.pointerDown(svg, { pointerId: 1, clientX: 84 }); fireEvent.pointerMove(svg, { pointerId: 1, clientX: 148 });
    act(() => vi.advanceTimersByTime(500)); expect(select).not.toHaveBeenCalled();
    fireEvent.pointerUp(svg, { pointerId: 1, clientX: 148 }); act(() => vi.advanceTimersByTime(299)); expect(select).not.toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(1)); expect(select).toHaveBeenCalledTimes(1); expect(rows).toContain(select.mock.calls[0][0]);
  });

  it("缩放仅改变显示密度，普通滚轮横移及Ctrl滚轮缩放不重排年表源", () => {
    const rows = [row(1, 10), row(2, 20, true), row(3, 30)], select = vi.fn();
    render(<AstroPrimaryEventTimeline rows={rows} params={TL_PARAMS} axisYears={100} onSelect={select} />);
    const scroll = screen.getByLabelText("主限时间轴横向滚动视口");
    fireEvent.wheel(scroll, { deltaY: 50 }); expect(scroll.scrollLeft).toBe(50);
    const ppy = screen.getByLabelText("主限时间轴缩放密度").textContent;
    fireEvent.wheel(scroll, { ctrlKey: true, deltaY: -100, clientX: 110 });
    expect(screen.getByLabelText("主限时间轴缩放密度").textContent).not.toBe(ppy);
    expect(localStorage.getItem("horosa.pdsphere.tlZoom")).not.toBeNull(); expect(select).not.toHaveBeenCalled();
  });
});

describe("direction-primary-year-input-v313", () => {
  it("清空主限年数时立即回显 1，继续输入并提交显示值", () => {
    const dirty = vi.fn();
    function Form() { const [years, setYears] = useState(100); return <><PdYearsInput label="主限年数" value={years} onChange={setYears} onDirty={dirty} /><output>{years}</output></>; }
    render(<Form />); const input = screen.getByLabelText("主限年数") as HTMLInputElement;
    fireEvent.focus(input); fireEvent.change(input, { target: { value: "" } });
    expect(input.value).toBe("1"); expect(screen.getByText("1", { selector: "output" })).toBeTruthy();
    fireEvent.change(input, { target: { value: "13" } }); expect(input.value).toBe("13"); expect(screen.getByText("13", { selector: "output" })).toBeTruthy();
    expect(dirty).toHaveBeenCalledTimes(2);
  });

  it.each([[12.4, 12], [12.5, 13], [0, 1], [3001, 3000]])("恢复保存的年数 %s 时按参考端取整并限制为 %s", (value, expected) => {
    expect(readOriginalPdSettings({ params: { pdYears: value } }, {}).pdYears).toBe(expected);
  });
});

describe("direction-primary-year-keyboard-v313", () => {
  function renderYears(initial = 100) {
    function Form() { const [years, setYears] = useState(initial); return <><PdYearsInput label="年数" value={years} onChange={setYears} onDirty={() => {}} /><output aria-label="实际年数">{years}</output></>; }
    render(<Form />); return { input: screen.getByLabelText("年数") as HTMLInputElement, actual: screen.getByLabelText("实际年数") };
  }

  it("输入小数时保留参考端的编辑草稿，失焦后显示实际整数", () => {
    const { input, actual } = renderYears();
    fireEvent.focus(input); fireEvent.change(input, { target: { value: "12" } }); fireEvent.change(input, { target: { value: "12.4" } });
    expect(input.value).toBe("12.4"); expect(actual.textContent).toBe("12"); fireEvent.blur(input); expect(input.value).toBe("12");
  });

  it("保留有意义的前导零，失焦时按年数归一", () => {
    const { input, actual } = renderYears(); fireEvent.focus(input);
    for (const value of ["0", "00", "001", "0012"]) { fireEvent.change(input, { target: { value } }); expect(input.value).toBe(value); }
    expect(actual.textContent).toBe("12"); fireEvent.blur(input); expect(input.value).toBe("12");
  });

  it("删除至空时按参考端是否改变了计算值保留或归一草稿", () => {
    const { input, actual } = renderYears(); fireEvent.focus(input);
    fireEvent.change(input, { target: { value: "" } }); expect(input.value).toBe("1");
    fireEvent.change(input, { target: { value: "13" } }); fireEvent.change(input, { target: { value: "1" } }); fireEvent.change(input, { target: { value: "" } });
    expect(input.value).toBe(""); expect(actual.textContent).toBe("1");
    fireEvent.change(input, { target: { value: "3" } }); expect(input.value).toBe("3"); expect(actual.textContent).toBe("3");
    fireEvent.blur(input); expect(input.value).toBe("3");
  });

  it("越界草稿编辑时不更改计算值，失焦后限制到范围", () => {
    const { input, actual } = renderYears(); fireEvent.focus(input);
    fireEvent.change(input, { target: { value: "0" } }); expect(input.value).toBe("0"); expect(actual.textContent).toBe("100");
    fireEvent.blur(input); expect(input.value).toBe("1"); expect(actual.textContent).toBe("1");
    fireEvent.focus(input); fireEvent.change(input, { target: { value: "3001" } }); expect(input.value).toBe("3001"); expect(actual.textContent).toBe("1");
    fireEvent.blur(input); expect(input.value).toBe("3000"); expect(actual.textContent).toBe("3000");
  });

  it("按回车时结束小数草稿并保持计算值", () => {
    const { input, actual } = renderYears(); fireEvent.focus(input);
    fireEvent.change(input, { target: { value: "12" } }); fireEvent.change(input, { target: { value: "12.4" } }); fireEvent.keyDown(input, { key: "Enter", code: "Enter" });
    expect(input.value).toBe("12"); expect(actual.textContent).toBe("12");
  });

  it("越界草稿中按方向键以最后有效年数递增或递减", () => {
    const { input, actual } = renderYears(); fireEvent.focus(input);
    fireEvent.change(input, { target: { value: "0" } }); fireEvent.keyDown(input, { key: "ArrowUp", code: "ArrowUp" }); expect(input.value).toBe("101"); expect(actual.textContent).toBe("101");
    fireEvent.change(input, { target: { value: "3001" } }); fireEvent.keyDown(input, { key: "ArrowDown", code: "ArrowDown" }); expect(input.value).toBe("100"); expect(actual.textContent).toBe("100");
  });

  it("鼠标箭头从最后有效年数步进，越界草稿不会改变步进基准", () => {
    const { input, actual } = renderYears(); fireEvent.focus(input);
    fireEvent.change(input, { target: { value: "0" } }); fireEvent.pointerDown(screen.getByRole("button", { name: "增加年数" }), { button: 0, pointerId: 1 }); fireEvent.pointerUp(screen.getByRole("button", { name: "增加年数" }), { button: 0, pointerId: 1 });
    expect(input.value).toBe("101"); expect(actual.textContent).toBe("101");
    fireEvent.change(input, { target: { value: "3001" } }); fireEvent.pointerDown(screen.getByRole("button", { name: "减少年数" }), { button: 0, pointerId: 1 }); fireEvent.pointerUp(screen.getByRole("button", { name: "减少年数" }), { button: 0, pointerId: 1 });
    expect(input.value).toBe("100"); expect(actual.textContent).toBe("100");
  });

  it("按 Shift 加方向键以十年步进，且输入法组合期间不处理方向键或回车", () => {
    const { input, actual } = renderYears(); fireEvent.focus(input);
    fireEvent.keyDown(input, { key: "ArrowUp", code: "ArrowUp", shiftKey: true }); expect(input.value).toBe("110"); expect(actual.textContent).toBe("110");
    fireEvent.keyDown(input, { key: "ArrowDown", code: "ArrowDown", shiftKey: true }); expect(input.value).toBe("100"); expect(actual.textContent).toBe("100");
    fireEvent.change(input, { target: { value: "12" } }); fireEvent.change(input, { target: { value: "12.4" } });
    fireEvent.keyDown(input, { key: "Enter", code: "Enter", isComposing: true }); expect(input.value).toBe("12.4");
    fireEvent.keyDown(input, { key: "ArrowUp", code: "ArrowUp", isComposing: true }); expect(input.value).toBe("12.4"); expect(actual.textContent).toBe("12");
  });

  it("长按步进键按参考端节奏重复，松开后停止", () => {
    vi.useFakeTimers();
    try {
      const { input, actual } = renderYears(), up = screen.getByRole("button", { name: "增加年数" });
      fireEvent.pointerDown(up, { button: 0, pointerId: 1 }); expect(input.value).toBe("101");
      act(() => vi.advanceTimersByTime(599)); expect(input.value).toBe("101");
      act(() => vi.advanceTimersByTime(1)); expect(input.value).toBe("102");
      act(() => vi.advanceTimersByTime(200)); expect(input.value).toBe("103");
      fireEvent.pointerUp(up, { button: 0, pointerId: 1 });
      act(() => vi.advanceTimersByTime(1000)); expect(input.value).toBe("103"); expect(actual.textContent).toBe("103");
    } finally { vi.useRealTimers(); }
  });

  it("耗时的重复步进结束后，再等待 200 毫秒才进入下一步", async () => {
    const fireTimes: number[] = [], realTimeout = window.setTimeout.bind(window), realInterval = window.setInterval.bind(window);
    let slowSteps = 0, thirdStep: () => void = () => {}, watchdog: number | undefined;
    const done = new Promise<void>(resolve => { thirdStep = resolve; });
    const wrap = (cb: TimerHandler, delay: number | undefined) => delay !== 200 || typeof cb !== "function" ? cb : () => { fireTimes.push(performance.now()); cb(); if (++slowSteps === 2) thirdStep(); };
    const timeouts = vi.spyOn(window, "setTimeout").mockImplementation(((fn: TimerHandler, delay?: number, ...args: unknown[]) => realTimeout(wrap(fn, delay), delay, ...args)) as typeof window.setTimeout);
    const intervals = vi.spyOn(window, "setInterval").mockImplementation(((fn: TimerHandler, delay?: number, ...args: unknown[]) => realInterval(wrap(fn, delay), delay, ...args)) as typeof window.setInterval);
    function Form() {
      const [years, setYears] = useState(100);
      return <PdYearsInput label="年数" value={years} onChange={next => { if (next === 103) { const u = performance.now() + 150; while (performance.now() < u) {} } setYears(next); }} onDirty={() => {}} />;
    }
    render(<Form />);
    const input = screen.getByLabelText("年数") as HTMLInputElement, up = screen.getByRole("button", { name: "增加年数" });
    fireEvent.pointerDown(up, { button: 0, pointerId: 1 });
    try { await act(async () => { await Promise.race([done, new Promise((_, reject) => { watchdog = realTimeout(() => reject(Error("step timed out")), 2500); })]); }); }
    finally { window.clearTimeout(watchdog); fireEvent.pointerUp(up, { button: 0, pointerId: 1 }); timeouts.mockRestore(); intervals.mockRestore(); }
    expect(input.value).toBe("104"); expect(fireTimes[1] - fireTimes[0]).toBeGreaterThanOrEqual(315);
  });
});
