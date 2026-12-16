import React from "react";
import { beforeEach, expect, it } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { AstroInfoDeck } from "../src/renderers/astro/AstroInfoDeck";

const chart = { result: { chart: { objects: [
  { id: "Asc", lon: 93.46 }, { id: "Sun", lon: 354.04 }, { id: "Moon", lon: 169.49 },
], houses: [], date: { jd: 2447892.5, utcoffset: { value: 8 } } } } };
beforeEach(() => localStorage.clear());

it("切离埃及信息页后保留所选子页及输入", () => {
  render(<AstroInfoDeck chartData={chart} initialTab="egypt" referenceTabsOnly persistNatalSnapshot={false} />);
  fireEvent.click(screen.getByRole("tab", { name: "数字占" }));
  fireEvent.change(screen.getByLabelText("希腊名字"), { target: { value: "αβ" } });
  fireEvent.change(screen.getByLabelText("Petosiris月日"), { target: { value: "31" } });
  fireEvent.click(screen.getByRole("tab", { name: /^信息$/ }));
  expect(screen.queryByRole("textbox", { name: "希腊名字" })).toBeNull();
  fireEvent.click(screen.getByRole("tab", { name: /^埃及$/ }));
  expect(screen.getByRole("tab", { name: "数字占" })).toHaveAttribute("aria-selected", "true");
  expect(screen.getByLabelText("希腊名字")).toHaveValue("αβ");
  expect(screen.getByLabelText("Petosiris月日")).toHaveValue(31);
});

it("参考埃及页从上升旬开始，七项口径在设置页可修改并持久化", () => {
  const { unmount } = render(<AstroInfoDeck chartData={chart} initialTab="egypt" referenceTabsOnly persistNatalSnapshot={false} />);
  const panel = screen.getByLabelText("埃及占星三十六旬");
  expect(within(panel).queryByText("埃及 · 三十六旬")).toBeNull();
  expect(within(panel).getByLabelText("当前上升旬")).toHaveTextContent("第 10 旬");
  expect(within(panel).queryByLabelText("埃及旬主星制")).toBeNull();
  fireEvent.click(within(panel).getByRole("tab", { name: "设置" }));
  const controls = within(panel).getByLabelText("埃及流派七轴口径");
  const selects = within(controls).getAllByRole("combobox");
  expect(selects).toHaveLength(7);
  for (const select of selects) {
    expect(select).toHaveAttribute("data-native-dropdown");
    expect(select.closest('[data-slot="native-select-wrapper"]')).toHaveClass("m-0", "min-h-[34px]", "min-w-0", "flex-1");
  }
  fireEvent.change(within(controls).getByLabelText("埃及星钟法"), { target: { value: "transit" } });
  fireEvent.change(within(controls).getByLabelText("埃及历法锚点"), { target: { value: "nabonassar" } });
  fireEvent.change(within(controls).getByLabelText("埃及Petosiris 模数"), { target: { value: "30" } });
  fireEvent.click(within(panel).getByRole("tab", { name: "星钟" }));
  expect(within(panel).getByText(/星钟.*过中天星钟/)).toBeInTheDocument();
  fireEvent.click(within(panel).getByRole("tab", { name: "数字占" }));
  expect(within(panel).getByText(/模:mod 30/)).toBeInTheDocument();
  unmount();
  render(<AstroInfoDeck chartData={chart} initialTab="egypt" referenceTabsOnly persistNatalSnapshot={false} />);
  fireEvent.click(screen.getByRole("tab", { name: "设置" }));
  expect(screen.getByLabelText("埃及星钟法")).toHaveValue("transit");
  expect(screen.getByLabelText("埃及历法锚点")).toHaveValue("nabonassar");
  expect(screen.getByLabelText("埃及Petosiris 模数")).toHaveValue("30");
});


it("参考旬环使用占星符号和短名，名录按三种传统分列", () => {
  render(<AstroInfoDeck chartData={chart} initialTab="egypt" referenceTabsOnly persistNatalSnapshot={false} />);
  const panel = screen.getByLabelText("埃及占星三十六旬");
  const rosterTab = within(panel).getByRole("tab", { name: "旬名录" });
  expect(rosterTab).toHaveAttribute("data-deck-tab", "roster");
  const ring = within(panel).getByLabelText("三十六旬环");
  const first = within(ring).getByTitle("白羊1 0–10° · Khent-kheru · 主星火");
  expect(first.querySelector('.astro-zodiac-glyph[data-zodiac-sign="Aries"]')).toBeInTheDocument();
  expect(first.querySelector('[data-planet-id="Mars"]')).toBeInTheDocument();
  expect(first.textContent).not.toContain("♈");
  const table = within(panel).getByRole("table", { name: "埃及36旬全名录" });
  expect(within(table).getAllByRole("columnheader").map(header => header.textContent)).toEqual(
    ["#", "旬位", "原位", "埃及名", "科普特-希腊名", "赫尔墨斯名", "旬主"],
  );
  const firstRow = within(table).getAllByRole("row")[1];
  expect(firstRow).toHaveTextContent("白羊1 0–10°");
  expect(firstRow).toHaveTextContent("Khent-kheru");
  expect(firstRow).toHaveTextContent("Xont-har");
  expect(firstRow).toHaveTextContent("Chenlachori");
  expect(within(firstRow).getByText("Khent-kheru").tagName).toBe("B");
  expect(within(panel).queryByRole("table", { name: "埃及本命星体落旬表" })).toBeNull();
  fireEvent.click(within(panel).getByRole("tab", { name: "设置" }));
  fireEvent.change(within(panel).getByLabelText("埃及旬名录传统"), { target: { value: "coptic" } });
  expect(within(panel).getByText(/与希腊化占星文献对读最便/)).toBeInTheDocument();
  fireEvent.click(within(panel).getByRole("tab", { name: "旬名录" }));
  const changedRow = within(within(panel).getByRole("table", { name: "埃及36旬全名录" })).getAllByRole("row")[1];
  expect(within(changedRow).getByText("Xont-har").tagName).toBe("B");
});


it("旬塔罗在参考信息栏显示符号与本盘短名，表格可独立横向滚动", () => {
  render(<AstroInfoDeck chartData={chart} initialTab="egypt" referenceTabsOnly persistNatalSnapshot={false} />);
  const panel = screen.getByLabelText("埃及占星三十六旬");
  fireEvent.click(within(panel).getByRole("tab", { name: "旬塔罗" }));
  const table = within(panel).getByRole("table", { name: "埃及旬星塔罗表" });
  const rows = within(table).getAllByRole("row");
  expect(rows).toHaveLength(37);
  expect(within(rows[1]).getAllByRole("cell")[2].querySelector('[data-planet-id="Mars"]')).not.toBeNull();
  expect(rows[1]).not.toHaveTextContent("Mars");
  expect(rows[25]).toHaveTextContent("射手1");
  expect(rows[31]).toHaveTextContent("水瓶1");
  expect(within(rows[10]).getAllByRole("cell")[6]).toHaveTextContent("上升");
  expect(table.parentElement).toHaveStyle({ overflowX: "auto" });
  expect(table.closest(".egypt-reference-card")).not.toBeNull();
});


it("参考数字占保留完整输入并按已选模数计算", () => {
  render(<AstroInfoDeck chartData={chart} initialTab="egypt" referenceTabsOnly persistNatalSnapshot={false} />);
  fireEvent.click(screen.getByRole("tab", { name: "数字占" }));
  fireEvent.change(screen.getByLabelText("希腊名字"), { target: { value: "αβ" } });
  const day = screen.getByLabelText("Petosiris月日");
  fireEvent.change(day, { target: { value: "31" } });
  expect(day).toHaveValue(31);
  expect(screen.getByLabelText("埃及数字占结果")).toHaveTextContent("名字数值 N(isopsephy)= 3");
  expect(screen.getByLabelText("埃及数字占结果")).toHaveTextContent("mod 29 = 5");
  expect(screen.getByLabelText("埃及数字占结果")).toHaveTextContent("pythmen(N+D)= 7");
  fireEvent.change(day, { target: { value: "" } });
  expect(day).toHaveValue(null);
  expect(screen.getByLabelText("埃及数字占结果")).toHaveTextContent("mod 29 = 3");
  expect(screen.getByLabelText("希腊字母数值表").children).toHaveLength(27);
  expect(screen.queryByLabelText("Petosiris模数")).toBeNull();
  fireEvent.click(screen.getByRole("tab", { name: "设置" }));
  fireEvent.change(screen.getByLabelText("埃及Petosiris 模数"), { target: { value: "30" } });
  fireEvent.click(screen.getByRole("tab", { name: "数字占" }));
  fireEvent.change(screen.getByLabelText("Petosiris月日"), { target: { value: "31" } });
  expect(screen.getByLabelText("埃及数字占结果")).toHaveTextContent("mod 30 = 4");
});

it("参考星名和占星地理使用原版名称，并保留本盘星体所在星座", () => {
  render(<AstroInfoDeck chartData={chart} initialTab="egypt" referenceTabsOnly persistNatalSnapshot={false} />);
  const panel = screen.getByLabelText("埃及占星三十六旬");
  fireEvent.click(within(panel).getByRole("tab", { name: "星名" }));
  expect(within(panel).getByRole("heading", { name: "五星与恒星埃及名" })).toBeInTheDocument();
  const planets = within(panel).getByRole("table", { name: "埃及五星埃及名" });
  const mercury = within(planets).getAllByRole("row")[1];
  expect(mercury).toHaveTextContent("水星");
  expect(within(mercury).getAllByRole("cell")[0].querySelector('[data-planet-id="Mercury"]')).not.toBeNull();

  fireEvent.click(within(panel).getByRole("tab", { name: "占星地理" }));
  expect(within(panel).getByRole("heading", { name: "占星地理" })).toBeInTheDocument();
  const table = within(panel).getByRole("table", { name: "埃及占星地理表" });
  const rows = within(table).getAllByRole("row");
  expect(rows).toHaveLength(13);
  expect(within(rows[1]).getAllByRole("cell")[0].querySelector('.astro-zodiac-glyph[data-zodiac-sign="Aries"]')).toBeInTheDocument();
  expect(within(rows[4]).getAllByRole("cell")[4]).toHaveTextContent("上升");
  expect(within(rows[6]).getAllByRole("cell")[4]).toHaveTextContent("月");
  expect(within(rows[6]).getAllByRole("cell")[4]).not.toHaveTextContent("月亮");
  expect(within(rows[9]).getAllByRole("cell")[0]).toHaveTextContent("射手");
  expect(within(rows[11]).getAllByRole("cell")[0]).toHaveTextContent("水瓶");
});

it("参考护符页呈现可判定的上升、月亮旬及其择时说明", () => {
  const otherChart = { result: { chart: { objects: [
    { id: "Asc", lon: 13.5 }, { id: "Moon", lon: 328.8 },
  ], houses: [], date: { jd: 2446869.5, utcoffset: { value: 8 } } } } };
  render(<AstroInfoDeck chartData={otherChart} initialTab="egypt" referenceTabsOnly persistNatalSnapshot={false} />);
  const panel = screen.getByLabelText("埃及占星三十六旬");
  fireEvent.click(within(panel).getByRole("tab", { name: "护符" }));
  expect(within(panel).getByRole("heading", { name: "赫尔墨斯护符" })).toBeInTheDocument();
  const timing = within(panel).getByLabelText("埃及护符择时");
  expect(timing).toHaveTextContent("上升正当第 2 旬（白羊2）");
  expect(timing).toHaveTextContent("月行第 33 旬（水瓶3）");
  expect(timing).toHaveTextContent("成时之候取「该旬正当上升」与「月行至该旬」");
  expect(within(panel).getByText(/秘名刻于护符/)).toBeInTheDocument();
  expect(within(panel).getByLabelText("埃及三十六旬象与用")).toHaveTextContent("第 33 旬 · 水瓶3");
});
