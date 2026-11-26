import React, { useState } from "react";
import { describe, expect, test } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { ZiWeiStudio } from "../src/components/result/ZiWeiStudio";
import { ZiWeiGridMatrix } from "../src/renderers/ziwei/ZiWeiGridMatrix";
import { DI_ZI, getPalaceCenterPct, type ZiWeiHouseData } from "../src/renderers/ziwei/ziweiConstants";
import { chooseSelectOption } from "./helpers/select";

const names = ["命宫", "父母宫", "福德宫", "田宅宫", "官禄宫", "交友宫", "迁移宫", "疾厄宫", "财帛宫", "子女宫", "夫妻宫", "兄弟宫"];
const houses: ZiWeiHouseData[] = DI_ZI.map((zi, i) => ({
  name: names[i], ganzi: `${i === 0 ? "甲" : i === 6 ? "庚" : "乙"}${zi}`,
  isLife: i === 0, direction: [i * 10 + 1, i * 10 + 10],
  starsMain: i === 0 ? [{ name: "太阴" }, { name: "天同" }] : i === 6 ? [{ name: "廉贞" }, { name: "破军" }] : [],
  starsAssist: [],
}));

function Matrix({ mode = 1, showOpposite = true }: { mode?: 0 | 1; showOpposite?: boolean }) {
  const [selected, setSelected] = useState(0);
  const relations = { dui: (selected + 6) % 12, san1: (selected + 4) % 12, san2: (selected + 8) % 12 };
  return <ZiWeiGridMatrix
    chartData={{ houses }} houseByZi={new Map(houses.map((house, i) => [i, house]))}
    selectedZi={selected} onSelectZi={setSelected} selectedLimitIdx={null}
    sangheDuiGong={relations} centerPos={getPalaceCenterPct(selected)}
    duiPos={getPalaceCenterPct(relations.dui)} san1Pos={getPalaceCenterPct(relations.san1)}
    san2Pos={getPalaceCenterPct(relations.san2)} birthYearGan="甲" getStarHuaBadges={() => []}
    chartType={mode} showSfszLine={showOpposite}
  />;
}

const arrows = () => Array.from(document.querySelectorAll<SVGLineElement>("[data-ziwei-opposite-hua]"));
const arrowFor = (from: string, to: string, hua: string) => arrows().find((arrow) =>
  arrow.dataset.from === from && arrow.dataset.to === to && arrow.dataset.hua === hua,
);

describe("紫微盘会照和对宫飞化连线", () => {
  test("四化盘选宫后显示对应的三合线，换宫时更新", () => {
    render(<Matrix />);
    const trine = screen.getByRole("img", { name: "三合会照：命宫、官禄宫、财帛宫" });
    const initial = trine.querySelector("polygon")?.getAttribute("points");
    fireEvent.click(screen.getByRole("button", { name: "田宅宫，地支卯" }));
    const next = screen.getByRole("img", { name: "三合会照：田宅宫、疾厄宫、兄弟宫" });
    expect(next.querySelector("polygon")?.getAttribute("points")).not.toBe(initial);
  });

  test("只把宫干所化的对宫主辅星画为有方向的箭头，双向多星各自保留", () => {
    render(<Matrix mode={0} showOpposite={false} />);
    expect(arrows()).toHaveLength(4);
    expect(arrowFor("子", "午", "禄")).toHaveAttribute("data-star", "廉贞");
    expect(arrowFor("子", "午", "权")).toHaveAttribute("data-star", "破军");
    expect(arrowFor("午", "子", "科")).toHaveAttribute("data-star", "太阴");
    expect(arrowFor("午", "子", "忌")).toHaveAttribute("data-star", "天同");
    expect(arrowFor("子", "午", "禄")?.getAttribute("x1")).not.toBe(arrowFor("子", "午", "权")?.getAttribute("x1"));
    expect(document.querySelector(".ziwei-aspect-lines-svg")).toBeNull();
    expect(screen.getByRole("img", { name: "三合会照：命宫、官禄宫、财帛宫" })).toBeInTheDocument();
  });

  test("工作台切换四化流派时，对宫箭头随选中表更新", () => {
    const schoolHouses = houses.map((house, i) => i === 0
      ? { ...house, ganzi: "庚子", starsMain: [] }
      : i === 6 ? { ...house, starsMain: [{ name: "太阴" }, { name: "天同" }] } : house);
    const chart: any = { id: "opposite-hua", kind: "ziwei", name: "测试", params: { longitude: 116 }, result: { chart: { houses: schoolHouses, yearGan: "庚" } } };
    render(<ZiWeiStudio chart={chart} />);
    expect(arrowFor("子", "午", "科")).toHaveAttribute("data-star", "太阴");
    expect(arrowFor("子", "午", "忌")).toHaveAttribute("data-star", "天同");
    chooseSelectOption("十干四化流派", /全书系/);
    expect(arrowFor("子", "午", "科")).toHaveAttribute("data-star", "天同");
    expect(arrowFor("子", "午", "忌")).toHaveAttribute("data-star", "太阴");
  });
});
