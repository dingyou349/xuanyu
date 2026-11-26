import React from "react";
import { describe, expect, it } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { LiuRenNativeBoard } from "../src/renderers/liureng/LiuRenNativeBoard";
import { buildLiurenPanels } from "../src/platform/liureng/panels";
import { __resetAiSnapshots, collectAiSnapshots } from "../src/ai/snapshotRegistry";
import { chooseSelectValue } from "./helpers/select";

/**
 * 六壬右栏 8 面板（格局/信息/毕法/参考/概览/占断/取象/七政）：
 * 全部内容来自原版文档模块 + 当前盘真实命中；无命中一律如实显示，不生成模拟内容。
 */
const chart = { kind: "liureng-gods", params: { date: "2026-10-17", time: "12:00:00" } };

const openTab = async (name: string) => {
  const tab = await screen.findByRole("tab", { name });
  fireEvent.click(tab);
  await waitFor(() => expect(tab.getAttribute("aria-selected")).toBe("true"));
  return screen.getByRole("tabpanel");
};

describe("大六壬右栏 · 八面板", () => {
  it("渲染 8 个页签，默认「格局」，且不影响盘面渲染", async () => {
    render(<LiuRenNativeBoard chart={chart} />);
    await screen.findByRole("table", { name: "六壬天地盘" });
    const tabs = screen.getAllByRole("tab");
    expect(tabs.map((t) => t.textContent)).toEqual(["格局", "信息", "毕法", "参考", "概览", "占断", "取象", "七政"]);
    expect(screen.getByRole("tab", { name: "格局" }).getAttribute("aria-selected")).toBe("true");
    // 盘面仍在：天地盘 12 行 + 四课 4 行
    expect(screen.getByRole("table", { name: "六壬天地盘" }).querySelectorAll("tbody tr")).toHaveLength(12);
  });

  it("信息面板：四柱/月将/昼夜/贵神/旬空/驿马为当前盘真实值", async () => {
    const panels = buildLiurenPanels({ date: "2026-10-17", time: "12:00:00" });
    expect(panels.ok).toBe(true);
    const info = panels.info.projection;
    render(<LiuRenNativeBoard chart={chart} />);
    const panel = await openTab("信息");
    const text = panel.textContent || "";
    expect(text).toContain("四柱");
    expect(text).toContain(info.dayGanZi);
    expect(text).toContain(info.fourColumns.time);
    expect(text).toContain("月将");
    expect(text).toContain(info.yueGeneralBranch);
    expect(text).toContain("贵人");
    expect(text).toContain(info.guizi);
    expect(text).toContain("旬空");
    expect(text).toContain(info.xunKongBranches.join(""));
    expect(text).toContain("驿马");
    expect(text).toContain(info.yiMaBranches[0]);
    expect(text).toContain(info.dayNight === "昼" ? "昼占" : "夜占");
    // 后端神煞表未随包：不得编造，如实显示未取数
    expect(text).toContain("未取数");
  });

  it("毕法面板：已命中条目与引擎一致（含依据），无命中时如实显示", async () => {
    const panels = buildLiurenPanels({ date: "2026-10-17", time: "12:00:00" });
    render(<LiuRenNativeBoard chart={chart} />);
    const panel = await openTab("毕法");
    const text = panel.textContent || "";
    if (panels.bifa.length) {
      for (const hit of panels.bifa) {
        expect(text, `命中 ${hit.no}. ${hit.name}`).toContain(`${hit.no}. ${hit.name}`);
        for (const ev of hit.evidence) {
          expect(text).toContain(ev);
        }
      }
    } else {
      expect(text).toContain("本盘暂未机械命中可判定之毕法");
    }
    // 全部毕法 100 条常驻浏览
    expect(text).toContain("全部毕法（100 条）");
    expect(within(panel).getByPlaceholderText("检索法名 / 关键词")).toBeTruthy();
  });

  it("毕法面板：检索过滤只显示匹配条目", async () => {
    render(<LiuRenNativeBoard chart={chart} />);
    const panel = await openTab("毕法");
    const input = within(panel).getByPlaceholderText("检索法名 / 关键词");
    const listBefore = within(panel).getByRole("list", { name: "全部毕法条目" });
    expect(listBefore.textContent).toContain("5. 六阳数足须公用");
    fireEvent.change(input, { target: { value: "前后引从" } });
    await waitFor(() => {
      const list = within(screen.getByRole("tabpanel")).getByRole("list", { name: "全部毕法条目" });
      expect(list.textContent).toContain("1. 前后引从升迁吉");
      expect(list.textContent).not.toContain("5. 六阳数足须公用");
    });
  });

  it("格局面板：大格/小局按真实命中显示，未命中如实说明", async () => {
    const panels = buildLiurenPanels({ date: "2026-10-17", time: "12:00:00" });
    render(<LiuRenNativeBoard chart={chart} />);
    const panel = await openTab("格局");
    const text = panel.textContent || "";
    expect(text).toContain("大格");
    expect(text).toContain("小局");
    if (panels.dage.length) {
      expect(text).toContain(panels.dage[0].name);
    } else {
      expect(text).toContain("当前盘暂未命中可判定的大格");
    }
    if (panels.xiaoju.length === 0) {
      expect(text).toContain("当前盘暂未命中已收录的小局条件");
    }
  });

  it("参考面板：展示已收录参考条目全文；无条目时如实说明", async () => {
    const panels = buildLiurenPanels({ date: "2026-10-17", time: "12:00:00" });
    render(<LiuRenNativeBoard chart={chart} />);
    const panel = await openTab("参考");
    const text = panel.textContent || "";
    if (panels.xiaojuReferences.length) {
      expect(text).toContain(panels.xiaojuReferences[0].name);
    } else {
      expect(text).toContain("当前盘暂无可展示的参考条目");
    }
  });

  it("概览面板：神煞/课体/旺衰与概览条目为当前盘真实命中", async () => {
    const panels = buildLiurenPanels({ date: "2026-10-17", time: "12:00:00" });
    render(<LiuRenNativeBoard chart={chart} />);
    const panel = await openTab("概览");
    const text = panel.textContent || "";
    expect(text).toContain("常用神煞");
    expect(text).toContain(panels.shensha.list[0].name);
    expect(text).toContain(panels.shensha.list[0].branch);
    if (panels.shensha.jianchuan) {
      expect(text).toContain(`课体结构 · ${panels.shensha.jianchuan.name}`);
    }
    if (panels.overview.length) {
      expect(text).toContain(panels.overview[0].name);
    } else {
      expect(text).toContain("当前盘未命中“天将发用来意诀/天将杂主吉凶”条目");
    }
  });

  it("占断面板：选占事类型后给主用神/关键神将/宜忌/相关毕法", async () => {
    render(<LiuRenNativeBoard chart={chart} />);
    const panel = await openTab("占断");
    expect(panel.textContent).toContain("选择具体占事");
    chooseSelectValue("六壬占事类型", "hunyin");
    await waitFor(() => expect(panel.textContent).toContain("婚姻"));
    const after = screen.getByRole("tabpanel").textContent || "";
    expect(after).toContain("主用神");
    expect(after).toContain("关键神将");
    expect(after).toContain("宜见");
    expect(after).toContain("忌见");
    expect(after).toContain("应期");
  });

  it("取象面板：三传关系与在位地支类象来自原版取象数据", async () => {
    const panels = buildLiurenPanels({ date: "2026-10-17", time: "12:00:00" });
    render(<LiuRenNativeBoard chart={chart} />);
    const panel = await openTab("取象");
    const text = panel.textContent || "";
    expect(text).toContain("三传关系");
    const first = panels.xiang[0];
    expect(first).toBeTruthy();
    expect(text).toContain(first.xiang.branch);
    expect(text).toContain(first.xiang.wuxing);
    if (first.xiang.symbol) {
      expect(text).toContain(first.xiang.symbol.slice(0, 12));
    }
  });

  it("七政面板：日（月将）为真实可得字段，缺星历者如实标注未取数", async () => {
    const panels = buildLiurenPanels({ date: "2026-10-17", time: "12:00:00" });
    render(<LiuRenNativeBoard chart={chart} />);
    const panel = await openTab("七政");
    const text = panel.textContent || "";
    for (const q of panels.qizheng) {
      expect(text).toContain(q.name);
      if (q.branch) expect(text).toContain(q.branch);
    }
    expect(text).toContain("未取数");
  });

  it("AI 快照携带右栏真实命中（格局/毕法/神煞/取象/七政），与面板同源", async () => {
    __resetAiSnapshots();
    const panels = buildLiurenPanels({ date: "2026-10-17", time: "12:00:00" });
    const view = render(<LiuRenNativeBoard chart={chart} />);
    await screen.findByRole("table", { name: "六壬天地盘" });
    const snaps = collectAiSnapshots();
    expect(snaps).toHaveLength(1);
    const text = snaps[0].text;
    expect(text).toContain("右栏·大格");
    if (panels.dage.length) expect(text).toContain(panels.dage[0].name);
    if (panels.bifa.length) expect(text).toContain(`${panels.bifa[0].no}.${panels.bifa[0].name}`);
    expect(text).toContain("右栏·常用神煞");
    expect(text).toContain(panels.shensha.list[0].name);
    if (panels.xiang.length) expect(text).toContain(panels.xiang[0].branch);
    expect(text).toContain("右栏·七政");
    view.unmount();
    __resetAiSnapshots();
  });
});
