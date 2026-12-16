import fs from "node:fs";
import path from "node:path";
import React from "react";
import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import { writeStudioPinnedSidebar, writeStudioViewMode } from "../src/hooks/useStudioPreferences";
import { stubLiuyaoDesktop } from "./helpers/liuyaoDesktop";
beforeEach(() => { stubLiuyaoDesktop(); });
afterEach(() => { vi.unstubAllGlobals(); });
beforeEach(() => { writeStudioViewMode("liuyao", "pro"); writeStudioPinnedSidebar("liuyao", true); });
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { chooseSelectOption } from "./helpers/select";
import { LiuYaoNativeBoard } from "../src/renderers/liuyao/LiuYaoNativeBoard";
import { computeLiuyaoCase } from "../src/platform/liuyao/compute";
import {
  CHISHI_JUE,
  FADONG_JUE,
  GU_FU,
  LIUSHEN_FADONG,
  MANGPAI_SHIKAN,
  MINGJIA_TABLE,
  YAOGUA_GUIJU,
  YAOWEI_XIANG,
  ZHANLEI_GANGYAO,
} from "../src/platform/liuyao/liuyaoReference.js";
import {
  guaCiEntries,
  guaScriptureKey,
  resetGuaScriptureCache,
} from "../src/renderers/liuyao/LiuYaoGuaCiPanel";
import type { LiuYaoAnalysis } from "../src/renderers/liuyao/liuyaoTypes";

/**
 * 六爻「概览 / 参考 / 卦辞」三段（原版右栏 6 个 TabPane 里原先缺失的三页）。
 *
 * 判据全部落在真实数据源上：
 * - 概览：数字取自同一输入下原版引擎 computeLiuyaoCase 的装卦结果（不写死期望文本）。
 * - 参考：条目数取自随包原版参考常量 liuyaoReference.js（五表 + 三附表）。
 * - 卦辞：经文取自随包原版卦库 public/data/auxiliary/gua/<六爻串>.json（原文件读出比对）。
 *   取数失败时必须显式「经文未取数」，不得回落到任何替代经文。
 */

const GUA_DIR = path.resolve(__dirname, "../public/data/auxiliary/gua");

function bundledGua(key: string): any {
  return JSON.parse(fs.readFileSync(path.join(GUA_DIR, `${key}.json`), "utf8"));
}

function stubGuaFetch(keys: string[] = []) {
  vi.stubGlobal("fetch", async (input: string) => {
    const url = String(input);
    const m = /data\/auxiliary\/gua\/([01]{6})\.json/.exec(url);
    if (!m || (keys.length && !keys.includes(m[1]))) {
      return { ok: false, status: 404, json: async () => ({}) } as any;
    }
    return { ok: true, status: 200, json: async () => bundledGua(m[1]) } as any;
  });
}

afterEach(() => {
  vi.unstubAllGlobals();
  resetGuaScriptureCache();
});

// 手动六爻：阳阳阳阴阴阴 = 地天泰，二爻动
const CHART = {
  kind: "guazhan",
  name: "六爻",
  params: { date: "2026-10-17", time: "12:00:00", zone: "+08:00", castMode: "manual", lines: "1,1,1,0,0,0", moving: "2" },
};

const sameCase = () =>
  computeLiuyaoCase({
    date: "2026-10-17",
    time: "12:00:00",
    castMode: "manual",
    lines: "1,1,1,0,0,0",
    moving: "2",
  });

const openPanel = (label: string) => fireEvent.click(screen.getByRole("tab", { name: label }));

it("直选六十四卦从静卦起，逐爻切换立即重算，清空后暂停保存", async () => {
  const onSaveParams = vi.fn();
  render(<LiuYaoNativeBoard chart={CHART} onSaveParams={onSaveParams} />);
  fireEvent.click(screen.getByRole("combobox", { name: "六十四卦" }));
  const search = screen.getByPlaceholderText("搜索卦名或卦宫");
  fireEvent.change(search, { target: { value: "乾为天" } });
  fireEvent.click(await screen.findByRole("option", { name: /乾为天/ }));
  await screen.findByRole("list", { name: "本卦六爻 乾为天" });
  expect(screen.getByRole("checkbox", { name: "初爻动" })).not.toBeChecked();
  fireEvent.click(screen.getByRole("checkbox", { name: "初爻动" }));
  expect(await screen.findByRole("list", { name: "变卦六爻 天风姤" })).toBeInTheDocument();
  for (const name of ["二", "三", "四", "五", "上"]) fireEvent.click(screen.getByRole("checkbox", { name: `${name}爻动` }));
  const overview = within(screen.getByTestId("liuyao-panel-overview"));
  expect(overview.getByText("本卦 六冲卦")).toBeVisible();
  expect(overview.getByText("之卦 六冲卦")).toBeVisible();
  chooseSelectOption("求测人性别", "女");
  await waitFor(() => expect(onSaveParams.mock.lastCall?.[0]).toMatchObject({ gender: "female" }));
  fireEvent.click(screen.getByRole("button", { name: "清空卦象" }));
  expect(screen.queryByRole("list", { name: /本卦六爻/ })).toBeNull();
  await waitFor(() => expect(onSaveParams.mock.lastCall?.[0]).toBeNull());
});

describe("六爻右栏六页签（概览 / 装卦 / 断诀 / 占类 / 参考 / 卦辞）", () => {
  it("页签与原版 GuaZhanMain 的 6 个 TabPane 同名同序，且默认停在「概览」", async () => {
    render(<LiuYaoNativeBoard chart={CHART} />);
    const tablist = await screen.findByRole("tablist", { name: "六爻页签" });
    const labels = Array.from(tablist.querySelectorAll('[role="tab"]')).map((el) => el.textContent || "");
    expect(labels).toEqual(["概览", "装卦", "断诀", "占类", "参考", "卦辞"]);
    expect(tablist.querySelector('[aria-selected="true"]')?.textContent).toBe("概览");
    expect(screen.getByLabelText("六爻概览汇总")).toBeTruthy();
  });

  it("未起卦时六页签仍可点，概览/卦辞显式未取数，参考页为只读常量不受影响", async () => {
    render(<LiuYaoNativeBoard chart={{ kind: "guazhan", params: {} }} />);
    await screen.findByRole("alert");
    openPanel("概览");
    expect(screen.queryByLabelText("六爻概览汇总")).toBeNull();
    openPanel("参考");
    expect(screen.getByTestId("liuyao-reference")).toBeTruthy();
    openPanel("卦辞");
    expect(await screen.findByText(/经文暂无数据：当前无有效卦象/)).toBeTruthy();
  });
});

describe("概览页：聚合原版引擎真实字段", () => {
  it("世应 / 六亲落爻 / 动爻 / 卦身 与同一输入下引擎结果一致", async () => {
    const computed = sameCase();
    expect(computed.ok).toBe(true);
    const result = computed.analysis!;
    render(<LiuYaoNativeBoard chart={CHART} />);
    const overview = within(await screen.findByRole("tabpanel", { name: "概览" }));
    expect(overview.getByRole("heading", { name: "地天泰" })).toBeVisible();
    const summary = overview.getByRole("region", { name: "六爻概览汇总" });
    const facts = overview.getByRole("region", { name: "起卦资料" });
    expect(summary.compareDocumentPosition(facts) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    const text = summary.textContent || "";

    const shi = result.yaos!.find((y: any) => y.shiYing === "世")!;
    const ying = result.yaos!.find((y: any) => y.shiYing === "应")!;
    expect(text).toContain(`世在 ${shi.pos} 爻`);
    expect(text).toContain(`应在 ${ying.pos} 爻`);
    const positions = within(summary).getByRole("group", { name: "世应" });
    expect(positions).toHaveTextContent(`世在 ${shi.pos} 爻`);
    expect(positions).toHaveTextContent(`应在 ${ying.pos} 爻`);

    // 六亲落爻：逐六亲列出真实爻位（地天泰：坤宫，六亲俱全）
    const groups = new Map<string, number[]>();
    result.yaos!.forEach((y: any) => {
      if (!y.liuqin) return;
      groups.set(y.liuqin, [...(groups.get(y.liuqin) || []), y.pos]);
    });
    expect(groups.size).toBeGreaterThan(0);
    groups.forEach((positions, liuqin) => {
      expect(text).toContain(`${liuqin} ${positions.map((p) => `${p}爻`).join("")}`);
    });

    // 动爻：二爻动 → 2 爻发动 + 之卦名（引擎 dongBian 真值）
    expect(text).toContain(`${computed.cast?.moving?.length} 爻发动`);
    expect(text).toContain(String(result.dongBian!.bianGua!.name));

    // 卦名与卦身（引擎字段）
    expect(screen.getAllByText(/地天泰/).length).toBeGreaterThan(0);
    if (result.guaShen?.body) {
      expect(within(summary).getByText("卦身").nextElementSibling).toHaveTextContent(result.guaShen.body);
    }
  });

  it("静卦显式标「静卦」，不假造动爻", async () => {
    render(
      <LiuYaoNativeBoard
        chart={{ kind: "guazhan", params: { date: "2026-10-17", time: "12:00:00", castMode: "manual", lines: "1,1,1,0,0,0" } }}
      />,
    );
    const summary = await screen.findByLabelText("六爻概览汇总");
    expect(summary.textContent).toContain("静卦");
  });
});

describe("参考页：消费随包原版参考常量（liuyaoReference.js）", () => {
  it("九张参考表齐备，逐条与随包常量原文一致，且持世六亲被点亮", async () => {
    render(<LiuYaoNativeBoard chart={CHART} />);
    openPanel("参考");
    const panel = await screen.findByTestId("liuyao-reference");
    const text = panel.textContent || "";

    const sections = [
      "诸爻持世诀",
      "六亲发动诀",
      "六神发动歌",
      "爻位象",
      "常见占类断法纲要",
      "断卦总纲·古赋",
      "名家支系",
      "盲派十看诀",
      "摇卦规则与禁忌",
    ];
    sections.forEach((name) => {
      expect(within(panel).getByLabelText(name)).toBeTruthy();
    });

    // 逐表逐条比对随包常量（原版 references 原文；不含任何新增/改写文案）
    Object.values(CHISHI_JUE).forEach((v: any) => expect(text).toContain(v));
    Object.values(FADONG_JUE).forEach((v: any) => {
      expect(text).toContain(v.ke);
      expect(text).toContain(v.sheng);
    });
    Object.values(LIUSHEN_FADONG).forEach((v: any) => expect(text).toContain(v));
    (YAOWEI_XIANG as any[]).forEach((y) => {
      expect(text).toContain(y.body);
      expect(text).toContain(y.home);
      expect(text).toContain(y.person);
    });
    (ZHANLEI_GANGYAO as any[]).forEach((z) => {
      expect(text).toContain(z.name);
      expect(text).toContain(z.yong);
      expect(text).toContain(z.ji);
      expect(text).toContain(z.xiong);
    });
    (GU_FU as any[]).forEach((g) => {
      expect(text).toContain(g.name);
      expect(text).toContain(g.text);
    });
    (MINGJIA_TABLE as any[]).forEach((m) => {
      expect(text).toContain(m.name);
      expect(text).toContain(m.focus);
    });
    (MANGPAI_SHIKAN as any[]).forEach((s) => {
      expect(text).toContain(s.k);
      expect(text).toContain(s.hint);
    });
    (YAOGUA_GUIJU as any[]).forEach((g) => expect(text).toContain(g.rule));

    // 持世六亲：取引擎的世爻六亲，该行必须标「◀持世」，且全页只点亮一行
    const computed = sameCase();
    const shiLiuqin = computed.analysis!.yaos!.find((y: any) => y.shiYing === "世")!.liuqin;
    expect(text).toContain(`${shiLiuqin}持世 ◀持世`);
    expect(text.split("◀持世").length - 1).toBe(1);
  });

  it("参考页是只读常量：换卦不改条目原文（仅持世高亮随盘）", async () => {
    const { unmount } = render(<LiuYaoNativeBoard chart={CHART} />);
    openPanel("参考");
    const first = (await screen.findByTestId("liuyao-reference")).textContent || "";
    unmount();

    render(
      <LiuYaoNativeBoard
        chart={{ kind: "guazhan", params: { date: "2026-10-17", time: "12:00:00", castMode: "manual", lines: "0,0,0,1,1,1" } }}
      />,
    );
    openPanel("参考");
    const second = (await screen.findByTestId("liuyao-reference")).textContent || "";
    // 两盘都完整含常量原文（条目数不变），且各自只点亮一行持世
    Object.values(CHISHI_JUE).forEach((v: any) => {
      expect(first).toContain(v);
      expect(second).toContain(v);
    });
    expect(second).toContain("诸爻持世诀");
    expect(second).toContain("盲派十看诀");
    expect(second.split("◀持世").length - 1).toBe(1);
  });
});

describe("卦辞页：随包原版卦库（本 / 互 / 之）", () => {
  it("按六爻串取随包卦库原文件，逐字呈现卦辞与爻辞", async () => {
    const entries = guaCiEntries({ castLines: [1, 1, 1, 0, 0, 0], result: sameCase().analysis as unknown as LiuYaoAnalysis });
    expect(entries.map((e) => e.label)).toEqual(["本", "互", "之"]);
    expect(entries[0].key).toBe("111000");
    const ben = bundledGua("111000");
    expect(ben.ord).toBe(11);

    stubGuaFetch();
    render(<LiuYaoNativeBoard chart={CHART} />);
    openPanel("卦辞");
    const panel = await screen.findByTestId("liuyao-guaci");

    // 本卦（地天泰）：卦名、卦辞、爻辞、象曰 均来自随包文件原文
    await waitFor(() => expect(panel.textContent).toContain(ben["卦辞"]));
    expect(panel.textContent).toContain(ben.desc);
    expect(panel.textContent).toContain(`第 ${ben.ord} 卦`);
    expect(panel.textContent).toContain(ben["爻辞"][0]);
    expect(panel.textContent).toContain("象曰：");
    expect(panel.textContent).toContain("彖曰");
    // 不能出现任何「示例/兜底」字样
    expect(panel.textContent).not.toMatch(/示例|示意/);
  });

  it("三页签可切：本 / 互 / 之 各自取对应六爻串文件", async () => {
    stubGuaFetch();
    render(<LiuYaoNativeBoard chart={CHART} />);
    openPanel("卦辞");
    await screen.findByTestId("liuyao-guaci");

    const entries = guaCiEntries({ castLines: [1, 1, 1, 0, 0, 0], result: sameCase().analysis as unknown as LiuYaoAnalysis });
    const huKey = entries[1].key;
    const bianKey = entries[2].key;
    expect(huKey).toMatch(/^[01]{6}$/);
    expect(bianKey).toMatch(/^[01]{6}$/);

    const sheet = screen.getByTestId("liuyao-guaci");
    fireEvent.click(within(sheet).getByRole("tab", { name: "互" }));
    const hu = bundledGua(huKey);
    await waitFor(() => expect(screen.getByTestId("liuyao-guaci").textContent).toContain(hu["卦辞"]));

    fireEvent.click(within(screen.getByTestId("liuyao-guaci")).getByRole("tab", { name: "之" }));
    const bian = bundledGua(bianKey);
    await waitFor(() => expect(screen.getByTestId("liuyao-guaci").textContent).toContain(bian["卦辞"]));
  });

  it("卦库取不到时显式「经文取数失败」并带真实原因，不生成任何替代经文", async () => {
    stubGuaFetch(["999999"]); // 让所有真实文件 404
    render(<LiuYaoNativeBoard chart={CHART} />);
    openPanel("卦辞");
    const panel = await screen.findByTestId("liuyao-guaci");
    await waitFor(() => expect(panel.textContent).toMatch(/经文计算暂未完成：.*HTTP 404/));
    // 泰卦原文一个字都不许出现在错误态
    expect(panel.textContent).not.toContain(bundledGua("111000")["卦辞"]);
  });

  it("guaScriptureKey 只接受六爻串，非法输入一律空（不猜卦）", () => {
    expect(guaScriptureKey([1, 0, 1, 0, 1, 0])).toBe("101010");
    expect(guaScriptureKey(null)).toBe("");
    expect(guaScriptureKey([1, 1])).toBe("");
  });
});
