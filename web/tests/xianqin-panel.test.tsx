import React from "react";
import { beforeEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { XianQinPanel } from "../src/renderers/xianqin/XianQinPanel";
import { setYanqinSchool } from "../src/platform/yanqin/yanqinStore.js";
import { chooseSelectValue } from "./helpers/select";

/**
 * 万化仙禽 / xianqin 面板（原版 YanQinChart + YanQinControls + YanQinBranchPanel 合成）。
 *
 * 期望值全部来自原版引擎金标（tests/fixtures/yanqin-oracle.json 的 panelSamples，
 * 由 scripts/generate-yanqin-oracle.cjs 直执行原版模块冻结）：
 * 2008-01-01 12:30（庚子日 3元3将 火曜，默认池本理）→ 年禽箕水豹 / 月禽毕月乌(农历十一月) /
 * 日禽翼火蛇 / 时禽星日马 / 翻禽翼火蛇 / 倒将主毕月乌；投胎朱雀；值日「翼」凶。
 */
const TAB = (name: string) => screen.getByRole("tab", { name });

beforeEach(() => {
  setYanqinSchool("chibenli");
});

describe("xianqin 面板 · 四子页签真实值来自引擎（2008-01-01 12:30）", () => {
  it("起禽：日/月/年/时禽与元将=原版金标真值", () => {
    const { container } = render(<XianQinPanel dateStr="2008-01-01" timeStr="12:30:00" gender={1} />);
    fireEvent.click(TAB("起禽"));
    const html = container.innerHTML;
    expect(html).toContain("庚子日");
    expect(html).toContain("3元3将");
    expect(html).toContain("箕水豹"); // 年禽
    expect(html).toContain("毕月乌"); // 月禽（农历十一月，lunar-javascript 实算）
    expect(html).toContain("翼火蛇"); // 日禽 / 翻禽
    expect(html).toContain("星日马"); // 时禽（旬头位移加）
    expect(html).toContain("起禽推导");
    expect(html).toContain("春"); // 日禽翼宿旺于春（四季歌）
  });

  it("择日：值日吉凶歌逐字 + 四事项（翼=凶/凶/凶/家破）", () => {
    const { container } = render(<XianQinPanel dateStr="2008-01-01" timeStr="12:30:00" />);
    fireEvent.click(TAB("择日"));
    let html = container.innerHTML;
    expect(html).toContain("值日吉凶歌");
    expect(html).toContain("翼星不利架高"); // ZHIRI_JIXIONG['翼'].verse
    expect(html).toContain("凶");           // nature
    fireEvent.click(TAB("四事项"));
    html = container.innerHTML;
    expect(html).toContain("家破");         // SISHI_YIJI['翼'][3]
    expect(html).toContain("嫁娶");
  });

  it("占卜：三传四课 + 我彼（池本理默认 翻禽=我/倒将=彼）+ 锁泊", () => {
    const { container } = render(<XianQinPanel dateStr="2008-01-01" timeStr="12:30:00" />);
    fireEvent.click(TAB("占卜"));
    const html = container.innerHTML;
    expect(html).toContain("三传四课");
    expect(html).toContain("初传 / 日禽(共用)");
    expect(html).toContain("翼火蛇");
    expect(html).toContain("毕月乌");
    expect(html).toContain("彼克我"); // 月曜水克火曜火 → theyWin
    expect(html).toContain("落「井」"); // 我禽(翼·火曜,长生寅)午时锁泊
    expect(html).toContain("落「月」"); // 彼禽(毕·月曜,长生未)午时锁泊
  });

  it("投胎：农历十一月午时 → 朱雀 + 逐字断语", () => {
    const { container } = render(<XianQinPanel dateStr="2008-01-01" timeStr="12:30:00" gender={1} />);
    fireEvent.click(TAB("投胎"));
    const html = container.innerHTML;
    expect(html).toContain("投胎度数");
    expect(html).toContain("朱雀");       // toutaiDu(11, 午)
    expect(html).toContain("口才文明");   // TOUTAI_DUAN['朱雀']
    expect(html).toContain("男命");
  });

  it("盘/定局/拆字/宿曜 子页签真值（原版三组件内容齐备）", () => {
    const { container } = render(<XianQinPanel dateStr="2008-01-01" timeStr="12:30:00" />);
    expect(screen.getByRole("img", { name: "圆形演禽盘" })).toBeTruthy();
    fireEvent.click(TAB("定局"));
    expect(container.innerHTML).toContain("日禽 60×7");
    expect(container.innerHTML).toContain("甲子");
    fireEvent.click(TAB("拆字"));
    expect(container.innerHTML).toContain("拆字演禽");
    fireEvent.click(TAB("宿曜"));
    expect(container.innerHTML).toContain("三九秘法");
    fireEvent.click(TAB("盘"));
    expect(container.innerHTML).toContain("三传流转");
    expect(container.textContent).toContain("翻禽=我/倒将=彼(池本理宗本)");
    expect(container.textContent).not.toContain("中传时禽(我/体)");
  });

  it("演法采用共享设置分组、判读卡片和五行配色", () => {
    render(<XianQinPanel dateStr="2008-01-01" timeStr="12:30:00" initialSub="pan" />);
    expect(screen.getByText("演法设置").closest(".xy-workbench-section")).not.toBeNull();
    expect(screen.getByRole("region", { name: "演禽事盘存档" })).toHaveAttribute("data-slot", "card");
    expect(screen.getByText(/三传流转/).closest('[data-slot="card"]')).not.toBeNull();
    const wheel = screen.getByRole("img", { name: "圆形演禽盘" });
    expect(wheel.closest('[data-slot="card"]')).not.toBeNull();
    const mansionLabels = [...wheel.querySelectorAll("g text:first-of-type")];
    expect(mansionLabels).toHaveLength(12);
    for (const label of mansionLabels) {
      expect(label.getAttribute("fill")).toMatch(/^var\(--horosa-bazi-(wood|fire|earth|metal|water)\)$/);
    }
  });
});

describe("xianqin 面板 · 性别规范化（props.gender 优先 + 防真值误判，回归原版 smoke）", () => {
  const toutaiHtml = (props: any) => {
    const { container } = render(<XianQinPanel dateStr="2008-01-01" timeStr="12:30:00" {...props} />);
    fireEvent.click(TAB("投胎"));
    return container.innerHTML;
  };
  it("gender=1(男)→ 男命；gender=0 / '0' / 'Female' / 'F' / '女' → 女命", () => {
    expect(toutaiHtml({ gender: 1 })).toContain("男命");
    cleanup();
    [0, "0", "Female", "F", "女"].forEach((g) => {
      const html = toutaiHtml({ gender: g });
      expect(html, `gender=${g}`).toContain("女命");
      expect(html, `gender=${g}`).not.toContain("男命");
      cleanup();
    });
  });
  it("props.gender 缺省 → 回退 chart.params.gender（'女' → 女命）", () => {
    const html = toutaiHtml({ chart: { params: { date: "2008-01-01", time: "12:30:00", gender: "女" } }, dateStr: undefined, timeStr: undefined });
    expect(html).toContain("女命");
  });
});

describe("xianqin 面板 · 流派/互锁开关共享 store 真实生效", () => {
  it("切流派 凤凰(时禽=我/翻禽=彼) → 占卜我彼与判语改变（火 vs 火比和）", () => {
    const { container } = render(<XianQinPanel dateStr="2008-01-01" timeStr="12:30:00" />);
    fireEvent.click(screen.getByRole("tab", { name: "占卜" }));
    expect(container.innerHTML).toContain("彼克我");
    chooseSelectValue("流派", "fenghuang");
    const html = container.innerHTML;
    // 时禽星日马(日曜→火) vs 翻禽翼火蛇(火曜→火) = 比和
    expect(html).toContain("比和");
    expect(html).not.toContain("彼克我");
  });
  it("高级开关：月禽口诀 A→B，月禽 毕月乌 → 氐土貉（原版金标值）", () => {
    const { container } = render(<XianQinPanel dateStr="2008-01-01" timeStr="12:30:00" />);
    fireEvent.click(TAB("起禽"));
    const monthChip = () => container.querySelector('[data-xq-chip="月禽"]')!.textContent;
    expect(monthChip()).toContain("毕月乌");
    fireEvent.click(screen.getByRole("button", { name: /高级/ }));
    chooseSelectValue("月禽口诀", "B");
    expect(monthChip()).toContain("氐土貉");
  });
  it("预设 江西派（含参筹秘书口径）：池本理不载活曜 → 切预设后现活曜真值（毕月乌）", () => {
    const { container } = render(<XianQinPanel dateStr="2008-01-01" timeStr="12:30:00" />);
    fireEvent.click(TAB("起禽"));
    expect(container.querySelector('[data-xq-chip="活曜"]')).toBeNull();
    chooseSelectValue("流派", "jiangxi");
    expect(container.querySelector('[data-xq-chip="活曜"]')!.textContent).toContain("毕月乌");
  });
});

describe("xianqin 面板 · 缺时间/缺数据显式「未取数」，绝不伪造", () => {
  it("无 dateStr/timeStr/chart → 未取数，不渲染任何起禽结果", () => {
    const { container } = render(<XianQinPanel />);
    const html = container.innerHTML;
    expect(html).toContain("暂无数据");
    expect(html).not.toContain("起禽推导");
    expect(container.querySelector('[role="img"]')).toBeNull();
  });
  it("dateStr 非法 → 未取数", () => {
    const { container } = render(<XianQinPanel dateStr="不是日期" timeStr="12:00:00" />);
    expect(container.innerHTML).toContain("暂无数据");
  });
  it("chart.params.date/time 兜底（无显式 props）→ 真实起禽", () => {
    const { container } = render(<XianQinPanel chart={{ params: { date: "2008-01-01", time: "12:30:00", gender: "男" } }} />);
    fireEvent.click(TAB("起禽"));
    expect(container.innerHTML).toContain("翼火蛇");
  });
  it("BC(-12026-07-19)：日禽/时禽照算(真值)，农历月域外无桥 → 月禽/投胎显式「未取数」", () => {
    const { container } = render(<XianQinPanel dateStr="-12026-07-19" timeStr="12:00:00" />);
    fireEvent.click(TAB("起禽"));
    const html = container.innerHTML;
    expect(html).toContain("亢金龙"); // 日禽（BC 真值，原版金标）
    expect(html).toContain("角木蛟"); // 年禽
    expect(html).toContain("牛金牛"); // 时禽（旬头位移加）
    expect(container.querySelector('[data-xq-chip="月禽"]')!.textContent).toContain("暂无数据");
    fireEvent.click(TAB("投胎"));
    expect(container.querySelector('[data-xq-toutai="missing"]')).not.toBeNull();
    expect(container.querySelector('[data-xq-toutai="ok"]')).toBeNull();
    expect(container.innerHTML).toContain("暂无数据");
  });
  it("lunarMonth 桥注入（域外）→ 月禽/投胎得真值（不再未取数）", () => {
    const { container } = render(<XianQinPanel dateStr="-12026-07-19" timeStr="12:00:00" lunarMonth={3} />);
    fireEvent.click(TAB("投胎"));
    // 农历3月午时 → 投胎环位 (3-1)-(6-2) = -2 → 10 → 鸳鸯（原版引擎金标真值）
    expect(container.innerHTML).toContain("鸳鸯");
  });
});
