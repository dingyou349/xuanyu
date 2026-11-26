import { chooseSelectOption } from "./helpers/select";
import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent, within } from "@testing-library/react";
import { ShuSuanBoard } from "../src/renderers/ShuSuanBoard";

/**
 * 数算工作台（严禁造假口径）：
 * 未取得原版 Rust 实算结果之前，不得显示示例命盘、固定条文或模拟运程。
 * 历史断言中的 1221 / 4165 / 白玉离垢格 等固定值来自面板兜底常量，均已停用。
 */
describe("ShuSuanBoard · 数算工作台九大门派（未取得原版实算前拒绝示例盘）", () => {
  const case2003 = {
    kind: "shusuan",
    name: "邵子案例",
    params: {
      date: "2003-11-28",
      time: "16:30:25",
      gender: "male",
      ke: "初刻",
    },
    result: {
      dateStr: "2003-11-28",
      timeStr: "16:30:25",
      gender: "男",
    },
  };

  it("默认邵子神数并显示 9 技法 Rail，同时明确拒绝示例条文与固定卦名", () => {
    render(<ShuSuanBoard chart={case2003} />);

    const selected = screen.getByRole("tab", { name: "邵子神数" });
    expect(selected).toHaveAttribute("aria-selected", "true");
    const activePanel = screen.getByRole('tabpanel', { name: '邵子神数' });
    expect(selected).toHaveAttribute('aria-controls', activePanel.id);
    expect(activePanel).toContainElement(screen.getByLabelText('邵子神数盘面'));
    for (const label of [
      "铁板神数", "鬼谷分定经", "北极神数", "南极神数",
      "蠢子数", "邵子参评数", "河洛理数", "神数正传",
    ]) {
      expect(screen.getByRole("tab", { name: label })).toBeVisible();
    }

    // 邵子神数已接线真实原生面板：原版入参未取数/未连接时只显示明确状态，不出现示例数值
    expect(screen.getByLabelText("邵子神数盘面")).toBeVisible();
    expect(screen.getAllByText(/未取数/).length).toBeGreaterThan(0);
    for (const fabricated of [
      "1221", "4165", "5165", "白玉离垢格", "夬",
      "花开棠棣各芬芳", "坎 摘象人元吉", "癸未", "分定断语六章",
    ]) {
      expect(screen.queryByText(new RegExp(fabricated))).toBeNull();
    }
  });

  it("铁板神数页签渲染真实框架层（原版可复原框架），且不出现伪造条文", () => {
    render(<ShuSuanBoard chart={case2003} />);
    const tiebanBtn = screen.getByRole("tab", { name: "铁板神数" });
    fireEvent.click(tiebanBtn);

    expect(screen.getByRole("tab", { name: "铁板神数" })).toHaveAttribute("aria-selected", "true");
    // 框架层已本地实算（184 组原版金标）；本例无原生四柱 → 面板显式未取数
    const panel = screen.getByLabelText("铁板神数框架层");
    expect(screen.getByRole('tabpanel', { name: '铁板神数' })).toContainElement(panel);
    expect(panel).toBeVisible();
    expect(panel.textContent).toMatch(/未取数|可复原框架层/);
    expect(screen.queryByText(/4165|5165|兄弟八人/)).toBeNull();
  });

  it("切换鬼谷分定经：原生源面板展示真实四柱、命格与六部古歌", () => {
    render(<ShuSuanBoard chart={{
      ...case2003,
      kind: "fendjing",
      result: {
        title: "鬼谷分定经", engine: "kinastro-fendjing",
        dateStr: "2003-11-28", timeStr: "16:30:25", gender: "男", timezoneText: "UTC+8",
        pillars: [
          { key: "year", label: "年柱", ganzhi: "癸未" },
          { key: "month", label: "月柱", ganzhi: "甲子" },
          { key: "day", label: "日柱", ganzhi: "乙丑" },
          { key: "hour", label: "时柱", ganzhi: "丙申" },
        ],
        sections: [{ title: "起盘", rows: [{ label: "起盘时间", value: "2003-11-28 16:30:25" }] }],
        fendjing: {
          twoGanKey: "癸丙", minggeName: "白玉离垢格", minggeText: "真实命格诗",
          judgment: "真实判断", dataSize: 100,
          sections: { foundation: "真实基业", siblings: "真实兄弟" },
        },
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
    expect(screen.getByText(/鬼谷分定经原生结果未取数/)).toBeVisible();
    expect(screen.queryByText(/白玉离垢格|癸甲/)).toBeNull();
  });

  it("chart.kind 变化时 Rail 即时联动（参评 → 南极 → 北极）", () => {
    const { rerender } = render(
      <ShuSuanBoard
        chart={{
          kind: "canping",
          name: "参评案例",
          params: { date: "2003-11-28", time: "16:30:25", gender: "male" },
          result: { dateStr: "2003-11-28", timeStr: "16:30:25" },
        }}
      />
    );
    expect(screen.getByRole("tab", { name: "邵子参评数" })).toHaveAttribute("aria-selected", "true");

    rerender(
      <ShuSuanBoard
        chart={{
          kind: "nanji",
          name: "南极案例",
          params: { date: "2003-11-28", time: "16:30:25", gender: "male" },
          result: { dateStr: "2003-11-28", timeStr: "16:30:25" },
        }}
      />
    );
    expect(screen.getByRole("tab", { name: "南极神数" })).toHaveAttribute("aria-selected", "true");

    rerender(
      <ShuSuanBoard
        chart={{
          kind: "beiji",
          name: "北极案例",
          params: { date: "2003-11-28", time: "16:30:25", gender: "male" },
          result: { dateStr: "2003-11-28", timeStr: "16:30:25" },
        }}
      />
    );
    expect(screen.getByRole("tab", { name: "北极神数" })).toHaveAttribute("aria-selected", "true");
  });

  it("切换技法时触发 onSelectSchool 回调与状态更新", () => {
    let selectedSchool = "";
    render(
      <ShuSuanBoard
        chart={case2003}
        onSelectSchool={(school) => {
          selectedSchool = school;
        }}
      />
    );

    const heluoBtn = screen.getByRole("tab", { name: "河洛理数" });
    fireEvent.click(heluoBtn);

    expect(screen.getByRole("tab", { name: "河洛理数" })).toHaveAttribute("aria-selected", "true");
    expect(selectedSchool).toBe("heluo");
  });
});


describe("主邵子参考入口", () => {
  const main = { kind: "shaozi", params: { date: "1990-01-01", time: "12:00:00", zone: "+08:00", gender: "male" }, result: {
    dateStr: "1990-01-01", timeStr: "12:00:00", shaozi: { tiaowenId: "2771", guaName: "大畜", yearDigit: 2, monthDigit: 7, dayDigit: 7, hourDigit: 1, tiaowenText: "参考主邵子条文" },
    full: { base_number: 34, key: { 名稱: "震 泰爻", 說明: "钥匙正文" } },
    sections: [{title:"四位起数",rows:[{label:"条文号",value:"2771"}]},{title:"条文",rows:[{label:"条文",value:"参考主邵子条文"}]}], snapshot: "主邵子完整正文"
  }};
  it("时间步进立即提交，隐藏地点时仍可更改时区", () => {
    const recalculate = vi.fn();
    render(<ShuSuanBoard chart={main} onRecalculate={recalculate} />);
    fireEvent.click(screen.getByRole("button", {name:"数算时间向后"}));
    expect(recalculate).toHaveBeenLastCalledWith(expect.objectContaining({date:"1990-01-01",time:"12:04:00",zone:"+08:00"}));
    fireEvent.click(screen.getByRole("button", {name:"数算时间"}));
    chooseSelectOption("时区", "+02:00");
    expect(recalculate).toHaveBeenLastCalledWith(expect.objectContaining({date:"1990-01-01",time:"12:04:00",zone:"+02:00"}));
  });
  it("消费出生主盘的四位起数和条文，不要求正传父母年龄", () => {
    render(<ShuSuanBoard chart={main} />);
    const panel = screen.getByLabelText("邵子神数盘面");
    expect(panel).toHaveTextContent("2771");
    expect(panel).toHaveTextContent("2 / 7 / 7 / 1");
    expect(panel).toHaveTextContent("震 泰爻");
    expect(screen.queryByLabelText("邵子父龄")).toBeNull();
    fireEvent.click(screen.getByRole("tab", {name:"条文"}));
    expect(screen.getByRole("tabpanel", {name:"条文"})).toHaveTextContent("参考主邵子条文");
  });
  it("信息页按参考分组展示钥匙与元会运世，概览只取前四段", () => {
    const sections = [
      {title:"起盘",rows:[{label:"时间",value:"起盘信息"}]},
      {title:"四柱",rows:[{label:"年柱",value:"己巳"}]},
      {title:"四位起数",rows:[{label:"条文号",value:"2771"}]},
      {title:"河洛纳音",rows:[{label:"纳音",value:"大林木"}]},
      {title:"完整结构",rows:[{label:"基础数",value:"34"}]},
      {title:"64钥匙",rows:[{label:"说明",value:"钥匙详细说明"}]},
      {title:"元会运世",rows:[{label:"周期",value:"元会周期"}]},
      {title:"条文",rows:[{label:"基础条文",value:"主邵子正文"}]},
    ];
    render(<ShuSuanBoard chart={{...main,result:{...main.result,sections}}} />);
    const info = screen.getByLabelText("数算信息");
    expect(info).toHaveTextContent("大林木");
    expect(info).not.toHaveTextContent("钥匙详细说明");
    fireEvent.click(within(info).getByRole("tab", {name:"起数"}));
    expect(info).toHaveTextContent("钥匙详细说明");
    expect(info).not.toHaveTextContent("元会周期");
    fireEvent.click(within(info).getByRole("tab", {name:"条文"}));
    expect(info).toHaveTextContent("主邵子正文");
    expect(info).toHaveTextContent("钥匙详细说明");
    expect(info).toHaveTextContent("元会周期");
  });
  it("起盘保留合法逐柱覆写并清除关闭后的旧覆写", async () => {
    let patch: any;
    render(<ShuSuanBoard chart={main} onRecalculate={value => { patch=value; }} />);
    chooseSelectOption("四柱覆写","手动覆写");
    fireEvent.change(screen.getByLabelText("四柱覆写年柱"), {target:{value:"甲子"}});
    fireEvent.click(screen.getByRole("button",{name:"起盘"}));
    expect(patch.options.yearGz).toBe("甲子");
    chooseSelectOption("四柱覆写","自动换算");
    fireEvent.click(screen.getByRole("button",{name:"起盘"}));
    expect(patch.options.yearGz).toBeUndefined();
  });
});

it.each(["shaozi", "tieban"])("%s 无盘时只显示概览页签", kind => {
  render(<ShuSuanBoard chart={{kind,params:{},result:{}}} />);
  const info = screen.getByLabelText("数算信息");
  expect(within(info).getAllByRole("tab").map(tab => tab.textContent)).toEqual(["概览"]);
});

it("铁板算盘法不显示空宫位，宫位和条文页收录动态宫位与十二宫条文", () => {
  const base = {kind:"tieban",params:{date:"1990-01-01",time:"12:00:00",zone:"+08:00",gender:"male"}};
  const suanpan = {tieban:{method:"suanpan",methodLabel:"算盘打数"},sections:[
    {title:"起盘",rows:[]},{title:"四柱",rows:[]},
    {title:"算盘定部",rows:[{label:"算盘总数",value:2030},{label:"天干合计",value:2000},
      {label:"地支合计",value:30},{label:"岁君加数",value:0}]},
    {title:"条文",rows:[{label:"条文编号",value:"2030甲"},{label:"条文",value:"算盘正文"}]},
    {title:"大运",rows:[]},
  ]};
  const view = render(<ShuSuanBoard chart={{...base,result:suanpan}} />);
  const board = within(screen.getByRole("main", {name:"铁板神数盘面"}));
  expect(board.getAllByText("2030甲")[0]).toBeVisible();
  expect(board.getAllByText("算盘正文")[0]).toBeVisible();
  expect(board.getByText("2000 + 30 + 0")).toBeVisible();
  expect(board.queryByRole("region", {name:"宫位条文"})).toBeNull();
  let info = screen.getByLabelText("数算信息");
  expect(within(info).queryByRole("tab", {name:"宫位"})).toBeNull();
  expect(within(info).getByRole("tab", {name:"框架"})).toBeVisible();
  const kunji = {tieban:{method:"kunji",methodLabel:"扣入法"},sections:[
    {title:"起盘",rows:[]},{title:"四柱",rows:[]},
    {title:"神数号码",rows:[{label:"铁板号码",value:1234},{label:"坤集条文号",value:5678}]},
    {title:"子女宫",rows:[{label:"子女",value:"动态宫位内容"}]},
    {title:"十二宫条文",rows:[{label:"子女宫",value:"辰｜0314｜十二宫正文"}]},
    {title:"条文",rows:[{label:"主条文",value:"扣入正文"},{label:"足本条文",value:"扣入足本"}]},
  ]};
  view.rerender(<ShuSuanBoard chart={{...base,result:kunji}} />);
  expect(board.getAllByText("5678")[0]).toBeVisible();
  expect(board.getAllByText("扣入足本")[0]).toBeVisible();
  expect(within(board.getByRole("region", {name:"宫位条文"})).getByText("0314")).toBeVisible();
  info = screen.getByLabelText("数算信息");
  fireEvent.click(within(info).getByRole("tab", {name:"宫位"}));
  expect(info).toHaveTextContent("动态宫位内容");
  expect(info).toHaveTextContent("十二宫正文");
  fireEvent.click(within(info).getByRole("tab", {name:"条文"}));
  expect(info).toHaveTextContent("扣入正文");
  expect(info).toHaveTextContent("十二宫正文");
});

for(const kind of ["shaozi","tieban"]) it(kind+"拒绝阴阳不配干支并在修正后允许起盘",()=>{
 let calls=0;
 render(<ShuSuanBoard chart={{kind,params:{date:"1990-01-01",time:"12:00:00",zone:"+08:00",gender:"male"},result:{}}} onRecalculate={()=>{calls+=1;}} />);
 chooseSelectOption("四柱覆写","手动覆写");
 fireEvent.change(screen.getByLabelText("四柱覆写年柱"),{target:{value:"甲丑"}});
 fireEvent.click(screen.getByRole("button",{name:"起盘"}));
 expect(calls).toBe(0);
 expect(screen.getByRole("alert")).toHaveTextContent("六十甲子");
 fireEvent.change(screen.getByLabelText("四柱覆写年柱"),{target:{value:"甲子"}});
 expect(calls).toBe(1);
});
