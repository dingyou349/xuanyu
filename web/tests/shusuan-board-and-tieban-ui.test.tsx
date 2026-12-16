import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { chooseSelectOption } from "./helpers/select";
import { ShuSuanBoard } from "../src/renderers/shusuan/ShuSuanBoard";
import { ShuSuanOptionsPanel } from "../src/renderers/shusuan/ShuSuanOptionsPanel";
import { TiebanFrameworkPanel } from "../src/renderers/shusuan/TiebanFrameworkPanel";
import { buildShaoziPrefill, ShaoziNativePanel } from "../src/renderers/shusuan/ShaoziNativePanel";
import { METAPHYSICAL_REALMS, TECHNIQUE_METADATA } from "../src/domainRegistry";
import { __resetTechniqueSnapshots, loadTechniqueSnapshot } from "../src/ai/techniqueSnapshots";

const BASE_BIRTH_2003 = { date: "2003-11-28", time: "16:30:25", gender: "male" };
const TEST_PILLARS = { year: "乙丑", month: "己卯", day: "壬申", hour: "丁未" };

afterEach(() => {
  cleanup();
  __resetTechniqueSnapshots();
  localStorage.removeItem("xuanyu.shusuan.settings.v1");
});

describe("数算工作台九大门派与主邵子铁板盘面", () => {
  const case2003 = {
    kind: "shusuan", name: "邵子案例", params: { ...BASE_BIRTH_2003, ke: "初刻" },
    result: { dateStr: BASE_BIRTH_2003.date, timeStr: BASE_BIRTH_2003.time, gender: "男" },
  };

  describe("ShuSuanBoard · 数算工作台九大门派（未取得原版实算前拒绝示例盘）", () => {
    it("默认邵子神数并显示 9 技法 Rail，同时明确拒绝示例条文与固定卦名", () => {
      render(<ShuSuanBoard chart={case2003} />);
      const selected = screen.getByRole("tab", { name: "邵子神数" });
      expect(selected).toHaveAttribute("aria-selected", "true");
      const activePanel = screen.getByRole("tabpanel", { name: "邵子神数" });
      expect(selected).toHaveAttribute("aria-controls", activePanel.id);
      expect(activePanel).toContainElement(screen.getByLabelText("邵子神数盘面"));
      for (const label of ["铁板神数", "鬼谷分定经", "北极神数", "南极神数", "蠢子数", "邵子参评数", "河洛理数", "神数正传"]) {
        expect(screen.getByRole("tab", { name: label })).toBeVisible();
      }
      expect(screen.getByLabelText("邵子神数盘面")).toBeVisible();
      expect(screen.getAllByText(/暂无数据|请完善下方生辰/).length).toBeGreaterThan(0);
      for (const fabricated of ["1221", "4165", "5165", "白玉离垢格", "夬", "花开棠棣各芬芳", "坎 摘象人元吉", "癸未", "分定断语六章"]) {
        expect(screen.queryByText(new RegExp(fabricated))).toBeNull();
      }
    });

    it("铁板神数页签渲染真实框架层（原版可复原框架），且不出现伪造条文", () => {
      render(<ShuSuanBoard chart={case2003} />);
      fireEvent.click(screen.getByRole("tab", { name: "铁板神数" }));
      expect(screen.getByRole("tab", { name: "铁板神数" })).toHaveAttribute("aria-selected", "true");
      const panel = screen.getByLabelText("铁板神数框架层");
      expect(screen.getByRole("tabpanel", { name: "铁板神数" })).toContainElement(panel);
      expect(panel).toBeVisible();
      expect(panel.textContent).toMatch(/暂无数据|可复原框架层/);
      expect(screen.queryByText(/4165|5165|兄弟八人/)).toBeNull();
    });

    it("切换鬼谷分定经：原生源面板展示真实四柱、命格与六部古歌", () => {
      render(<ShuSuanBoard chart={{
        ...case2003, kind: "fendjing",
        result: {
          title: "鬼谷分定经", engine: "kinastro-fendjing", dateStr: "2003-11-28", timeStr: "16:30:25", gender: "男", timezoneText: "UTC+8",
          pillars: [{ key: "year", label: "年柱", ganzhi: "癸未" }, { key: "month", label: "月柱", ganzhi: "甲子" }, { key: "day", label: "日柱", ganzhi: "乙丑" }, { key: "hour", label: "时柱", ganzhi: "丙申" }],
          sections: [{ title: "起盘", rows: [{ label: "起盘时间", value: "2003-11-28 16:30:25" }] }],
          fendjing: { twoGanKey: "癸丙", minggeName: "白玉离垢格", minggeText: "真实命格诗", judgment: "真实判断", dataSize: 100, sections: { foundation: "真实基业", siblings: "真实兄弟" } },
          snapshot: ["[起盘]", "起盘时间：2003-11-28 16:30:25"].join(String.fromCharCode(10)),
        },
      }} />);
      expect(screen.getByRole("tab", { name: "鬼谷分定经" })).toHaveAttribute("aria-selected", "true");
      const panel = screen.getByLabelText("鬼谷分定经盘面");
      expect(panel).toBeVisible();
      expect(panel.textContent).toContain("白玉离垢格");
      expect(panel.textContent).toContain("真实基业");
      expect(panel.textContent).toContain("癸未");
    });

    it("鬼谷分定经结果缺段时显式未取数，不显示示例盘", () => {
      render(<ShuSuanBoard chart={case2003} />);
      fireEvent.click(screen.getByRole("tab", { name: "鬼谷分定经" }));
      expect(screen.getByText(/鬼谷分定经暂无排盘结果/)).toBeVisible();
      expect(screen.queryByText(/白玉离垢格|癸甲/)).toBeNull();
    });

    it("chart.kind 变化时 Rail 即时联动（参评 → 南极 → 北极）", () => {
      const make = (kind: string, name: string) => ({ kind, name, params: BASE_BIRTH_2003, result: { dateStr: BASE_BIRTH_2003.date, timeStr: BASE_BIRTH_2003.time } });
      const { rerender } = render(<ShuSuanBoard chart={make("canping", "参评案例")} />);
      expect(screen.getByRole("tab", { name: "邵子参评数" })).toHaveAttribute("aria-selected", "true");
      rerender(<ShuSuanBoard chart={make("nanji", "南极案例")} />);
      expect(screen.getByRole("tab", { name: "南极神数" })).toHaveAttribute("aria-selected", "true");
      rerender(<ShuSuanBoard chart={make("beiji", "北极案例")} />);
      expect(screen.getByRole("tab", { name: "北极神数" })).toHaveAttribute("aria-selected", "true");
    });

    it("切换技法时触发 onSelectSchool 回调与状态更新", () => {
      let selectedSchool = "";
      render(<ShuSuanBoard chart={case2003} onSelectSchool={(school) => { selectedSchool = school; }} />);
      fireEvent.click(screen.getByRole("tab", { name: "河洛理数" }));
      expect(screen.getByRole("tab", { name: "河洛理数" })).toHaveAttribute("aria-selected", "true");
      expect(selectedSchool).toBe("heluo");
    });
  });

  describe("主邵子参考入口", () => {
    const main = {
      kind: "shaozi", params: { date: "1990-01-01", time: "12:00:00", zone: "+08:00", gender: "male" },
      result: {
        dateStr: "1990-01-01", timeStr: "12:00:00",
        shaozi: { tiaowenId: "2771", guaName: "大畜", yearDigit: 2, monthDigit: 7, dayDigit: 7, hourDigit: 1, tiaowenText: "参考主邵子条文" },
        full: { base_number: 34, key: { 名稱: "震 泰爻", 說明: "钥匙正文" } },
        sections: [{ title: "四位起数", rows: [{ label: "条文号", value: "2771" }] }, { title: "条文", rows: [{ label: "条文", value: "参考主邵子条文" }] }],
        snapshot: "主邵子完整正文",
      },
    };

    it("时间步进立即提交，隐藏地点时仍可更改时区", () => {
      const recalculate = vi.fn();
      render(<ShuSuanBoard chart={main} onRecalculate={recalculate} />);
      fireEvent.click(screen.getByRole("button", { name: "数算时间向后" }));
      expect(recalculate).toHaveBeenLastCalledWith(expect.objectContaining({ date: "1990-01-01", time: "12:04:00", zone: "+08:00" }));
      fireEvent.click(screen.getByRole("button", { name: "数算时间" }));
      chooseSelectOption("时区", "+02:00");
      expect(recalculate).toHaveBeenLastCalledWith(expect.objectContaining({ date: "1990-01-01", time: "12:04:00", zone: "+02:00" }));
    });

    it("消费出生主盘的四位起数和条文，不要求正传父母年龄", () => {
      render(<ShuSuanBoard chart={main} />);
      const panel = screen.getByLabelText("邵子神数盘面");
      expect(panel).toHaveTextContent("2771");
      expect(panel).toHaveTextContent("2 / 7 / 7 / 1");
      expect(panel).toHaveTextContent("震 泰爻");
      expect(screen.queryByLabelText("邵子父龄")).toBeNull();
      fireEvent.click(screen.getByRole("tab", { name: "条文" }));
      expect(screen.getByRole("tabpanel", { name: "条文" })).toHaveTextContent("参考主邵子条文");
    });

    it("信息页按参考分组展示钥匙与元会运世，概览只取前四段", () => {
      const sections = [
        { title: "起盘", rows: [{ label: "时间", value: "起盘信息" }] }, { title: "四柱", rows: [{ label: "年柱", value: "己巳" }] },
        { title: "四位起数", rows: [{ label: "条文号", value: "2771" }] }, { title: "河洛纳音", rows: [{ label: "纳音", value: "大林木" }] },
        { title: "完整结构", rows: [{ label: "基础数", value: "34" }] }, { title: "64钥匙", rows: [{ label: "说明", value: "钥匙详细说明" }] },
        { title: "元会运世", rows: [{ label: "周期", value: "元会周期" }] }, { title: "条文", rows: [{ label: "基础条文", value: "主邵子正文" }] },
      ];
      render(<ShuSuanBoard chart={{ ...main, result: { ...main.result, sections } }} />);
      const info = screen.getByLabelText("数算信息");
      expect(info).toHaveTextContent("大林木");
      expect(info).not.toHaveTextContent("钥匙详细说明");
      fireEvent.click(within(info).getByRole("tab", { name: "起数" }));
      expect(info).toHaveTextContent("钥匙详细说明");
      expect(info).not.toHaveTextContent("元会周期");
      fireEvent.click(within(info).getByRole("tab", { name: "条文" }));
      expect(info).toHaveTextContent("主邵子正文");
      expect(info).toHaveTextContent("钥匙详细说明");
      expect(info).toHaveTextContent("元会周期");
    });

    it("起盘保留合法逐柱覆写并清除关闭后的旧覆写", async () => {
      let patch: any;
      render(<ShuSuanBoard chart={main} onRecalculate={value => { patch = value; }} />);
      chooseSelectOption("四柱覆写", "手动覆写");
      fireEvent.change(screen.getByLabelText("四柱覆写年柱"), { target: { value: "甲子" } });
      fireEvent.click(screen.getByRole("button", { name: "起盘" }));
      expect(patch.options.yearGz).toBe("甲子");
      chooseSelectOption("四柱覆写", "自动换算");
      fireEvent.click(screen.getByRole("button", { name: "起盘" }));
      expect(patch.options.yearGz).toBeUndefined();
    });
  });

  it.each(["shaozi", "tieban"])("%s 无盘时只显示概览页签", kind => {
    render(<ShuSuanBoard chart={{ kind, params: {}, result: {} }} />);
    expect(within(screen.getByLabelText("数算信息")).getAllByRole("tab").map(tab => tab.textContent)).toEqual(["概览"]);
  });

  it("铁板算盘法不显示空宫位，宫位和条文页收录动态宫位与十二宫条文", () => {
    const base = { kind: "tieban", params: { date: "1990-01-01", time: "12:00:00", zone: "+08:00", gender: "male" } };
    const suanpan = {
      tieban: { method: "suanpan", methodLabel: "算盘打数" },
      sections: [
        { title: "起盘", rows: [] }, { title: "四柱", rows: [] },
        { title: "算盘定部", rows: [{ label: "算盘总数", value: 2030 }, { label: "天干合计", value: 2000 }, { label: "地支合计", value: 30 }, { label: "岁君加数", value: 0 }] },
        { title: "条文", rows: [{ label: "条文编号", value: "2030甲" }, { label: "条文", value: "算盘正文" }] }, { title: "大运", rows: [] },
      ],
    };
    const view = render(<ShuSuanBoard chart={{ ...base, result: suanpan }} />);
    const board = within(screen.getByRole("main", { name: "铁板神数盘面" }));
    expect(board.getAllByText("2030甲")[0]).toBeVisible();
    expect(board.getAllByText("算盘正文")[0]).toBeVisible();
    expect(board.getByText("2000 + 30 + 0")).toBeVisible();
    expect(board.queryByRole("region", { name: "宫位条文" })).toBeNull();
    let info = screen.getByLabelText("数算信息");
    expect(within(info).queryByRole("tab", { name: "宫位" })).toBeNull();
    expect(within(info).getByRole("tab", { name: "框架" })).toBeVisible();
    const kunji = {
      tieban: { method: "kunji", methodLabel: "扣入法" },
      sections: [
        { title: "起盘", rows: [] }, { title: "四柱", rows: [] },
        { title: "神数号码", rows: [{ label: "铁板号码", value: 1234 }, { label: "坤集条文号", value: 5678 }] },
        { title: "子女宫", rows: [{ label: "子女", value: "动态宫位内容" }] },
        { title: "十二宫条文", rows: [{ label: "子女宫", value: "辰｜0314｜十二宫正文" }] },
        { title: "条文", rows: [{ label: "主条文", value: "扣入正文" }, { label: "足本条文", value: "扣入足本" }] },
      ],
    };
    view.rerender(<ShuSuanBoard chart={{ ...base, result: kunji }} />);
    expect(board.getAllByText("5678")[0]).toBeVisible();
    expect(board.getAllByText("扣入足本")[0]).toBeVisible();
    expect(within(board.getByRole("region", { name: "宫位条文" })).getByText("0314")).toBeVisible();
    info = screen.getByLabelText("数算信息");
    fireEvent.click(within(info).getByRole("tab", { name: "宫位" }));
    expect(info).toHaveTextContent("动态宫位内容");
    expect(info).toHaveTextContent("十二宫正文");
    fireEvent.click(within(info).getByRole("tab", { name: "条文" }));
    expect(info).toHaveTextContent("扣入正文");
    expect(info).toHaveTextContent("十二宫正文");
  });

  for (const kind of ["shaozi", "tieban"]) {
    it(kind + "拒绝阴阳不配干支并在修正后允许起盘", () => {
      let calls = 0;
      render(<ShuSuanBoard chart={{ kind, params: { date: "1990-01-01", time: "12:00:00", zone: "+08:00", gender: "male" }, result: {} }} onRecalculate={() => { calls += 1; }} />);
      chooseSelectOption("四柱覆写", "手动覆写");
      fireEvent.change(screen.getByLabelText("四柱覆写年柱"), { target: { value: "甲丑" } });
      fireEvent.click(screen.getByRole("button", { name: "起盘" }));
      expect(calls).toBe(0);
      expect(screen.getByRole("alert")).toHaveTextContent("六十甲子");
      fireEvent.change(screen.getByLabelText("四柱覆写年柱"), { target: { value: "甲子" } });
      expect(calls).toBe(1);
    });
  }
});

describe("数算栏独立归集测试 · 1:1 对齐星阙端分类规范", () => {
  it("1. METAPHYSICAL_REALMS 具备独立的'数算'主栏目，且九大技法全部归于数算栏", () => {
    const shusuanRealm = METAPHYSICAL_REALMS.find((r) => r.id === "shusuan");
    expect(shusuanRealm).toBeDefined();
    expect(shusuanRealm?.badge).toBe("数");
    expect(shusuanRealm?.shortName).toBe("数算");
    const nineTechniques = ["shaozi", "tieban", "fendjing", "beiji", "nanji", "chunzi", "canping", "heluo", "zhengchuan"];
    nineTechniques.forEach((k) => expect(TECHNIQUE_METADATA[k]?.realm).toBe("shusuan"));
    const fateRealm = METAPHYSICAL_REALMS.find((r) => r.id === "fate");
    expect(fateRealm).toBeDefined();
    const fateKinds = fateRealm!.clusters.flatMap((c) => c.kinds);
    nineTechniques.forEach((k) => expect(fateKinds).not.toContain(k));
  });
});

describe("铁板刻制 · 本版不提供的刻制不得静默映射", () => {
  it("左栏禁用明初刻/宋九刻并标注本版不提供", async () => {
    render(<ShuSuanOptionsPanel activeSchool="tieban" gender="male" setGender={vi.fn()} tiebanKeSystem="清八刻" setTiebanKeSystem={vi.fn()} />);
    fireEvent.click(screen.getByRole("combobox", { name: "刻制" }));
    const mingchu = await screen.findByRole("option", { name: /明初刻/ }), songjiu = screen.getByRole("option", { name: /宋九刻/ });
    expect(mingchu).toHaveAttribute("aria-disabled", "true");
    expect(songjiu).toHaveAttribute("aria-disabled", "true");
    expect(mingchu).toHaveTextContent("本版不提供");
    expect(songjiu).toHaveTextContent("本版不提供");
    for (const value of ["清八刻", "明百刻", "十二刻斗宫"]) expect(screen.getByRole("option", { name: value })).not.toHaveAttribute("aria-disabled", "true");
  });

  it("真实登记的清八刻不产生「未登记」假告警（内部显示名带朝代前缀）", () => {
    render(<TiebanFrameworkPanel pillars={TEST_PILLARS} opts={{ school: "south", keSystem: "qing8", ke: 1, gender: 1, birthYear: 1985 }}
      requestedKeSystemLabel="清八刻" pillarSourceLabel="本地八字历法引擎换算" />);
    const panel = screen.getByLabelText("铁板神数框架层");
    expect(panel.textContent).toContain("清制·八刻");
    expect(panel.textContent).not.toContain("未在框架层登记");
    expect(panel.textContent).not.toContain("未接线");
  });

  it("即使外部强行传入明初刻，框架面板也明确提示本版不提供而非冒充清八刻", () => {
    render(<TiebanFrameworkPanel pillars={TEST_PILLARS} opts={{ school: "south", keSystem: "qing8", ke: 1, gender: 1, birthYear: 1985 }}
      requestedKeSystemLabel="明初刻" pillarSourceLabel="手动覆写（四柱全覆写）" />);
    const panel = screen.getByLabelText("铁板神数框架层");
    for (const text of ["明初刻", "当前暂不支持「明初刻」", "仅提供清八刻、明百刻、十二刻斗宫三制", "清制·八刻"]) expect(panel.textContent).toContain(text);
  });
});

describe("铁板框架层与四柱来源", () => {
  const baseChart = { kind: "tieban", params: { ...BASE_BIRTH_2003, zone: "+08:00" }, result: {} } as any;

  describe("铁板框架层 · 四柱来源", () => {
    it("result 为空时用本地八字历法引擎推导真实四柱并起框架", () => {
      render(<ShuSuanBoard chart={baseChart} />);
      const panel = screen.getByLabelText("铁板神数框架层");
      for (const s of ["癸未", "癸亥", "乙巳", "甲申", "八字历法换算"]) expect(panel.textContent).toContain(s);
      expect(panel.textContent).not.toContain("暂无数据（四柱缺失）");
    });

    it("四柱覆写优先于推导结果，并如实标注来源", () => {
      render(<ShuSuanBoard chart={baseChart} />);
      chooseSelectOption("四柱覆写", "手动覆写");
      for (const [label, val] of [["四柱覆写年柱", "甲子"], ["四柱覆写月柱", "乙丑"], ["四柱覆写日柱", "丙寅"], ["四柱覆写时柱", "丁卯"]]) {
        fireEvent.change(screen.getByLabelText(label), { target: { value: val } });
      }
      const panel = screen.getByLabelText("铁板神数框架层");
      for (const s of ["甲子", "乙丑", "丙寅", "丁卯", "手动覆写（四柱全覆写）"]) expect(panel.textContent).toContain(s);
      expect(panel.textContent).not.toContain("癸未");
    });

    it("非法/留空覆写柱逐柱回退自动值（与原版 normalizeGanzhiInput 同口径）", () => {
      render(<ShuSuanBoard chart={baseChart} />);
      chooseSelectOption("四柱覆写", "手动覆写");
      for (const [label, val] of [["四柱覆写年柱", "XX"], ["四柱覆写月柱", "乙丑"], ["四柱覆写日柱", "丙寅"], ["四柱覆写时柱", "丁卯"]]) {
        fireEvent.change(screen.getByLabelText(label), { target: { value: val } });
      }
      const panel = screen.getByLabelText("铁板神数框架层");
      expect(panel.textContent).toContain("手动覆写 3 柱，其余按自动换算");
      expect(panel.textContent).toContain("癸未");
    });

    it("主铁板框架保持独立，不展示或导出正传本命与108年流年", () => {
      render(<ShuSuanBoard chart={baseChart} />);
      const panel = screen.getByLabelText("铁板神数框架层");
      expect(panel).toHaveTextContent("太玄配数");
      expect(panel).not.toHaveTextContent("正传完整起数");
      expect(panel).not.toHaveTextContent("本命条文");
      expect(panel).not.toHaveTextContent("108 年全");
      expect(loadTechniqueSnapshot("tieban")?.content || "").not.toContain("[正传·本命条文]");
    });

    it("缺日期/时刻时保持显式未取数，绝不补造四柱", () => {
      render(<ShuSuanBoard chart={{ kind: "tieban", params: {}, result: {} }} />);
      const panel = screen.getByLabelText("铁板神数框架层");
      expect(panel.textContent).toContain("暂无数据");
      expect(panel.textContent).not.toContain("癸未");
    });
  });

  it("主盘 envelope 的四柱优先于本地历法，框架不另换四柱来源", () => {
    render(<ShuSuanBoard chart={{ ...baseChart, result: { tieban: { method: "kunji" }, pillars: [{ key: "year", ganzhi: "甲子" }, { key: "month", ganzhi: "丙寅" }, { key: "day", ganzhi: "甲子" }, { key: "hour", ganzhi: "甲子" }] } }} />);
    const panel = screen.getByLabelText("铁板神数框架层");
    expect(panel).toHaveTextContent("四柱来源：四柱历法排定");
    expect(panel).toHaveTextContent("甲子");
    expect(panel).not.toHaveTextContent("癸未");
  });
});

describe("邵子神数 · 本地历法预填", () => {
  const draw = (params: unknown, dateStr = "2003-11-28", timeStr = "16:30:25") =>
    render(<ShaoziNativePanel chart={{ params, result: {} }} dateStr={dateStr} timeStr={timeStr} gender="male" />);
  const inputValue = (label: string) => (screen.getByLabelText(label) as HTMLInputElement).value;

  it("从 date/time/gender 预填四柱、农历月日与闰月；父龄/母龄留空并标注补录", () => {
    draw(BASE_BIRTH_2003);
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
    for (const s of ["父龄", "母龄", "需补录"]) expect(status.textContent).toContain(s);
    expect((screen.getByLabelText("邵子元运") as HTMLSelectElement).value).toBe("");
  });

  it("chart.params 显式原版入参优先于本地推导（逐字段）", () => {
    const prefill = buildShaoziPrefill({ ...BASE_BIRTH_2003, pillars: ["甲子", "乙丑", "丙寅", "丁卯"], lunarMonth: 7, lunarDay: 8, isLeapMonth: true, fatherAge: 31, motherAge: 29, yuan: "xia" }, "male");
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
    const { rerender } = draw(BASE_BIRTH_2003);
    fireEvent.change(screen.getByLabelText("邵子年柱"), { target: { value: "甲子" } });
    expect(inputValue("邵子年柱")).toBe("甲子");
    rerender(<ShaoziNativePanel chart={{ params: { ...BASE_BIRTH_2003 }, result: {} }} dateStr="2003-11-28" timeStr="16:30:25" gender="male" />);
    expect(inputValue("邵子年柱")).toBe("甲子");
  });

  it("换盘时跟随新盘重新预填", () => {
    const { rerender } = draw(BASE_BIRTH_2003);
    fireEvent.change(screen.getByLabelText("邵子年柱"), { target: { value: "甲子" } });
    fireEvent.change(screen.getByLabelText("邵子农历月"), { target: { value: "1" } });
    rerender(<ShaoziNativePanel chart={{ params: { date: "1985-06-20", time: "08:00:00", gender: "male" }, result: {} }} dateStr="1985-06-20" timeStr="08:00:00" gender="male" />);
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
    expect(status.textContent).toContain("待补全");
  });
});
