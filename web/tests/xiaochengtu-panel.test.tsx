import { describe, expect, it } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { XiaoChengTuPanel } from "../src/renderers/divination/XiaoChengTuPanel";
import { __resetTechniqueSnapshots, loadTechniqueSnapshot } from "../src/ai/techniqueSnapshots";
import { smallDivinationCaseForArchive } from "../src/platform/smallDivinationCase";
import { qiGuaManual, qiGuaByStock, qiGuaByDaYan } from "../src/platform/xiaochengtu/xiaochengtuQiGua.js";
import {
  buildPan,
  tuiDao,
  zhengTuiText,
  shuZhan,
  siXiangOfHex,
  sanFen,
  liangFen,
  liangFenZhi,
  yingQiTui,
  suggestGong,
  klineYongGong,
  zhangDie,
  fuDu,
} from "../src/platform/xiaochengtu/xiaochengtuPan.js";
import { DI_PAN, GONG_INFO, GONG_ZHU, PANG_TUI_ZONG_TEXT, SHENG_JIANG_TEXT, SI_XIANG_BASE, ZHONG_GONG_NOTE } from "../src/platform/xiaochengtu/xiaochengtuConst.js";

/**
 * 小成图面板：起卦方式选择 + 真实盘面 + 推演判读。
 * 断言值一律由同源内核现算(或古籍载例硬值)，绝不接受静态示例盘；缺数据须显式「未取数」。
 */
const clickText = (text: string) => {
  const el = screen.getAllByText(text).find((node) => node.closest("button"));
  const button = el?.closest("button");
  if (!button) throw new Error(`找不到按钮：${text}`);
  fireEvent.click(button);
};
const tab = (name: string) => {
  const el = screen.getByRole("tab", { name });
  fireEvent.click(el);
  return screen.getByRole("tabpanel");
};
const setSelect = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });

/** 手动起卦:乾上兑下 + 动爻 1/2/5 → 天泽履 之 火地晋(古籍载例) */
const castLvZhiJin = () => {
  setSelect("起卦法", "manual");
  setSelect("上卦", "乾");
  setSelect("下卦", "兑");
  fireEvent.click(screen.getByRole("button", { name: "动爻 初爻" }));
  fireEvent.click(screen.getByRole("button", { name: "动爻 二爻" }));
  fireEvent.click(screen.getByRole("button", { name: "动爻 五爻" }));
  clickText("起卦");
  return qiGuaManual({ up: "乾", lo: "兑", dongYaos: [1, 2, 5] });
};

describe("小成图面板 · 起卦与盘面", () => {
  it("未起卦：仅显示起卦控件与「未起卦」占位，不出现任何伪盘面", () => {
    render(<XiaoChengTuPanel />);
    const methods = screen.getByLabelText("起卦法");
    expect(Array.from(methods.querySelectorAll("option")).map((o) => o.textContent)).toEqual([
      "手动本卦", "大衍蓍草", "摇钱三变", "两数配卦", "股价起卦",
    ]);
    expect(within(screen.getByRole("main", { name: "小成图盘面" })).getByText(/未起卦/)).toBeInTheDocument();
    // 未起卦时不得出现九宫天盘格与任何卦名
    expect(screen.queryByRole("table", { name: "小成图九宫盘" })).toBeNull();
    expect(screen.queryByText("乾为天")).toBeNull();
    expect(screen.queryByText("天泽履")).toBeNull();
  });

  it("手动起卦(履之晋)：盘面九宫与内核 tianPan 逐宫一致，中宫五·十无卦", () => {
    render(<XiaoChengTuPanel />);
    const qi = castLvZhiJin();
    const pan = buildPan(qi);
    const pair = screen.getByRole("group", { name: "本卦 天泽履 之 火地晋" });
    expect(within(pair).getByText("天泽履")).toBeVisible();
    expect(within(pair).getByText("火地晋")).toBeVisible();
    expect(within(pair).getAllByText("○")).toHaveLength(3);
    expect(screen.getByText(/动爻 1、2、5/)).toBeInTheDocument();
    const grid = screen.getByRole("table", { name: "小成图九宫盘" });
    const rows = within(grid).getAllByRole("row");
    expect(rows.map((row) => within(row).getAllByRole("cell").map((cell) => Number(cell.getAttribute("aria-label")?.[0]))))
      .toEqual([[4, 9, 2], [3, 5, 7], [8, 1, 6]]);
    for (const g of [1, 2, 3, 4, 6, 7, 8, 9]) {
      const cell = screen.getByRole("cell", { name: new RegExp(`^${g}宫`) });
      expect(within(cell).getByText(pan.tianPan[g]), `${g}宫天盘`).toBeInTheDocument();
      expect(within(cell).getByText(new RegExp(`地${DI_PAN[g]}`))).toBeInTheDocument();
    }
    expect(screen.getByText(/五·十/)).toBeInTheDocument();
    expect(screen.getByText(/中宫无卦/)).toBeInTheDocument();
    expect(screen.getByText(/用宫 1·坎/)).toBeInTheDocument();
    // 佈局溯源逐格标出:四正=本卦/之卦上下卦、四隅=本卦/之卦互卦(本卦/互卦/变卦一目了然)
    expect(within(screen.getByRole("cell", { name: /^9宫/ })).getByText("本卦上卦")).toBeInTheDocument();
    expect(within(screen.getByRole("cell", { name: /^1宫/ })).getByText("本卦下卦")).toBeInTheDocument();
    expect(within(screen.getByRole("cell", { name: /^3宫/ })).getByText("之卦上卦")).toBeInTheDocument();
    expect(within(screen.getByRole("cell", { name: /^7宫/ })).getByText("之卦下卦")).toBeInTheDocument();
    expect(within(screen.getByRole("cell", { name: /^4宫/ })).getByText("本卦上互")).toBeInTheDocument();
    expect(within(screen.getByRole("cell", { name: /^2宫/ })).getByText("本卦下互")).toBeInTheDocument();
    expect(within(screen.getByRole("cell", { name: /^8宫/ })).getByText("之卦上互")).toBeInTheDocument();
    expect(within(screen.getByRole("cell", { name: /^6宫/ })).getByText("之卦下互")).toBeInTheDocument();
    // 落宫之互卦与内核 hexInfo 互卦一致(4宫=本卦上互、6宫=之卦下互)
    expect(pan.tianPan[4]).toBe(qi.ben.shangHu);
    expect(pan.tianPan[6]).toBe(qi.zhi.xiaHu);
  });

  it("推导面板：用宫所主/正推链/步序与内核 tuiDao 一致；切用宫后全链随之变", () => {
    render(<XiaoChengTuPanel />);
    const qi = castLvZhiJin();
    const pan = buildPan(qi);
    const panel = tab("推导");
    const gong1 = tuiDao(pan, 1);
    expect(gong1.fuWei).toBe(false);
    expect(within(panel).getByText(zhengTuiText(gong1))).toBeInTheDocument();
    expect(panel.textContent).toContain(GONG_INFO[1].zhu);
    const steps1 = gong1.steps as Array<{ diGua: string; tianGua: string; shu: number }>;
    expect(within(screen.getByRole("cell", { name: /^1宫/ })).getByText("用宫")).toBeVisible();
    steps1.forEach((s, i) => {
      expect(panel.textContent, `第${i + 1}步`).toContain(`第${i + 1}步`);
      expect(panel.textContent).toContain(`${s.diGua}宫见天盘${s.tianGua}(宫数${s.shu})`);
    });
    expect(panel.textContent).toContain(PANG_TUI_ZONG_TEXT);
    // 切到伏位用宫 4(巽宫巽卦) → 伏位旁推
    setSelect("用宫", "4");
    const panel4 = screen.getByRole("tabpanel");
    expect(panel4.textContent).toContain("天地盘同卦,伏位不动");
    const tui4 = tuiDao(pan, 4);
    expect(tui4.fuWei).toBe(true);
    expect(panel4.textContent).toContain(zhengTuiText(tui4.pang));
    expect(within(screen.getByRole("cell", { name: /^4宫/ })).getByText("用宫")).toBeVisible();
    expect(within(screen.getByRole("cell", { name: /^1宫/ })).queryByText("用宫")).toBeNull();
  });

  it("四象面板：本卦/之卦四象与内核一致，口径两档只动闢辞，含六十四式总表", () => {
    render(<XiaoChengTuPanel />);
    const qi = castLvZhiJin();
    const panel = tab("四象");
    const sxBen = siXiangOfHex(qi.ben, "zheng");
    expect(panel.textContent).toContain(`本卦${qi.ben.name}`);
    expect(panel.textContent).toContain(`${sxBen.type}(${SI_XIANG_BASE[sxBen.type]})`);
    // 六十四式总表:8×8 = 64 个结果格 + 表头
    const table = within(panel).getByRole("table", { name: "六十四式总表" });
    expect(table.querySelectorAll("tbody td")).toHaveLength(64);
    expect(panel.textContent).toContain("正传(得配害·失配利)");
    // 口径切异文:履=闢 → 辞必变
    const before = panel.textContent;
    clickText("异文");
    const after = screen.getByRole("tabpanel").textContent;
    expect(after).toContain("异文(得配利·失配害)");
    expect(after).not.toBe(before);
  });

  it("应期面板：数占/三分(旬)/两分(升降·阴阳)/应期推演链与内核一致(家人之损=33)", () => {
    render(<XiaoChengTuPanel />);
    setSelect("起卦法", "manual");
    setSelect("上卦", "巽");
    setSelect("下卦", "离");
    fireEvent.click(screen.getByRole("button", { name: "动爻 二爻" }));
    fireEvent.click(screen.getByRole("button", { name: "动爻 三爻" }));
    fireEvent.click(screen.getByRole("button", { name: "动爻 五爻" }));
    setSelect("用宫", "3");
    clickText("起卦");
    const qi = qiGuaManual({ up: "巽", lo: "离", dongYaos: [2, 3, 5] });
    const pan = buildPan(qi);
    const panel = tab("应期");
    expect(shuZhan(pan, 3).sum).toBe(33);
    expect(panel.textContent).toContain("33");
    const ygGua = pan.tianPan[3];
    expect(panel.textContent).toContain(`${sanFen(ygGua).xun}旬`);
    expect(panel.textContent).toContain(`${liangFen(ygGua).ban}月(${liangFen(ygGua).yy})`);
    expect(panel.textContent).toContain(`属${liangFenZhi(ygGua).yy}支`);
    const yq = yingQiTui(pan, 3);
    if (yq.summary) {
      expect(panel.textContent).toContain(yq.summary);
      (yq.steps as Array<{ label: string }>).forEach((s) => expect(panel.textContent).toContain(s.label));
    }
    expect(panel.textContent).toContain("系载例归纳");
  });

  it("应期推演链：八用宫逐个与内核 yingQiTui 一致（内核皆有链，面板不得显未取数）", () => {
    render(<XiaoChengTuPanel />);
    const qi = castLvZhiJin();
    const pan = buildPan(qi);
    for (const g of [1, 2, 3, 4, 6, 7, 8, 9]) {
      setSelect("用宫", String(g));
      const panel = tab("应期");
      const yq = yingQiTui(pan, g);
      expect(yq.summary, `${g}宫原版必有链(否则本用例失效)`).toBeTruthy();
      expect(panel.textContent).toContain(yq.summary);
      expect(panel.textContent).not.toContain("未取数");
    }
  });

  it("宫义面板：九宫所主八条 + 升降原文 + 中宫注齐备，用宫加注", () => {
    render(<XiaoChengTuPanel />);
    castLvZhiJin();
    const panel = tab("宫义");
    for (const g of [1, 2, 3, 4, 6, 7, 8, 9]) {
      expect(panel.textContent).toContain(GONG_ZHU[g]);
    }
    expect(panel.textContent).toContain(SHENG_JIANG_TEXT);
    expect(panel.textContent).toContain(ZHONG_GONG_NOTE);
    expect(panel.textContent).toContain("用宫");
  });

  it("起卦明细：手动卦列出本卦/动爻；两数卦列出配数步骤与两谱对照", () => {
    render(<XiaoChengTuPanel />);
    castLvZhiJin();
    const panel = tab("起卦");
    expect(panel.textContent).toContain("天泽履");
    expect(panel.textContent).toContain("1、2、5");
    // 两数配卦的步骤与配数谱
    setSelect("起卦法", "number");
    setSelect("配数流派", "xiantian");
    fireEvent.change(screen.getByLabelText("上数"), { target: { value: "3" } });
    fireEvent.change(screen.getByLabelText("下数"), { target: { value: "8" } });
    clickText("起卦");
    const panel2 = screen.getByRole("tabpanel");
    expect(panel2.textContent).toContain("上卦");
    expect(panel2.textContent).toContain("先天数");
    // 配数谱按原版左栏逐字格式:天地数「甲1乾…」/ 先天数「1乾 2兑…」
    expect(panel2.textContent).toContain("1乾 2兑 3离 4震 5巽 6坎 7艮 8坤");
    expect(panel2.textContent).toContain("甲1乾 乙2坤");
  });

  it("荐宫：问事命中 → 提示可点「用此宫」，与内核 suggestGong 一致", () => {
    render(<XiaoChengTuPanel />);
    castLvZhiJin();
    fireEvent.change(screen.getByLabelText("问事"), { target: { value: "问来人何时到" } });
    const hit = suggestGong("问来人何时到");
    expect(hit.gong).toBe(8);
    expect(screen.getByText(new RegExp(`荐宫：${hit.gong}`))).toBeInTheDocument();
    clickText("用此宫");
    expect(screen.getByText(/用宫 8·艮/)).toBeInTheDocument();
  });
});

describe("小成图面板 · 股价与K线", () => {
  const castStock = (kline?: { body: string; shadow?: string }) => {
    setSelect("起卦法", "stock");
    fireEvent.change(screen.getByLabelText("开盘价"), { target: { value: "1563.62" } });
    fireEvent.change(screen.getByLabelText("收盘价"), { target: { value: "1571.60" } });
    if (kline) {
      clickText(kline.body === "doji" ? "十字星" : kline.body === "阳" ? "阳线" : "阴线");
      if (kline.shadow) clickText(kline.shadow);
    }
    clickText("起卦");
    return qiGuaByStock({ open: "1563.62", close: "1571.60" });
  };

  it("股价起卦(今传本示例一)：主/变卦与盘面照内核；股市面板给出研判与法则", () => {
    render(<XiaoChengTuPanel />);
    const qi = castStock({ body: "阳", shadow: "双影" });
    const pan = buildPan(qi);
    expect(screen.getByRole("group", { name: "本卦 山地剥 之 坎为水" })).toBeInTheDocument();
    const panel = tab("股市");
    const openGua = pan.tianPan[1];
    expect(panel.textContent).toContain(`研判·开盘`);
    expect(panel.textContent).toContain(`用宫天盘${openGua}`);
    expect(panel.textContent).toContain(`${zhangDie(openGua)}`);
    expect(panel.textContent).toContain(`幅度${fuDu(openGua).fudu}`);
    const k = klineYongGong({ body: "阳", upper: true, lower: true });
    expect(k.gong).toBe(9);
    expect(panel.textContent).toContain(`K线定用宫`);
    expect(panel.textContent).toContain(`${k.gua}宫(${k.gong})`);
    expect(panel.textContent).toContain("以用宫所在的天盘卦象为预测周期的开始部分");
  });

  it("K线十字星：不定用宫且明示须手动，不静默产出用宫", () => {
    render(<XiaoChengTuPanel />);
    castStock({ body: "doji" });
    const panel = tab("股市");
    expect(panel.textContent).toContain("十字星阴阳莫辨");
    expect(panel.textContent).toContain("暂无数据");
    expect(screen.queryByText(/定用宫:/)).toBeNull();
  });

  it("K线未选：股市面板如实「未取数」，不自动定用宫", () => {
    render(<XiaoChengTuPanel />);
    castStock();
    const panel = tab("股市");
    expect(panel.textContent).toContain("暂无数据：K线形态未选");
    expect(screen.queryByText(/定用宫:/)).toBeNull();
  });

  it("非股市局无「股市」页签(不出现伪造的股市判读)", () => {
    render(<XiaoChengTuPanel />);
    castLvZhiJin();
    expect(screen.queryByRole("tab", { name: "股市" })).toBeNull();
    expect(screen.getByRole("group", { name: /^本卦 天泽履/ })).toBeInTheDocument();
  });

  it("保存并重开股价局后保留冻结卦、K线和股市判读页签", async () => {
    __resetTechniqueSnapshots();
    const chart = { kind: "xiaochengtu", id: "stock-source", recordType: "case", calculatedAt: "2020-06-01T04:34:56Z",
      params: { date: "2020-06-01", time: "12:34:56", zone: "+08:00", latitude: 30, longitude: 120 }, result: {} } as any;
    const original = render(<XiaoChengTuPanel chart={chart} />);
    castStock({ body: "阳", shadow: "双影" });
    tab("股市");
    await waitFor(() => expect(loadTechniqueSnapshot("xiaochengtu")?.meta?.smallDivinationWorkspace).toMatchObject({
      state: { fa: "stock", tabKey: "stock", kline: { body: "阳", upper: true, lower: true } },
    }));
    const snapshot = loadTechniqueSnapshot("xiaochengtu")!;
    const saved = smallDivinationCaseForArchive(chart, snapshot);
    const savedBytes = JSON.stringify(saved);
    original.unmount();
    __resetTechniqueSnapshots();

    render(<XiaoChengTuPanel chart={saved} />);
    expect(screen.getByRole("group", { name: "本卦 山地剥 之 坎为水" })).toBeInTheDocument();
    expect(screen.getByLabelText("起卦法")).toHaveValue("stock");
    expect(screen.getByRole("button", { name: "阳线" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: "双影" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("tab", { name: "股市" })).toHaveAttribute("aria-selected", "true");
    await waitFor(() => expect(loadTechniqueSnapshot("xiaochengtu")?.content).toBe(snapshot.content));
    expect(JSON.stringify(saved)).toBe(savedBytes);
  });
});

describe("小成图面板 · 大衍/摇钱与诚实性", () => {
  it("大衍种子起卦可复现：同种子两次起卦同卦同盘", () => {
    render(<XiaoChengTuPanel />);
    setSelect("起卦法", "dayan");
    fireEvent.change(screen.getByLabelText("起卦种子"), { target: { value: "20250718" } });
    clickText("起卦");
    const qi = qiGuaByDaYan({ seed: 20250718 });
    const name = `本卦 ${qi.ben.name} 之 ${qi.zhi.name}`;
    expect(screen.getByRole("group", { name })).toBeInTheDocument();
    const cells = screen.getAllByRole("cell").map((cell) => cell.textContent);
    clickText("起卦");
    expect(screen.getByRole("group", { name })).toBeInTheDocument();
    expect(screen.getAllByRole("cell").map((cell) => cell.textContent)).toEqual(cells);
  });

  it("大衍手录六爻：全老阳=乾之坤(六爻皆动)与内核一致", () => {
    render(<XiaoChengTuPanel />);
    setSelect("起卦法", "dayan");
    ["初爻", "二爻", "三爻", "四爻", "五爻", "上爻"].forEach((name) => {
      fireEvent.change(screen.getByLabelText(`手录 ${name}`), { target: { value: "9" } });
    });
    clickText("起卦");
    expect(screen.getByRole("group", { name: "本卦 乾为天 之 坤为地" })).toBeInTheDocument();
    expect(screen.getByText(/动爻 1、2、3、4、5、6/)).toBeInTheDocument();
  });

  it("两数输入缺失 → 报错且不产盘(不伪造)", () => {
    render(<XiaoChengTuPanel />);
    setSelect("起卦法", "number");
    clickText("起卦");
    expect(screen.getByText(/请录上下两数/)).toBeInTheDocument();
    expect(screen.queryByRole("table", { name: "小成图九宫盘" })).toBeNull();
  });

  it("股价输入非法(无数字) → 报错且不产盘", () => {
    render(<XiaoChengTuPanel />);
    setSelect("起卦法", "stock");
    fireEvent.change(screen.getByLabelText("开盘价"), { target: { value: "abc" } });
    fireEvent.change(screen.getByLabelText("收盘价"), { target: { value: "xyz" } });
    clickText("起卦");
    expect(screen.getByText(/开收盘价非法/)).toBeInTheDocument();
    expect(screen.queryByRole("table", { name: "小成图九宫盘" })).toBeNull();
  });

  it("接受宿主 chart.kind=别人的盘时不产假盘：只认 xiaochengtu 的冻结 payload(无则可空)", () => {
    render(<XiaoChengTuPanel chart={{ kind: "xiaochengtu" }} />);
    expect(within(screen.getByRole("main", { name: "小成图盘面" })).getByText(/未起卦/)).toBeInTheDocument();
  });
});
