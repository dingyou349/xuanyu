import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { chooseSelectValue } from "./helpers/select";
import { CalendarAlmanacBoard } from "../src/renderers/calendar/CalendarAlmanacBoard";
import { RiziDayPanel } from "../src/renderers/calendar/RiziDayPanel";
import { LiuYaoBoard } from "../src/renderers/LiuYaoBoard";
import { LiuYaoGuaCiPanel } from "../src/renderers/liuyao/LiuYaoGuaCiPanel";
import { QimenCoreFamiliesPanel } from "../src/renderers/qimen/QimenCoreFamiliesPanel";
import { ZiWeiMobileCards } from "../src/renderers/ziwei/ZiWeiMobileCards";
import { ZiWeiPatternPanel } from "../src/renderers/ziwei/ZiWeiPatternPanel";
import { ZiWeiGridMatrix } from "../src/renderers/ziwei/ZiWeiGridMatrix";
import { ZiWeiSideDock } from "../src/renderers/ziwei/ZiWeiSideDock";

afterEach(() => { localStorage.clear(); vi.unstubAllGlobals(); });

describe("东方盘内容与表格操作", () => {
  it("奇门叠数时辰可从按钮选择，详情与选中状态同步", () => {
    render(<CalendarAlmanacBoard chart={{ kind: "calendar", params: { date: "2026-06-21" } }} />);
    fireEvent.click(screen.getByRole("tab", { name: "通书择日" }));
    chooseSelectValue("通书择日法", "qimen");
    const table = screen.getByRole("table", { name: "奇门叠数时辰表" });
    const hours = within(table).getAllByRole("button");
    const next = hours[1];
    fireEvent.click(next);
    expect(next.getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByLabelText("奇门叠数时辰详解").textContent).toContain(next.textContent);
  });

  it("乌兔逐日表可从日期按钮切换并暴露所选日期", () => {
    render(<CalendarAlmanacBoard chart={{ kind: "calendar", params: { date: "2026-06-21" } }} />);
    fireEvent.click(screen.getByRole("tab", { name: "通书择日" }));
    chooseSelectValue("通书择日法", "wutu");
    const table = screen.getByRole("table", { name: "乌兔逐日值星" });
    const days = within(table).getAllByRole("button");
    const next = days.find(button => button.getAttribute("aria-pressed") !== "true")!;
    fireEvent.click(next);
    expect(next.getAttribute("aria-pressed")).toBe("true");
  });

  it("个性化吉日榜可以用日期按钮切换详情", async () => {
    render(<RiziDayPanel defaultYear={2026} defaultPersons={[{ id: "self", role: "self", date: "1990-05-18", time: "12:00:00", gender: 1 }]} />);
    const ranking = screen.getByTestId("rizi-ranking");
    const buttons = await waitFor(() => {
      const found = within(ranking).getAllByRole("button", { name: /选择吉日/ });
      expect(found.length).toBeGreaterThan(1);
      return found;
    }, { timeout: 10000 });
    fireEvent.click(buttons[1]);
    expect(buttons[1].getAttribute("aria-pressed")).toBe("true");
    const date = buttons[1].getAttribute("aria-label")?.replace(/^选择吉日 /, "");
    expect(date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(screen.getByTestId("rizi-detail")).toHaveTextContent(date!);
  });

  it("六爻爻行支持键盘并呈现选择状态", () => {
    const yaos = Array.from({ length: 6 }, (_, index) => ({ pos: index + 1, name: `${index + 1}爻`, yin: false }));
    render(<LiuYaoBoard yaos={yaos} />);
    const line = screen.getByRole("button", { name: /1爻/ });
    line.focus();
    fireEvent.keyDown(line, { key: "Enter" });
    expect(line.getAttribute("aria-pressed")).toBe("true");
  });

  it("紫微移动宫位卡支持空格键并报告当前选择", () => {
    const select = vi.fn();
    const chartData = { houses: [{ name: "命宫", ganzi: "甲子", starsMain: [], starsAssist: [], starsEvil: [] }] } as any;
    render(<ZiWeiMobileCards chartData={chartData} selectedZi={1} onSelectZi={select} mobileView="cards" />);
    const card = screen.getByRole("button", { name: /命宫/ });
    expect(card.getAttribute("aria-pressed")).toBe("false");
    card.focus();
    fireEvent.keyDown(card, { key: " " });
    fireEvent.keyUp(card, { key: " " });
    expect(select).toHaveBeenCalledWith(0);
  });

  it("紫微盘宫位支持回车选择", () => {
    const select = vi.fn();
    const house = { name: "命宫", ganzi: "甲子", starsMain: [], starsAssist: [], starsEvil: [], starsOthersGood: [], starsOthersBad: [], starsSmall: [] };
    const houseByZi = new Map(Array.from({ length: 12 }, (_, i) => [i, house]));
    render(<ZiWeiGridMatrix chartData={{ houses: Array.from(houseByZi.values()) } as any} houseByZi={houseByZi as any}
      selectedZi={1} onSelectZi={select} selectedLimitIdx={null} sangheDuiGong={{ dui: 6, san1: 4, san2: 8 }}
      centerPos={{ x: 0, y: 0 }} duiPos={{ x: 0, y: 0 }} san1Pos={{ x: 0, y: 0 }} san2Pos={{ x: 0, y: 0 }}
      birthYearGan="甲" getStarHuaBadges={() => []} />);
    const palace = screen.getByRole("button", { name: "命宫，地支子" });
    expect(palace.getAttribute("aria-pressed")).toBe("false");
    palace.focus(); fireEvent.keyDown(palace, { key: "Enter" });
    expect(select).toHaveBeenCalledWith(0);
  });

  it("紫微三方四正宫位入口为可激活按钮", () => {
    const select = vi.fn();
    const house = { name: "命宫", ganzi: "甲子", starsMain: [], starsAssist: [], starsEvil: [] } as any;
    render(<ZiWeiSideDock chartData={{ houses: [house] } as any} currentHouse={house}
      houseByZi={new Map([[6, house], [4, house], [8, house]])} limitsList={[]} selectedLimitIdx={null}
      onSelectLimit={() => {}} onResetLimit={() => {}} sangheDuiGong={{ dui: 6, san1: 4, san2: 8 }}
      onSelectZi={select} getStarHuaBadges={() => []} />);
    const opposite = screen.getByRole("button", { name: /对冲/ });
    expect(opposite.tagName).toBe("BUTTON");
    fireEvent.click(opposite);
    expect(select).toHaveBeenCalledWith(6);
  });

  it("紫微格局展开按钮公布展开状态", () => {
    render(<ZiWeiPatternPanel patterns={[{ name: "紫府同宫", category: "富贵", duanyi: "断语", conditions: [], breakers: [], logic: "AND" } as any]} />);
    const toggle = screen.getByRole("button", { name: /条件详情/ });
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    fireEvent.click(toggle);
    expect(screen.getByRole("button", { name: /收起/ }).getAttribute("aria-expanded")).toBe("true");
  });

  it("卦辞页签方向键切换本互之", async () => {
    render(<LiuYaoGuaCiPanel entries={[{ label: "本卦", key: "" }, { label: "互卦", key: "" }, { label: "之卦", key: "" }]} />);
    const first = screen.getByRole("tab", { name: "本卦" });
    const next = screen.getByRole("tab", { name: "互卦" });
    first.focus(); fireEvent.keyDown(first, { key: "ArrowRight" });
    await waitFor(() => expect(next.getAttribute("aria-selected")).toBe("true"));
  });

  it("奇门综合家族方向键切换真实内容", async () => {
    render(<QimenCoreFamiliesPanel families={[{ key: "a", label: "甲家", data: { 甲: "甲值" } }, { key: "b", label: "乙家", data: { 乙: "乙值" } }] as any} />);
    const first = screen.getByRole("tab", { name: "甲家" });
    const next = screen.getByRole("tab", { name: "乙家" });
    first.focus(); fireEvent.keyDown(first, { key: "ArrowRight" });
    await waitFor(() => expect(next.getAttribute("aria-selected")).toBe("true"));
    expect(screen.getByText(/乙值/)).toBeTruthy();
  });
});
