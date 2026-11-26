import React from "react";
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { GeoMancyInfoPanel } from "../src/renderers/mantic/GeoMancyInfoPanel";
import { GeoMancyBoard } from "../src/renderers/mantic/GeoMancyBoard";

// The figures and positions follow the 3.13.2 response for a synthetic chart.
const via = { nameEn: "Via", nameZh: "道路", dots: [1, 1, 1, 1], odu: { name: "Eji Ogbe", seniority: 1, marks: ["I", "I", "I", "I"] } };
const albus = { nameEn: "Albus", nameZh: "白", dots: [0, 0, 1, 0], odu: { name: "Oturupọn Meji", seniority: 12, marks: ["II", "II", "I", "II"] } };
const faulty = { nameEn: "Faulty", nameZh: "缺线", odu: { name: "待核", seniority: 3, marks: ["I", "?"] } };
const tenancy = [
  { position: 13, label: "右证", position_element: "Fire", figure: "Albus", figure_element: "Water", grade: "weak" },
  { position: 1, label: "母一", position_element: "Fire", figure: "Via", figure_element: "Water", grade: "weak" },
  { position: 16, label: "宣判", position_element: "Earth", figure: null, figure_element: "Water", grade: "assist" },
];
const reading = (technique: Record<string, unknown> = {}) => ({
  readingScope: "L3", settings: { reconciler: false, direction: "RTL" },
  figures16: [via, albus, ...Array.from({ length: 10 }, () => via), albus, via, via],
  technique,
});
const result = (technique: Record<string, unknown> = {}) => ({ figures: [albus, { nameEn: "Missing" }, faulty, via], reading: reading(technique) });

afterEach(cleanup);

describe("地占参考版结构与盾位细节", () => {
  it("主形对照按返回序位排列，仅绘制有效线形并保留体系边界", () => {
    render(<GeoMancyInfoPanel result={result()} />);
    fireEvent.click(screen.getByRole("tab", { name: "十六图形" }));
    fireEvent.click(screen.getByText("十六图 ↔ 十六主形 · 线形对照"));
    expect(screen.getByText(/独立圣传体系/)).toHaveTextContent("不构成该体系之占断");
    const rows = within(screen.getByRole("list", { name: "主形线形对照" })).getAllByRole("listitem");
    expect(rows).toHaveLength(3);
    expect(rows[0]).toHaveTextContent(/1\s*Eji Ogbe\s*道路/);
    expect(rows[1]).toHaveTextContent(/3.*待核\s*缺线/);
    expect(rows[2]).toHaveTextContent(/12\s*Oturupọn Meji\s*白/);
    expect(within(rows[0]).getByRole("img", { name: "Eji Ogbe 线形：I I I I" })).toBeTruthy();
    expect(within(rows[2]).getByRole("img", { name: "Oturupọn Meji 线形：II II I II" })).toBeTruthy();
    expect(within(rows[1]).getByText("线形数据缺失")).toBeTruthy();
    expect(within(rows[1]).queryByRole("img")).toBeNull();
  });

  it("盾位按返回位置取义，保留空位，不补造其他位置", () => {
    render(<GeoMancyInfoPanel result={result({ tenancy })} />);
    fireEvent.click(screen.getByRole("tab", { name: "判断" }));
    fireEvent.click(screen.getByText("盾位十六宫 · 占断含义与得地"));
    expect(screen.getByText(/不要与法庭三角、地占三角合用/)).toBeTruthy();
    const rows = within(screen.getByRole("list", { name: "盾位十六宫" })).getAllByRole("listitem");
    expect(rows).toHaveLength(3);
    expect(rows[0]).toHaveTextContent(/13 右证\s*Albus/);
    expect(rows[0]).toHaveTextContent("水入火·无力");
    expect(rows[0]).toHaveTextContent("调查者、隐秘的学识");
    expect(rows[1]).toHaveTextContent(/1 母一\s*Via/);
    expect(rows[1]).toHaveTextContent("身体、事项、目的");
    expect(rows[2]).toHaveTextContent(/16 宣判\s*—/);
    expect(rows[2]).toHaveTextContent("空虚、失败、家庭");
    expect(within(rows[2]).queryByText(/入.*·/)).toBeNull();
  });

  it("护盾方盘把得地标记放在对应盾位，而非视觉列次序", () => {
    const data = result({ tenancy });
    const view = render(<GeoMancyBoard chart={{ params: {} }} result={data} />);
    expect(within(screen.getByRole("article", { name: "母一" })).getByRole("img", { name: "得地：无力，水入火位" })).toBeTruthy();
    expect(within(screen.getByRole("article", { name: "右见证" })).getByRole("img", { name: "得地：无力，水入火位" })).toBeTruthy();
    expect(within(screen.getByRole("article", { name: "调和者" })).queryByRole("img", { name: /得地/ })).toBeNull();
    view.rerender(<GeoMancyBoard chart={{ params: {} }} result={result({ tenancy: [{ ...tenancy[1], figure: "Albus" }] })} />);
    expect(within(screen.getByRole("article", { name: "母一" })).queryByRole("img", { name: /得地/ })).toBeNull();
  });

  it("精准相位展示返回的联合方向、知晓格局和突变线索，空数据不产生结论", () => {
    const direction = {
      conjunctions_all: [
        { mover: "querent", figure: "Via", house: 6, direction: "forward", relative_to: 7 },
        { mover: "quesited", figure: "Albus", house: 2, direction: "backward", relative_to: 1 },
      ], knowledge_code: "querent_knows", hint_code: null,
    };
    const view = render(<GeoMancyInfoPanel result={result({ perfection_direction: direction })} />);
    fireEvent.click(screen.getByRole("tab", { name: "判断" }));
    const section = screen.getByRole("region", { name: "精准相位 · 方向细则" });
    expect(within(section).getByText(/事主→对象/)).toBeTruthy();
    expect(within(section).getByText(/Via现于第 6 宫\(前宫\)/)).toBeTruthy();
    expect(within(section).getByText(/对象→事主/)).toBeTruthy();
    expect(within(section).getByText(/Albus现于第 2 宫\(后宫\)/)).toBeTruthy();
    expect(within(section).getByText("事主前宫与对象后宫传递:事主知晓第三方")).toBeTruthy();
    expect(within(section).getByText(/双方皆有联合/)).toBeTruthy();
    view.rerender(<GeoMancyInfoPanel result={result({ perfection_direction: { conjunctions_all: [direction.conjunctions_all[0], direction.conjunctions_all[0]] } })} />);
    expect(screen.queryByText(/双方皆有联合/)).toBeNull();
    view.rerender(<GeoMancyInfoPanel result={result({ perfection_direction: { conjunctions_all: [], knowledge_code: null, hint_code: "venue_clue" } })} />);
    expect(screen.getByText(/两图所落之宫即完成之法与地之线索/)).toBeTruthy();
    view.rerender(<GeoMancyInfoPanel result={result({ perfection_direction: { conjunctions_all: [], knowledge_code: null, hint_code: null } })} />);
    expect(screen.queryByRole("region", { name: "精准相位 · 方向细则" })).toBeNull();
  });

  it("无法识别的方向代码不被误判为另一方或虚构结论", () => {
    render(<GeoMancyInfoPanel result={result({ perfection_direction: {
      conjunctions_all: [{ mover: "unknown", figure: "Via", house: 6, direction: "unknown" }], knowledge_code: "future_code", hint_code: "future_hint",
    } })} />);
    fireEvent.click(screen.getByRole("tab", { name: "判断" }));
    const section = screen.getByRole("region", { name: "精准相位 · 方向细则" });
    expect(within(section).queryByText(/对象→事主/)).toBeNull();
    expect(within(section).getByText(/未识别动方/)).toBeTruthy();
    expect(within(section).getByText(/方向未识别/)).toBeTruthy();
    expect(within(section).getByText(/未识别的传递知晓代码：future_code/)).toBeTruthy();
    expect(within(section).getByText(/未识别的线索代码：future_hint/)).toBeTruthy();
  });
});
