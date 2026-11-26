import React from "react";
import { describe, expect, it } from "vitest";
import { render, screen, within } from "@testing-library/react";
import { JinKouPan } from "../src/renderers/jinkou/JinKouPan";

const branches = Array.from("子丑寅卯辰巳午未申酉戌亥");
// 1990-01-01 12:00 +08，太阳摩羯、丙寅日、甲午时：来自参考端同课。
const liureng = { nongli: { dayGanZi:"丙寅", time:"甲午" } };
const astroChart = { isDiurnal:true, objects:[{ id:"Sun", sign:"Capricorn" }] };
// 金口课的贵神表与六壬盘天将表并不相同，不能用它冒充四课天将。
const data = { isDay:true, timeZi:"午", yuejiang:"丑", plates:branches.map((di, index) => ({
  di, tian:branches[(index + 7) % 12], gui:"错误贵神",
})) };
const common = { data, liureng, rows:[], difen:"午", yuejiang:"丑", zhanshi:"午", xunKong:"戌亥", siDaKong:"水", runyear:null };

describe("金口诀同课六壬盘", () => {
  it("按同课太阳星座和六壬贵人画天地盘、四课及三传", () => {
    const { container } = render(<JinKouPan {...common} astroChart={astroChart} />);
    expect(screen.getByRole("img", {name:"天地盘与十二天将"})).toBeInTheDocument();
    const lessons = Array.from(container.querySelectorAll(".jinkou-lesson"), element => element.textContent);
    expect(lessons).toEqual([
      "四课青龙辰酉", "三课太阴酉寅", "二课太常未子", "一课螣蛇子丙",
      "末传丙寅六合父母", "中传辛未太常子孙", "初传甲子螣蛇官鬼",
    ]);
  });
  it("四位分别显示阴阳符号，力量列不重复符号", () => {
    const rows = [
      { label:"人元", ganZhi:"甲", sign:"+", power:"木+休" },
      { label:"将神", ganZhi:"己丑", sign:"-", shenjiang:"大吉", power:"土相" },
    ];
    render(<JinKouPan {...common} rows={rows} astroChart={astroChart} />);
    const displayed = within(screen.getByRole("table", {name:"金口诀四位"})).getAllByRole("row");
    expect(displayed.map(row => row.textContent)).toEqual(["人元甲+—木休", "将神己丑-大吉土相"]);
  });
  it("没有同课太阳星座时不借用金口贵神绘制六壬盘", () => {
    render(<JinKouPan {...common} astroChart={null} />);
    expect(screen.queryByRole("img", {name:"天地盘与十二天将"})).toBeNull();
    expect(within(screen.getByLabelText("四课与三传")).queryByText("错误贵神")).toBeNull();
  });
});
