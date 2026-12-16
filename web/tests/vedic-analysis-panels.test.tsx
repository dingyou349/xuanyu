import React from "react";
import { describe, expect, it } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { VedicAshtakavargaPanel } from "../src/renderers/vedic/VedicAshtakavargaPanel";
import { VedicKpTimingPanel } from "../src/renderers/vedic/VedicKpTimingPanel";
import { VedicMuhurtaPanel } from "../src/renderers/vedic/VedicMuhurtaPanel";
import { VedicPanchangaPanel } from "../src/renderers/vedic/VedicPanchangaPanel";
import { VedicPlanetDetailPanel } from "../src/renderers/vedic/VedicPlanetDetailPanel";
import moduleResults from "./fixtures/module-results.json";

const realJyotish = (moduleResults as any).india.jyotish;

describe("VedicAshtakavargaPanel 八分（BAV 12 座 × 7 曜 + SAV 保留）", () => {
  it("渲染 BAV 逐曜逐座真值（bhinna）", () => {
    const av = realJyotish.ashtakavarga;
    render(<VedicAshtakavargaPanel jyotish={realJyotish} />);
    expect(screen.getByTestId("vedic-ashtakavarga-panel")).toHaveTextContent("Ashtakavarga");
    for (const sign of ["Aries", "Sagittarius", "Pisces"]) {
      expect(screen.getByTestId(`bav-Sun-${sign}`)).toHaveTextContent(String(av.bhinna.Sun[sign]));
    }
    expect(screen.getByTestId("bav-Saturn-Aquarius")).toHaveTextContent(String(av.bhinna.Saturn.Aquarius));
  });

  it("保留 SAV（sarvaBySign）真值与总分", () => {
    const av = realJyotish.ashtakavarga;
    render(<VedicAshtakavargaPanel jyotish={realJyotish} />);
    for (const row of av.sarvaBySign.slice(0, 3)) {
      expect(screen.getByTestId(`sav-${row.sign}`)).toHaveTextContent(String(row.bindu));
      expect(screen.getByTestId(`sav-${row.sign}`)).toHaveTextContent(row.label);
    }
    expect(screen.getByTestId("vedic-ashtakavarga-panel")).toHaveTextContent("总分暂无数据");
  });

  it("SAV 有缺项时不把缺失星座的分数当作零", () => {
    render(<VedicAshtakavargaPanel jyotish={{ ashtakavarga: { available: true, sarvaBySign: [{ sign: "Aries", label: "白羊", bindu: 29 }, { sign: "Taurus", label: "金牛" }] } }} />);
    const section = screen.getByTestId("sav-section");
    expect(screen.getByTestId("sav-Taurus")).toHaveTextContent("暂无数据");
    expect(section).not.toHaveTextContent("总分：29");
    expect(section).toHaveTextContent("总分暂无数据");
  });

  it("Sodhya Pinda（归约后合计）同样取真值", () => {
    const av = realJyotish.ashtakavarga;
    render(<VedicAshtakavargaPanel jyotish={realJyotish} />);
    expect(screen.getByTestId("pinda-Sun")).toHaveTextContent(String(av.sodhyaPinda.Sun.total));
    expect(screen.getByTestId("pinda-Saturn")).toHaveTextContent(String(av.sodhyaPinda.Saturn.total));
  });

  it("available:false 时显示未取数并透出原生 reason，不渲染任何分数", () => {
    render(<VedicAshtakavargaPanel jyotish={{ ashtakavarga: { available: false, reason: "missing_planets" } }} />);
    const root = screen.getByTestId("vedic-ashtakavarga-panel");
    expect(screen.getByRole("status")).toHaveTextContent("当前盘面暂未生成八分力（Ashtakavarga）数据");
    expect(root).toHaveTextContent("missing_planets");
    expect(screen.queryByTestId("bav-Sun-Aries")).toBeNull();
    expect(screen.queryByTestId("sav-Aries")).toBeNull();
    expect(root.querySelector(".xuanyu-india-sav-grid")).toBeNull();
    expect(root.querySelector(".xuanyu-india-bav-grid")).toBeNull();
  });

  it("ashtakavarga 整块缺失时显示未取数，不出现编造数字", () => {
    render(<VedicAshtakavargaPanel jyotish={{}} />);
    const root = screen.getByTestId("vedic-ashtakavarga-panel");
    expect(screen.getByRole("status")).toHaveTextContent("当前盘面暂未生成八分力（Ashtakavarga）数据");
    expect(screen.queryByTestId("bav-Sun-Aries")).toBeNull();
    expect(screen.queryByTestId("pinda-Sun")).toBeNull();
    expect(root.querySelectorAll("table").length).toBe(0);
    expect(root.querySelectorAll(".xuanyu-india-sav-cell").length).toBe(0);
  });

  it("部分取数：只有 SAV 时逐座真值渲染，BAV 区域显示未取数", () => {
    const sav = realJyotish.ashtakavarga.sarvaBySign;
    render(<VedicAshtakavargaPanel jyotish={{ ashtakavarga: { available: true, sarvaBySign: sav } }} />);
    expect(screen.getByTestId(`sav-${sav[0].sign}`)).toHaveTextContent(String(sav[0].bindu));
    expect(screen.getByTestId("bav-section")).toHaveTextContent("当前盘面暂未生成 BAV 逐曜分数");
    expect(screen.queryByTestId("bav-Sun-Aries")).toBeNull();
  });
});

describe("VedicAshtakavargaPanel Kakshya 分曜格 / Sodhana 归约（原生真值）", () => {
  const av = realJyotish.ashtakavarga;

  it("Kakshya 默认展示原生第一曜逐座逐分曜 0/1 真值", () => {
    render(<VedicAshtakavargaPanel jyotish={realJyotish} />);
    const planets = Object.keys(av.kakshya);
    const lords = av.kakshyaLords;
    const first = planets[0];
    expect(screen.getAllByTestId(/^kakshya-opt-/).length).toBe(planets.length);
    expect(screen.getAllByTestId(/^kakshya-lord-head-/).length).toBe(lords.length);
    const grid = av.kakshya[first];
    for (let i = 0; i < grid.length; i++) {
      for (let j = 0; j < lords.length; j++) {
        expect(screen.getByTestId(`kakshya-cell-${first}-${i}-${j}`)).toHaveTextContent(String(grid[i][j]));
      }
    }
  });

  it("Kakshya 逐曜切换：点击原生曜按钮后只展示该曜真实格", () => {
    render(<VedicAshtakavargaPanel jyotish={realJyotish} />);
    const planets = Object.keys(av.kakshya);
    const first = planets[0];
    const target = planets[planets.length - 1];
    fireEvent.click(screen.getByTestId(`kakshya-opt-${target}`));
    const grid = av.kakshya[target];
    for (let i = 0; i < grid.length; i++) {
      for (let j = 0; j < av.kakshyaLords.length; j++) {
        expect(screen.getByTestId(`kakshya-cell-${target}-${i}-${j}`)).toHaveTextContent(String(grid[i][j]));
      }
    }
    expect(screen.queryByTestId(`kakshya-cell-${first}-0-0`)).toBeNull();
  });

  it("Sodhana 归约逐座数组与列名来自原生 sodhana / sarvaBySign", () => {
    render(<VedicAshtakavargaPanel jyotish={realJyotish} />);
    const sodhana = av.sodhana;
    const planets = Object.keys(sodhana);
    const cols = sodhana[planets[0]].length;
    for (let i = 0; i < cols; i++) {
      const head = screen.getByTestId(`sodhana-head-${i}`);
      expect(head).toHaveTextContent(av.sarvaBySign[i].sign);
      expect(head).toHaveTextContent(av.sarvaBySign[i].label);
    }
    for (const planet of planets) {
      const values = sodhana[planet];
      for (let i = 0; i < values.length; i++) {
        expect(screen.getByTestId(`sodhana-cell-${planet}-${i}`)).toHaveTextContent(String(values[i]));
      }
    }
  });

  it("kakshya / sodhana 缺失时各自分区显示未取数，不出现任何格子或分数", () => {
    render(<VedicAshtakavargaPanel jyotish={{ ashtakavarga: { available: true, sarvaBySign: av.sarvaBySign } }} />);
    expect(screen.getByTestId("kakshya-section")).toHaveTextContent("当前盘面暂未生成 Kakshya 分曜格数据");
    expect(screen.getByTestId("sodhana-section")).toHaveTextContent("当前盘面暂未生成 Sodhana 归约逐座值");
    expect(screen.queryAllByTestId(/^kakshya-opt-/).length).toBe(0);
    expect(screen.queryAllByTestId(/^kakshya-cell-/).length).toBe(0);
    expect(screen.queryAllByTestId(/^sodhana-cell-/).length).toBe(0);
    expect(screen.queryAllByTestId(/^sodhana-head-/).length).toBe(0);
  });

  it("仅有 kakshya 无 kakshyaLords 时同样按未取数处理（无法给定分曜列）", () => {
    render(<VedicAshtakavargaPanel jyotish={{ ashtakavarga: { available: true, kakshya: av.kakshya } }} />);
    expect(screen.getByTestId("kakshya-section")).toHaveTextContent("当前盘面暂未生成 Kakshya 分曜格数据");
    expect(screen.queryAllByTestId(/^kakshya-cell-/).length).toBe(0);
  });

  it("ashtakavarga 整块缺失时不渲染 kakshya / sodhana 分区", () => {
    render(<VedicAshtakavargaPanel jyotish={{}} />);
    expect(screen.getByRole("status")).toHaveTextContent("当前盘面暂未生成八分力（Ashtakavarga）数据");
    expect(screen.queryByTestId("kakshya-section")).toBeNull();
    expect(screen.queryByTestId("sodhana-section")).toBeNull();
  });
});

describe("VedicKpTimingPanel KP 择时 / 副星（只显示 Rust 真值）", () => {
  it("KP 子主星层级来自 kp.kpLevels（Nak/Sub/Prati/Sook/Praana/Deha 按实际提供）", () => {
    const kp = realJyotish.kp;
    render(<VedicKpTimingPanel jyotish={realJyotish} />);
    const sunRow = screen.getByTestId("kp-level-Sun");
    for (const level of ["Nak", "Sub", "Prati", "Sook", "Praana", "Deha"]) {
      expect(sunRow).toHaveTextContent(kp.kpLevels.Sun[level]);
    }
    expect(screen.getByTestId("kp-level-Asc")).toHaveTextContent(kp.kpLevels.Asc.Praana);
    expect(screen.getByTestId("kp-level-North Node")).toHaveTextContent(kp.kpLevels["North Node"].Nak);
  });

  it("当令星 RP 来自 kp.rulingPlanets 五项 + set", () => {
    const rp = realJyotish.kp.rulingPlanets;
    render(<VedicKpTimingPanel jyotish={realJyotish} />);
    for (const key of ["lagnaSignLord", "lagnaNakLord", "moonSignLord", "moonNakLord", "weekdayLord"]) {
      expect(screen.getByTestId(`rp-${key}`)).toHaveTextContent(rp[key]);
    }
    const setRow = screen.getByTestId("rp-set");
    for (const lord of rp.set) expect(setRow).toHaveTextContent(lord);
  });

  it("日出/日落/Rahu Kalam/Yamaganda/Gulika 来自 muhurta 真值", () => {
    const muh = realJyotish.muhurta;
    render(<VedicKpTimingPanel jyotish={realJyotish} />);
    expect(screen.getByTestId("kp-window-sunrise")).toHaveTextContent(muh.sunrise);
    expect(screen.getByTestId("kp-window-sunset")).toHaveTextContent(muh.sunset);
    for (const key of ["rahuKalam", "yamaganda", "gulika"] as const) {
      const row = screen.getByTestId(`kp-window-${key}`);
      expect(row).toHaveTextContent(muh[key].start);
      expect(row).toHaveTextContent(muh[key].end);
    }
  });

  it("宫头 KP 子主星来自 kp.cuspalSubLords（按原生行数）", () => {
    const cusps = realJyotish.kp.cuspalSubLords;
    render(<VedicKpTimingPanel jyotish={realJyotish} />);
    expect(screen.getAllByTestId(/^cusp-\d+$/).length).toBe(cusps.length);
    expect(screen.getByTestId("cusp-1")).toHaveTextContent(cusps[0].subLord);
    expect(screen.getByTestId("cusp-1")).toHaveTextContent(cusps[0].starLord);
  });

  it("kp / muhurta 缺失时各分区显示未取数，不出现编造时刻", () => {
    render(<VedicKpTimingPanel jyotish={{}} />);
    const statuses = screen.getAllByRole("status");
    expect(statuses.length).toBeGreaterThanOrEqual(3);
    statuses.forEach((node) => expect(node).toHaveTextContent(/当前盘面暂未生成/));
    expect(screen.queryByTestId("kp-level-Sun")).toBeNull();
    expect(screen.queryByTestId("rp-lagnaSignLord")).toBeNull();
    expect(screen.queryByTestId("kp-window-sunrise")).toBeNull();
    expect(screen.queryByTestId("cusp-1")).toBeNull();
    expect(screen.getByTestId("vedic-kp-timing-panel")).not.toHaveTextContent(/\d{1,2}:\d{2}/);
  });

  it("部分取数：有 kp 无 muhurta 时，层级/RP 照常渲染，择时窗口显示未取数", () => {
    const kp = realJyotish.kp;
    render(<VedicKpTimingPanel jyotish={{ kp }} />);
    expect(screen.getByTestId("kp-level-Sun")).toHaveTextContent(kp.kpLevels.Sun.Sub);
    expect(screen.getByTestId("rp-lagnaSignLord")).toHaveTextContent(kp.rulingPlanets.lagnaSignLord);
    expect(screen.getByTestId("kp-windows-section")).toHaveTextContent("当前盘面暂未生成择时窗口数据");
    expect(screen.queryByTestId("kp-window-sunrise")).toBeNull();
  });

  it("muhurta 存在但个别窗口缺失：已有真值照常渲染，缺项显示未取数", () => {
    const muh = realJyotish.muhurta;
    render(<VedicKpTimingPanel jyotish={{ muhurta: { sunrise: muh.sunrise, rahuKalam: muh.rahuKalam } }} />);
    expect(screen.getByTestId("kp-window-sunrise")).toHaveTextContent(muh.sunrise);
    expect(screen.getByTestId("kp-window-rahuKalam")).toHaveTextContent(muh.rahuKalam.start);
    expect(screen.getByTestId("kp-window-rahuKalam")).toHaveTextContent(muh.rahuKalam.end);
    expect(screen.getByTestId("kp-window-sunset")).toHaveTextContent("暂无数据");
    expect(screen.getByTestId("kp-window-yamaganda")).toHaveTextContent("暂无数据");
    expect(screen.getByTestId("kp-window-gulika")).toHaveTextContent("暂无数据");
    expect(screen.getByTestId("kp-levels-section")).toHaveTextContent("当前盘面暂未生成 KP 子主星层级数据");
    expect(screen.queryByTestId("kp-level-Sun")).toBeNull();
  });
});

describe("VedicKpTimingPanel KP 宫位指示星 Significators（原生 A/B/C/D 真值）", () => {
  const sig = realJyotish.kp.significators;

  it("逐曜 A/B/C/D/ranked 宫位序列均来自原生 significators", () => {
    render(<VedicKpTimingPanel jyotish={realJyotish} />);
    const planets = Object.keys(sig);
    expect(screen.getAllByTestId(/^sig-row-/).length).toBe(planets.length);
    for (const planet of planets) {
      const tiers = sig[planet];
      for (const tier of ["A", "B", "C", "D", "ranked"] as const) {
        const cell = screen.getByTestId(`sig-cell-${planet}-${tier}`);
        const values = tiers[tier];
        if (values.length === 0) {
          expect(cell).toHaveTextContent("（无）");
          expect(cell).not.toHaveTextContent("未取数");
        } else {
          for (const house of values) expect(cell).toHaveTextContent(String(house));
        }
      }
    }
    expect(screen.getByTestId("sig-cell-Sun-A")).toHaveTextContent(sig.Sun.A.map((h: number) => String(h)).join("、"));
  });

  it("significators 缺失时分区显示未取数，不出现任何指示星行", () => {
    render(<VedicKpTimingPanel jyotish={{ kp: { kpLevels: realJyotish.kp.kpLevels } }} />);
    expect(screen.getByTestId("sig-section")).toHaveTextContent("当前盘面暂未生成 KP 宫位指示星数据");
    expect(screen.queryAllByTestId(/^sig-row-/).length).toBe(0);
    expect(screen.queryAllByTestId(/^sig-cell-/).length).toBe(0);
  });

  it("部分取数：只有部分曜的指示星时，只渲染原生提供的曜", () => {
    render(<VedicKpTimingPanel jyotish={{ kp: { significators: { Sun: sig.Sun } } }} />);
    expect(screen.getAllByTestId(/^sig-row-/).length).toBe(1);
    expect(screen.getByTestId("sig-row-Sun")).toHaveTextContent("太阳");
    expect(screen.getByTestId("sig-cell-Sun-D")).toHaveTextContent(sig.Sun.D.map((h: number) => String(h)).join("、"));
    expect(screen.queryByTestId("sig-row-Moon")).toBeNull();
  });
});

describe("VedicMuhurtaPanel 择时全量（Rust jyotish.muhurta 真值接线）", () => {
  const muh = realJyotish.muhurta;

  it("出生须臾 birthMuhurta：名称/主神/序号/昼夜/JD 区间与 Abhijit 标记", () => {
    const b = muh.birthMuhurta;
    render(<VedicMuhurtaPanel jyotish={realJyotish} />);
    expect(screen.getByTestId("muhurta-birth-name")).toHaveTextContent(b.name);
    expect(screen.getByTestId("muhurta-birth-name")).toHaveTextContent(b.nameEn);
    expect(screen.getByTestId("muhurta-birth-lord")).toHaveTextContent(b.lord);
    expect(screen.getByTestId("muhurta-birth-index")).toHaveTextContent(String(b.index));
    expect(screen.getByTestId("muhurta-birth-period")).toHaveTextContent(b.period);
    expect(screen.getByTestId("muhurta-birth-nature")).toHaveTextContent(b.nature);
    expect(screen.getByTestId("muhurta-birth-startJd")).toHaveTextContent(String(b.startJd));
    expect(screen.getByTestId("muhurta-birth-endJd")).toHaveTextContent(String(b.endJd));
    if (b.isAbhijit) expect(screen.getByTestId("muhurta-birth-abhijit")).toHaveTextContent("Abhijit");
  });

  it("30 须臾表：昼/夜逐行（序号/名称/梵名/主神/吉凶）均为原生值", () => {
    render(<VedicMuhurtaPanel jyotish={realJyotish} />);
    for (const period of ["day", "night"] as const) {
      const rows = muh.muhurtaTable[period];
      expect(screen.getAllByTestId(new RegExp(`^muhurta-${period}-\\d+$`)).length).toBe(rows.length);
      for (const row of rows) {
        const tr = screen.getByTestId(`muhurta-${period}-${row.index}`);
        expect(tr).toHaveTextContent(String(row.index));
        expect(tr).toHaveTextContent(row.name);
        expect(tr).toHaveTextContent(row.nameEn);
        expect(tr).toHaveTextContent(row.lord);
        expect(tr).toHaveTextContent(row.nature);
      }
      const abhijit = rows.find((r: any) => r.isAbhijit);
      if (abhijit) expect(screen.getByTestId(`muhurta-${period}-${abhijit.index}`)).toHaveTextContent("Abhijit");
    }
  });

  it("Hora 昼夜表：行数与主曜/起止来自原生 horaTable", () => {
    const table = muh.horaTable;
    render(<VedicMuhurtaPanel jyotish={realJyotish} />);
    expect(screen.getAllByTestId(/^hora-\d+$/).length).toBe(table.rows.length);
    for (const row of table.rows) {
      const tr = screen.getByTestId(`hora-${row.index}`);
      expect(tr).toHaveTextContent(row.lordCN);
      expect(tr).toHaveTextContent(row.lord);
      expect(tr).toHaveTextContent(row.start);
      expect(tr).toHaveTextContent(row.end);
      expect(tr).toHaveTextContent(row.period);
    }
    expect(screen.getByTestId("muhurta-hora-weekday")).toHaveTextContent("星期一");
  });

  it("Choghadia：逐行名称/性质/主曜/起止来自原生 choghadia", () => {
    const table = muh.choghadia;
    render(<VedicMuhurtaPanel jyotish={realJyotish} />);
    expect(screen.getAllByTestId(/^choghadia-\d+$/).length).toBe(table.rows.length);
    for (const row of table.rows) {
      const tr = screen.getByTestId(`choghadia-${row.index}`);
      expect(tr).toHaveTextContent(row.cn);
      expect(tr).toHaveTextContent(row.key);
      expect(tr).toHaveTextContent(row.planet);
      expect(tr).toHaveTextContent(row.nature);
      expect(tr).toHaveTextContent(row.start);
      expect(tr).toHaveTextContent(row.end);
    }
    expect(screen.getByTestId("muhurta-choghadia-weekday")).toHaveTextContent("星期一");
  });

  it("Panchaka 与 Abhijit：余数/忌类标签/说明与索引/可用性均为原生值", () => {
    const p = muh.panchaka;
    const a = muh.abhijit;
    render(<VedicMuhurtaPanel jyotish={realJyotish} />);
    expect(screen.getByTestId("muhurta-panchaka-remainder")).toHaveTextContent(String(p.remainder));
    expect(screen.getByTestId("muhurta-panchaka-label")).toHaveTextContent(p.typeLabel);
    expect(screen.getByTestId("muhurta-panchaka-note")).toHaveTextContent(p.note);
    if (p.type === null) {
      expect(screen.getByTestId("muhurta-panchaka-type")).toHaveTextContent("暂无数据");
      expect(screen.getByTestId("muhurta-panchaka-type")).not.toHaveTextContent(/Mrityu|Agni|Raja|Chora|Roga/);
    }
    expect(screen.getByTestId("muhurta-abhijit-index")).toHaveTextContent(String(a.muhurtaIndex));
    expect(screen.getByTestId("muhurta-abhijit-note")).toHaveTextContent(a.note);
    expect(screen.getByTestId("muhurta-abhijit-auspicious")).toHaveTextContent(a.auspicious ? "是" : "否");
  });

  it("muhurta 整块缺失时全面板未取数，且不出现任何须臾/Hora 行或时刻", () => {
    render(<VedicMuhurtaPanel jyotish={{}} />);
    const root = screen.getByTestId("vedic-muhurta-panel");
    expect(screen.getByRole("status")).toHaveTextContent("当前盘面暂未生成 Muhurta 择时数据");
    expect(screen.queryByTestId("muhurta-birth-name")).toBeNull();
    expect(screen.queryAllByTestId(/^muhurta-(day|night)-\d+$/).length).toBe(0);
    expect(screen.queryAllByTestId(/^hora-\d+$/).length).toBe(0);
    expect(screen.queryAllByTestId(/^choghadia-\d+$/).length).toBe(0);
    expect(root).not.toHaveTextContent(/\d{1,2}:\d{2}:\d{2}/);
    expect(root.querySelectorAll("table").length).toBe(0);
  });

  it("部分取数：仅有 birthMuhurta 时该块照常渲染，其余块显示未取数", () => {
    render(<VedicMuhurtaPanel jyotish={{ muhurta: { birthMuhurta: muh.birthMuhurta } }} />);
    expect(screen.getByTestId("muhurta-birth-name")).toHaveTextContent(muh.birthMuhurta.name);
    expect(screen.getByTestId("muhurta-table-section")).toHaveTextContent("当前盘面暂未生成须臾表");
    expect(screen.getByTestId("muhurta-hora-section")).toHaveTextContent("当前盘面暂未生成Hora 表");
    expect(screen.getByTestId("muhurta-choghadia-section")).toHaveTextContent("当前盘面暂未生成Choghadia 表");
    expect(screen.getByTestId("muhurta-panchaka-section")).toHaveTextContent("当前盘面暂未生成Panchaka 判定");
    expect(screen.getByTestId("muhurta-abhijit-section")).toHaveTextContent("当前盘面暂未生成Abhijit 吉时");
    expect(screen.queryAllByTestId(/^hora-\d+$/).length).toBe(0);
    expect(screen.queryAllByTestId(/^choghadia-\d+$/).length).toBe(0);
  });

  it("部分取数：仅给 panchaka 时余数照实渲染（不因缺其他块而停渲染）", () => {
    render(<VedicMuhurtaPanel jyotish={{ muhurta: { panchaka: muh.panchaka } }} />);
    expect(screen.getByTestId("muhurta-panchaka-remainder")).toHaveTextContent(String(muh.panchaka.remainder));
    expect(screen.getByTestId("muhurta-birth-section")).toHaveTextContent("当前盘面暂未生成出生须臾");
    expect(screen.queryByTestId("muhurta-birth-name")).toBeNull();
  });
});

describe("VedicPanchangaPanel 五支（Rust jyotish.panchanga 真值接线）", () => {
  it("渲染原生 panchanga：tithi / vara / nakshatra(含 pada) / yoga / karana / 日出", () => {
    const pan = realJyotish.panchanga;
    render(<VedicPanchangaPanel jyotish={realJyotish} />);
    const root = screen.getByTestId("vedic-panchanga-panel");
    expect(root).toHaveTextContent(`${pan.tithi.index}. ${pan.tithi.name}`);
    expect(root).toHaveTextContent(pan.tithi.paksha);
    expect(root).toHaveTextContent(`${pan.vara.label} · ${pan.vara.name}`);
    expect(root).toHaveTextContent(pan.vara.lord.label);
    expect(root).toHaveTextContent(`${pan.nakshatra.index}. ${pan.nakshatra.name} · ${pan.nakshatra.label}`);
    expect(root).toHaveTextContent(`第 ${pan.nakshatra.pada} pada`);
    expect(root).toHaveTextContent(pan.nakshatra.lord);
    expect(root).toHaveTextContent(`${pan.yoga.index}. ${pan.yoga.name}`);
    expect(root).toHaveTextContent(`${pan.karana.index}. ${pan.karana.name}`);
    expect(screen.getByTestId("panchanga-sunrise")).toHaveTextContent(pan.sunrise);
  });

  it("panchanga 整块缺失时显示「未取数」，且不出现任何编造的五支取值", () => {
    render(<VedicPanchangaPanel jyotish={{}} />);
    const root = screen.getByTestId("vedic-panchanga-panel");
    expect(screen.getByRole("status")).toHaveTextContent("当前盘面暂未生成五支（Panchanga）数据");
    expect(root).not.toHaveTextContent("Panchami");
    expect(root).not.toHaveTextContent("Monday");
    expect(root).not.toHaveTextContent("Dhanishta");
    expect(root).not.toHaveTextContent("Siddhi");
    expect(root).not.toHaveTextContent(/\d{2}:\d{2}:\d{2}/);
  });

  it("缺少 jyotish 时同样只显示未取数", () => {
    render(<VedicPanchangaPanel />);
    expect(screen.getByRole("status")).toHaveTextContent("当前盘面暂未生成五支（Panchanga）数据");
  });

  it("部分字段缺失：已有真值照常渲染，缺失项显示未取数，不回退固定值", () => {
    render(<VedicPanchangaPanel jyotish={{ panchanga: { tithi: { index: 5, name: "Panchami", paksha: "Shukla", progress: 0.02618309372146636 } } }} />);
    const root = screen.getByTestId("vedic-panchanga-panel");
    expect(root).toHaveTextContent("5. Panchami");
    expect(screen.getByTestId("panchanga-vara")).toHaveTextContent("暂无数据");
    expect(screen.getByTestId("panchanga-nakshatra")).toHaveTextContent("暂无数据");
    expect(screen.getByTestId("panchanga-yoga")).toHaveTextContent("暂无数据");
    expect(screen.getByTestId("panchanga-karana")).toHaveTextContent("暂无数据");
    expect(screen.getByTestId("panchanga-sunrise")).toHaveTextContent("暂无数据");
    expect(root).not.toHaveTextContent("Monday");
    expect(root).not.toHaveTextContent("Dhanishta");
  });
});

describe("VedicPanchangaPanel 月宿属性（原生 detail 表真值接线）", () => {
  const detail = realJyotish.panchanga.nakshatra.detail;

  it("逐属性渲染原生 detail：种姓/品性/兽相/神格/性向/元素等", () => {
    render(<VedicPanchangaPanel jyotish={realJyotish} />);
    for (const key of [
      "sanskrit", "labelCn", "varna", "gana", "yoniAnimal", "deity", "activity", "facing", "windDir",
      "element", "gender", "purushartha", "gunas", "bodyPart", "symbol", "lord", "rangeStart", "rangeEnd",
    ] as const) {
      expect(screen.getByTestId(`nak-detail-${key}`)).toHaveTextContent(String(detail[key]));
    }
    expect(screen.getByTestId("nak-detail-varna")).toHaveTextContent("奴僕");
    expect(screen.getByTestId("nak-detail-gana")).toHaveTextContent("鬼");
    expect(screen.getByTestId("nak-detail-yoniAnimal")).toHaveTextContent("狮");
  });

  it("detail 缺失时属性表显示未取数，且不出现任何属性行", () => {
    render(<VedicPanchangaPanel jyotish={{ panchanga: { ...realJyotish.panchanga, nakshatra: { index: 23, name: "Dhanishta", label: "虚", pada: 4, lord: "Mars" } } }} />);
    expect(screen.getByTestId("nak-detail-status")).toHaveTextContent("当前盘面暂未生成月宿属性详情");
    expect(screen.queryAllByTestId(/^nak-detail-/).length).toBe(1);
    expect(screen.queryByTestId("nak-detail-varna")).toBeNull();
    expect(screen.getByTestId("panchanga-nakshatra")).toHaveTextContent("Dhanishta");
  });

  it("属性个别键缺失时逐行显示未取数，不补造该属性", () => {
    render(<VedicPanchangaPanel jyotish={{ panchanga: { ...realJyotish.panchanga, nakshatra: { ...realJyotish.panchanga.nakshatra, detail: { varna: "婆罗门", gana: "人" } } } }} />);
    expect(screen.getByTestId("nak-detail-varna")).toHaveTextContent("婆罗门");
    expect(screen.getByTestId("nak-detail-gana")).toHaveTextContent("人");
    expect(screen.getByTestId("nak-detail-yoniAnimal")).toHaveTextContent("暂无数据");
    expect(screen.getByTestId("nak-detail-deity")).toHaveTextContent("暂无数据");
    expect(screen.getByTestId("nak-detail-deity")).not.toHaveTextContent("Vasus");
  });
});

describe("VedicPlanetDetailPanel 星曜明细（宿/pada/karaka + Vimśopaka 20 分力）", () => {
  it("首屏精简行保留真实星位，展开后仍能查阅完整资料", () => {
    render(<VedicPlanetDetailPanel jyotish={realJyotish} />);
    const summary = screen.getByRole("table", { name: "行星表" });
    const sun = within(summary).getByRole("row", { name: /太阳/ });
    expect(sun).toHaveTextContent("射手 16°45′");
    expect(sun).toHaveTextContent("Purva Ashadha-2");
    expect(sun).toHaveTextContent("AmK");
    fireEvent.click(screen.getByText("展开星曜完整资料"));
    expect(screen.getByTestId("planet-row-Sun")).toBeVisible();
    expect(screen.getByTestId("planet-row-Sun")).toHaveTextContent("黄经 256.75°");
  });

  it("渲染原生宿位行：宿名/pada/宿主来自 jyotish.nakshatras", () => {
    const j = realJyotish;
    render(<VedicPlanetDetailPanel jyotish={j} />);
    const sunNak = j.nakshatras.Sun;
    const sunRow = screen.getByTestId("planet-row-Sun");
    expect(sunRow).toHaveTextContent(`${sunNak.name} · ${sunNak.label}`);
    expect(sunRow).toHaveTextContent(`第 ${sunNak.pada} pada`);
    expect(sunRow).toHaveTextContent(sunNak.lord);
    expect(screen.getByTestId("planet-row-Asc")).toHaveTextContent(j.nakshatras.Asc.name);
    const sunState = j.strengths.planetaryStates.find((s: any) => s.id === "Sun");
    expect(sunRow).toHaveTextContent(sunState.signLabel);
    expect(sunRow).toHaveTextContent(`${sunState.lon.toFixed(2)}°`);
    expect(sunRow).toHaveTextContent(`第 ${sunState.house} 宫`);
  });

  it("karaka 列来自 jyotish.jaimini.charaKarakas 真值", () => {
    const j = realJyotish;
    render(<VedicPlanetDetailPanel jyotish={j} />);
    const byPlanet: Record<string, any> = {};
    j.jaimini.charaKarakas.forEach((row: any) => { byPlanet[row.planet] = row; });
    expect(screen.getByTestId("planet-row-Saturn")).toHaveTextContent(byPlanet.Saturn.karakaLabel);
    expect(screen.getByTestId("planet-row-Sun")).toHaveTextContent(byPlanet.Sun.karakaLabel);
    const venusRow = screen.getByTestId("planet-row-Venus");
    if (!byPlanet.Venus) {
      expect(venusRow).toHaveTextContent("暂无数据");
      expect(venusRow).not.toHaveTextContent(/AK|AmK|BK|MK|PiK|PK|GK|DK/);
    }
  });

  it("Vimśopaka 20 分力表来自 shadbalaBphs[planet].vimsopaka 真值", () => {
    const j = realJyotish;
    render(<VedicPlanetDetailPanel jyotish={j} />);
    const vims = j.shadbalaBphs.Sun.vimsopaka;
    for (const group of ["shadvarga", "saptavarga", "dasavarga", "shodasavarga"] as const) {
      const cell = screen.getByTestId(`vimsopaka-Sun-${group}`);
      expect(cell).toHaveTextContent(String(vims[group].total));
      expect(cell).toHaveTextContent(String(vims[group].max));
    }
    expect(screen.getByTestId("vimsopaka-Mars-shadvarga")).toHaveTextContent(String(j.shadbalaBphs.Mars.vimsopaka.shadvarga.total));
  });

  it("整块缺失（无 nakshatras / strengths / shadbalaBphs）时显示未取数，不出现编造星曜", () => {
    render(<VedicPlanetDetailPanel jyotish={{}} />);
    expect(screen.getByRole("status")).toHaveTextContent("当前盘面暂缺星曜宿位与强度明细");
    expect(screen.queryByTestId("planet-row-Sun")).toBeNull();
    expect(screen.queryByTestId("planet-row-Asc")).toBeNull();
    expect(screen.queryByTestId("vimsopaka-Sun-shadvarga")).toBeNull();
  });

  it("部分取数：已有真值渲染，缺失列/表显示未取数，不回退示例值", () => {
    render(<VedicPlanetDetailPanel jyotish={{ nakshatras: { Moon: { index: 4, name: "Rohini", label: "毕", lord: "Moon", pada: 2 } }, shadbalaBphs: { Sun: { vimsopaka: { shadvarga: { total: 6.5, max: 20 } } } } }} />);
    const moonRow = screen.getByTestId("planet-row-Moon");
    expect(moonRow).toHaveTextContent("Rohini");
    expect(moonRow).toHaveTextContent("第 2 pada");
    expect(moonRow).toHaveTextContent("暂无数据");
    expect(moonRow).not.toHaveTextContent(/\d+\.\d{2}°/);
    expect(screen.queryByTestId("planet-row-Sun")).toBeNull();
    expect(screen.getByTestId("vimsopaka-Sun-shadvarga")).toHaveTextContent("6.5");
    expect(screen.getByTestId("vimsopaka-Sun-saptavarga")).toHaveTextContent("暂无数据");
    expect(screen.queryByTestId("vimsopaka-Moon-shadvarga")).toBeNull();
  });
});

describe("VedicPlanetDetailPanel Vimśopaka 逐分盘明细（perChart 原生真值）", () => {
  const REAL_SUN_SHADVARGA_PERCHART = {
    "1": { dignity: "adhimitra", contribution: 3 }, "2": { dignity: "adhimitra", contribution: 1 },
    "3": { dignity: "adhimitra", contribution: 2 }, "9": { dignity: "neutral", contribution: 0.8333 },
    "12": { dignity: "adhimitra", contribution: 1 }, "30": { dignity: "enemy", contribution: 0.0833 },
  };

  it("默认展示原生首个曜与首个分组的分盘清单（键即原生 perChart 键）", () => {
    const perChart = realJyotish.shadbalaBphs.Sun.vimsopaka.shadvarga.perChart;
    const keys = Object.keys(perChart);
    render(<VedicPlanetDetailPanel jyotish={realJyotish} />);
    expect(screen.getAllByTestId(/^vimchart-row-/).length).toBe(keys.length);
    for (const key of keys) {
      const row = screen.getByTestId(`vimchart-row-Sun-shadvarga-${key}`);
      expect(row).toHaveTextContent(`D${key}`);
      expect(row).toHaveTextContent("暂无数据");
    }
    expect(screen.getAllByTestId(/^vimchart-group-/).length).toBe(Object.keys(realJyotish.shadbalaBphs.Sun.vimsopaka).length);
    expect(screen.getAllByTestId(/^vimchart-opt-/).length).toBe(7);
  });

  it("perChart 提供的 dignity/contribution 逐项照实渲染（原生 Rust 输出快照）", () => {
    render(<VedicPlanetDetailPanel jyotish={{ shadbalaBphs: { Sun: { vimsopaka: { shadvarga: { total: 6.5, max: 20, perChart: REAL_SUN_SHADVARGA_PERCHART } } } } }} />);
    expect(screen.getByTestId("vimchart-row-Sun-shadvarga-1")).toHaveTextContent("D1");
    expect(screen.getByTestId("vimchart-row-Sun-shadvarga-1")).toHaveTextContent("adhimitra");
    expect(screen.getByTestId("vimchart-row-Sun-shadvarga-1")).toHaveTextContent("3");
    expect(screen.getByTestId("vimchart-dignity-Sun-shadvarga-9")).toHaveTextContent("neutral");
    expect(screen.getByTestId("vimchart-contribution-Sun-shadvarga-9")).toHaveTextContent("0.8333");
    expect(screen.getByTestId("vimchart-contribution-Sun-shadvarga-30")).toHaveTextContent("0.0833");
    expect(screen.getByTestId("vimchart-row-Sun-shadvarga-30")).toHaveTextContent("enemy");
    expect(screen.getByTestId("vimchart-summary")).toHaveTextContent("6.5");
    expect(screen.getByTestId("vimchart-summary")).toHaveTextContent("20");
  });

  it("分组与曜切换：切到原生其他曜/分组后展示其 perChart", () => {
    render(<VedicPlanetDetailPanel jyotish={realJyotish} />);
    const moonShadvarga = realJyotish.shadbalaBphs.Moon.vimsopaka.shadvarga.perChart;
    fireEvent.click(screen.getByTestId("vimchart-opt-Moon"));
    expect(screen.getAllByTestId(/^vimchart-row-/).length).toBe(Object.keys(moonShadvarga).length);
    expect(screen.getByTestId("vimchart-row-Moon-shadvarga-1")).toBeInTheDocument();
    expect(screen.queryByTestId("vimchart-row-Sun-shadvarga-1")).toBeNull();
    const sunShodasavarga = realJyotish.shadbalaBphs.Sun.vimsopaka.shodasavarga.perChart;
    fireEvent.click(screen.getByTestId("vimchart-opt-Sun"));
    fireEvent.click(screen.getByTestId("vimchart-group-shodasavarga"));
    expect(screen.getAllByTestId(/^vimchart-row-/).length).toBe(Object.keys(sunShodasavarga).length);
    expect(screen.getByTestId("vimchart-row-Sun-shodasavarga-60")).toHaveTextContent("D60");
  });

  it("vimsopaka 存在但 perChart 缺失时，逐分盘分区显示未取数", () => {
    render(<VedicPlanetDetailPanel jyotish={{ shadbalaBphs: { Sun: { vimsopaka: { shadvarga: { total: 6.5, max: 20 } } } } }} />);
    expect(screen.getByTestId("vimsopaka-Sun-shadvarga")).toHaveTextContent("6.5");
    expect(screen.getByTestId("vimchart-section")).toHaveTextContent("当前盘面暂未生成该曜该组的逐分盘明细");
    expect(screen.queryAllByTestId(/^vimchart-row-/).length).toBe(0);
  });

  it("vimsopaka 整块缺失时，逐分盘分区显示未取数，不编造分盘档位", () => {
    render(<VedicPlanetDetailPanel jyotish={{ nakshatras: { Moon: { index: 4, name: "Rohini", label: "毕", lord: "Moon", pada: 2 } }, shadbalaBphs: { Sun: { totalVirupa: 380 } } }} />);
    expect(screen.getByTestId("vimchart-section")).toHaveTextContent("当前盘面暂缺 Vimśopaka 逐分盘明细");
    expect(screen.queryAllByTestId(/^vimchart-row-/).length).toBe(0);
    expect(screen.queryAllByTestId(/^vimchart-opt-/).length).toBe(0);
  });
});
