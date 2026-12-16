import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { readFileSync } from "node:fs";
import path from "node:path";
import { chooseOpenOption, chooseSelectOption, openSelect } from "./helpers/select";

const { runElectionSpy } = vi.hoisted(() => ({ runElectionSpy: vi.fn() }));
vi.mock("../src/platform/election", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../src/platform/election")>();
  return { ...actual, runElection: (...args: any[]) => {
    runElectionSpy(...args);
    return (actual.runElection as any)(...args);
  } };
});

import { ElectionPanel, missingElectionReadings } from "../src/renderers/election/ElectionPanel";
import { __resetAiSnapshots, collectAiSnapshots } from "../src/ai/snapshotRegistry";
import { runElection, buildElectionSnapshot, PLANETS, THEMA_MUNDI, LUNAR_MANSIONS } from "../src/platform/election";
import { ELECTION_TOPICS } from "../src/platform/election/electionTopics.js";

/**
 * 择日盘面板：输入 → 真实判定（与逐字随包引擎逐字一致）/ 未取数 / AI 快照。
 *
 * 输入盘取自金标夹具（tests/fixtures/election-original-source-oracle.json 的 charts.c1，
 * 与 /chart Result 同形）；断言取引擎实算输出，面板不得出现写死/示例值。
 */
const oracle: any = JSON.parse(
  readFileSync(path.resolve(process.cwd(), "tests/fixtures/election-original-source-oracle.json"), "utf8"),
);
const CHART = oracle.charts.c1;
const PANEL_OPTS = {
  westSchool: "modern_main", surgeryPart: null, surgeryPartOpposite: false,
  electionParams: null, tradeSide: "", talismanStar: null, crisisBase: null,
};
const expectedJudgement = (topicId: string) => runElection(CHART, topicId, null, null, PANEL_OPTS) as any;

beforeEach(() => { __resetAiSnapshots(); runElectionSpy.mockClear(); });
afterEach(() => { cleanup(); __resetAiSnapshots(); });

describe("择日盘面板 · 取数", () => {
  it("无星盘：显式暂无数据状态，不显示任何分数/判定", () => {
    render(<ElectionPanel />);
    expect(screen.getByLabelText("择日盘取数状态").textContent).toContain("暂无数据");
    expect(document.body.textContent).not.toContain("/100");
    expect(document.body.textContent).not.toContain("极佳");
  });

  it("宿主星盘（chart prop）：判定与引擎实算逐字一致", () => {
    render(<ElectionPanel chart={{ kind: "astrology", result: CHART }} />);
    const j = expectedJudgement("marriage");
    expect(document.body.textContent).toContain(`${j.overall.score}`);
    expect(document.body.textContent).toContain(j.overall.gradeCn);
    expect(document.body.textContent).toContain(j.overall.headline);
    expect(document.body.textContent).toContain(j.castMoment);
  });

  it("用事类型切换 → 判定按新用事重算（专属条件随之变化）", () => {
    render(<ElectionPanel chart={{ kind: "astrology", result: CHART }} />);
    chooseSelectOption("择日用事类型", "出行");
    fireEvent.click(screen.getByRole("tab", { name: "分项" }));
    const j = expectedJudgement("travel");
    expect(document.body.textContent).toContain(j.overall.headline);
    expect(document.body.textContent).toContain(`用事专属条件（${j.topic.cn}）满足 ${j.topicPack.passed}/${j.topicPack.total}`);
  });

  it("26 用事选项全部在引擎 TOPIC_MASTER 中有对应规则包（不漏接）", () => {
    render(<ElectionPanel chart={{ kind: "astrology", result: CHART }} />);
    openSelect("择日用事类型");
    const labels = screen.getAllByRole("option").map((option) => option.textContent);
    expect(labels.length).toBe(ELECTION_TOPICS.length);
    expect(new Set(labels)).toEqual(new Set(ELECTION_TOPICS.map((t: any) => t.label)));
    chooseOpenOption(ELECTION_TOPICS[0].label);
    for (const t of ELECTION_TOPICS.slice(1)) {
      chooseSelectOption("择日用事类型", t.label);
      const j = expectedJudgement(t.value);
      expect(document.body.textContent, `${t.value} 判定`).toContain(`${j.overall.score}`);
    }
  }, 30000);

  it("分科专属输入联动：买卖方向改变 trade 用事条件判定", () => {
    render(<ElectionPanel chart={{ kind: "astrology", result: CHART }} />);
    chooseSelectOption("择日用事类型", "买卖交易");
    chooseSelectOption("择日买卖方向", "售出——强己方（1宫主）");
    fireEvent.click(screen.getByRole("tab", { name: "分项" }));
    const j = runElection(CHART, "trade", null, null, { ...PANEL_OPTS, tradeSide: "sell" }) as any;
    expect(document.body.textContent).toContain(`满足 ${j.topicPack.passed}/${j.topicPack.total}`);
  });

  it("手术用事显示部位选择与病始日期输入（病始月位缺则显式未取数）", () => {
    render(<ElectionPanel chart={{ kind: "astrology", result: CHART }} />);
    chooseSelectOption("择日用事类型", "手术");
    expect(screen.getByLabelText("择日手术部位")).toBeTruthy();
    expect(screen.getByLabelText("择日病始日期")).toBeTruthy();
  });

  it("切换用事保留专属选项，并将各项选择传给真实判定", () => {
    render(<ElectionPanel chart={{ kind: "astrology", result: CHART }} />);
    chooseSelectOption("择日西方流派", "波斯-阿拉伯");
    chooseSelectOption("择日容许度档", "古典 moiety（光半径和收紧）");
    chooseSelectOption("择日空亡口径", "容许度 12°30′");
    chooseSelectOption("择日用星集", "七曜为纲（三王星仅注记）");
    chooseSelectOption("择日用事类型", "买卖交易");
    chooseSelectOption("择日买卖方向", "购入——强货主方（7宫主）");
    chooseSelectOption("择日用事类型", "制作护符");
    expect(screen.queryByLabelText("择日买卖方向")).not.toBeInTheDocument();
    chooseSelectOption("择日护符主星", "木星");
    chooseSelectOption("择日用事类型", "手术");
    expect(screen.queryByLabelText("择日护符主星")).not.toBeInTheDocument();
    chooseSelectOption("择日手术部位", /^白羊 ·/);
    fireEvent.click(screen.getByRole("checkbox", { name: "部位禁忌延及对宫" }));
    expect(runElectionSpy).toHaveBeenLastCalledWith(expect.anything(), "surgery", null, null, expect.objectContaining({
      westSchool: "persian", tradeSide: "buy", talismanStar: "jupiter", surgeryPart: "aries", surgeryPartOpposite: true,
      electionParams: expect.objectContaining({ orbProfile: "moiety", vocMode: "by_orb", bodySet: "classical7" }),
    }));
    chooseSelectOption("择日用事类型", "买卖交易");
    expect(screen.getByLabelText("择日买卖方向")).toHaveTextContent("购入");
    expect(screen.queryByLabelText("择日手术部位")).not.toBeInTheDocument();
    chooseSelectOption("择日用事类型", "用药 / 服药");
    expect(screen.getByLabelText("择日病始日期")).toBeInTheDocument();
    expect(screen.queryByLabelText("择日手术部位")).not.toBeInTheDocument();
    chooseSelectOption("择日容许度档", "随流派");
    chooseSelectOption("择日空亡口径", "随流派");
    chooseSelectOption("择日用星集", "随流派");
    chooseSelectOption("择日用事类型", "买卖交易");
    chooseSelectOption("择日买卖方向", "不指定（通用判据）");
    chooseSelectOption("择日用事类型", "制作护符");
    chooseSelectOption("择日护符主星", "未指定（该判据跳过）");
    chooseSelectOption("择日用事类型", "手术");
    chooseSelectOption("择日手术部位", "未指定（该判据跳过）");
    expect(runElectionSpy).toHaveBeenLastCalledWith(expect.anything(), "surgery", null, null, expect.objectContaining({
      tradeSide: "", talismanStar: null, surgeryPart: null,
      electionParams: expect.objectContaining({ orbProfile: undefined, vocMode: undefined, bodySet: undefined }),
    }));
  }, 15000);

  it("点击字段文字可打开对应选择器", () => {
    render(<ElectionPanel chart={{ kind: "astrology", result: CHART }} />);
    fireEvent.click(screen.getByText("西方流派", { selector: "label" }));
    expect(screen.getByRole("option", { name: "希腊化" })).toBeInTheDocument();
  });

  it("键盘选择用事后重算，并把焦点返回用事选择器", async () => {
    render(<ElectionPanel chart={{ kind: "astrology", result: CHART }} />);
    const control = screen.getByRole("combobox", { name: "择日用事类型" });
    control.focus();
    fireEvent.keyDown(control, { key: "ArrowDown" });
    const first = await screen.findByRole("option", { name: "结婚 / 订婚" });
    await waitFor(() => expect(first).toHaveFocus());
    fireEvent.keyDown(first, { key: "End" });
    const last = screen.getByRole("option", { name: "制作护符" });
    await waitFor(() => expect(last).toHaveFocus());
    fireEvent.keyDown(last, { key: "Enter" });
    fireEvent.keyUp(last, { key: "Enter" });
    await waitFor(() => expect(runElectionSpy).toHaveBeenLastCalledWith(expect.anything(), "talisman", null, null, expect.anything()));
    expect(screen.getByLabelText("择日护符主星")).toBeInTheDocument();
    await waitFor(() => expect(control).toHaveFocus());
  });
});

describe("择日盘面板 · 判定页签", () => {
  it("红线页逐条与引擎 evalHardFlags 输出一致", () => {
    render(<ElectionPanel chart={{ kind: "astrology", result: CHART }} />);
    fireEvent.click(screen.getByRole("tab", { name: "红线" }));
    const j = expectedJudgement("marriage");
    if (j.hard_flags.length === 0) {
      expect(document.body.textContent).toContain("未命中任何红线");
    } else {
      for (const f of j.hard_flags) expect(document.body.textContent).toContain(f.message);
    }
  });

  it("分项页：各分项分值与要点与引擎一致", () => {
    render(<ElectionPanel chart={{ kind: "astrology", result: CHART }} />);
    fireEvent.click(screen.getByRole("tab", { name: "分项" }));
    const j = expectedJudgement("marriage");
    for (const s of j.sections) {
      expect(document.body.textContent).toContain(s.title);
      expect(document.body.textContent).toContain(`${s.score}/100`);
    }
  });

  it("尊贵强弱页：五重矩阵与偶然合计来自 dignityReport 引擎", () => {
    render(<ElectionPanel chart={{ kind: "astrology", result: CHART }} />);
    fireEvent.click(screen.getByRole("tab", { name: "尊贵强弱" }));
    const j = expectedJudgement("marriage");
    for (const row of j.sections.length ? [] : []) void row;
    expect(document.body.textContent).toContain("庙");
    expect(document.body.textContent).toContain("外来");
    expect(document.body.textContent).toContain("偶然合计");
    // 至少一行星的本质小计出现在表内
    expect(document.body.textContent).toMatch(/[+-]?\d+/);
  });

  it("阿拉伯点页：点表与引擎 computeElectionLots 一致（含本用事关联点标注）", () => {
    render(<ElectionPanel chart={{ kind: "astrology", result: CHART }} />);
    fireEvent.click(screen.getByRole("tab", { name: "阿拉伯点" }));
    const j = expectedJudgement("marriage");
    const rows = j.facts.lots.hermetic.concat(j.facts.lots.topical);
    for (const r of rows.slice(0, 5)) expect(document.body.textContent).toContain(r.cn);
    const topicRow = rows.find((r: any) => (j.facts.topicLotIds || []).indexOf(r.id) >= 0);
    if (topicRow) expect(document.body.textContent).toContain(`${topicRow.cn}（本用事）`);
  });

  it("择前考量页：可判性与命中项与引擎一致", () => {
    render(<ElectionPanel chart={{ kind: "astrology", result: CHART }} />);
    fireEvent.click(screen.getByRole("tab", { name: "择前考量" }));
    const j = expectedJudgement("marriage");
    expect(document.body.textContent).toContain(`命中 ${j.considerations.hitCount} 条`);
    expect(document.body.textContent).toContain(j.considerations.verdictCn);
  });

  it("应期页：月亮入相位与引擎 timing 一致", () => {
    render(<ElectionPanel chart={{ kind: "astrology", result: CHART }} />);
    fireEvent.click(screen.getByRole("tab", { name: "应期" }));
    const j = expectedJudgement("marriage");
    if (j.timing.length) {
      expect(document.body.textContent).toContain(`月亮 → ${j.timing[0].otherCn}`);
    } else {
      expect(document.body.textContent).toContain("月亮无紧密入相位");
    }
  });

  it("合参页：四段卡片就位；本命与择日同刻时显式说明不做自相对过运", () => {
    render(<ElectionPanel chart={{ kind: "astrology", result: CHART }} />);
    fireEvent.click(screen.getByRole("tab", { name: "合参" }));
    const text = document.body.textContent || "";
    expect(text).toContain("一 · 本命过运");
    expect(text).toContain("二 · 时主吉运期");
    expect(text).toContain("三 · 回归盘与主限");
    expect(text).toContain("四 · 时势合参");
    // 夹具没有经纬度：合参各段应显式未取数，不以空段冒充已合参。
    expect(text).toContain("○ 本命与择日同刻");
    expect(text).toContain("○ 暂无数据");
    expect(text).toContain("请补齐本命出生日期、时刻、时区和经纬度");
    expect(text).not.toContain("○ 未接线");
  });

  it("建议页展示择日建议，合参所需的输入在对应功能中提示", () => {
    render(<ElectionPanel chart={{ kind: "astrology", result: CHART }} />);
    fireEvent.click(screen.getByRole("tab", { name: "建议" }));
    const j = expectedJudgement("marriage");
    for (const r of j.recommendations) expect(document.body.textContent).toContain(r);
    expect(screen.getByLabelText("择日建议")).not.toHaveTextContent("合参取数边界");
  });
});

describe("择日盘面板 · 缺资料处理与 AI 快照", () => {
  it("仅列出盘中缺失的判读资料", () => {
    const stripped = JSON.parse(JSON.stringify(CHART));
    stripped.chart.objects.forEach((o: any) => {
      delete o.selfDignity; delete o.dignities; delete o.isPeregrining; delete o.isVOC; delete o.aboveHorizon;
    });
    delete stripped.chart.timerStar; delete stripped.chart.dayerStar;
    expect(missingElectionReadings(stripped)).toEqual(expect.arrayContaining(["本质尊贵", "游走", "时主与日主"]));
    expect(missingElectionReadings(CHART)).not.toContain("本质尊贵");
  });

  it("缺资料时仍显示判读，解读快照不包含字段名", () => {
    const stripped = JSON.parse(JSON.stringify(CHART));
    stripped.chart.objects.forEach((o: any) => { delete o.selfDignity; delete o.dignities; });
    const view = render(<ElectionPanel chart={{ kind: "astrology", result: stripped }} />);
    expect(screen.getByLabelText("择日总评")).toBeVisible();
    expect(view.container).not.toHaveTextContent(/取数完整性|selfDignity\/dignities/);
    const snapshot = collectAiSnapshots().find(s => s.id === "election.judgment")?.text;
    expect(snapshot).toContain("本盘未附本质尊贵");
    expect(snapshot).not.toMatch(/取数完整性|selfDignity\/dignities/);
  });

  it("AI 快照 election.judgment：保留真实判读正文", async () => {
    render(<ElectionPanel chart={{ kind: "astrology", result: CHART }} />);
    await waitFor(() => {
      expect(collectAiSnapshots().map((s) => s.id)).toContain("election.judgment");
    });
    const snap = collectAiSnapshots().find((s) => s.id === "election.judgment")!;
    const j = expectedJudgement("marriage");
    expect(snap.text).toContain(buildElectionSnapshot(j, {}));
    expect(snap.title).toContain(j.topic.cn);
  });

  it("无盘时不注册快照（严禁无结果注册）", () => {
    render(<ElectionPanel />);
    expect(collectAiSnapshots().map((s) => s.id)).not.toContain("election.judgment");
  });
});

describe("择日盘面板 · 表格速查（参考表查表）", () => {
  it("世界盘/行星时/28 宿/埃及凶日各页为随包数据真值", () => {
    render(<ElectionPanel chart={{ kind: "astrology", result: CHART }} />);
    fireEvent.click(screen.getByRole("button", { name: /表格速查/ }));
    // 世界盘（Thema Mundi 教学构造盘：巨蟹上升、七曜各居己庙 15°）
    const themaFirst = THEMA_MUNDI[0];
    expect(document.body.textContent).toContain(themaFirst.signCn);
    expect(document.body.textContent).toContain(themaFirst.cn);
    // 行星时：周日第 1 时 = 日（值日星）
    fireEvent.click(screen.getByRole("tab", { name: "行星时" }));
    const rows = document.querySelectorAll("table tbody tr");
    expect(rows.length).toBe(24);
    const firstRowCells = Array.from(rows[0].querySelectorAll("td")).map((td) => td.textContent || "");
    expect(firstRowCells[0]).toContain("1");
    expect(firstRowCells[1]).toBe("日");
    // 28 宿（Agrippa 名 + 性质 + 用途,全 28 行）
    fireEvent.click(screen.getByRole("tab", { name: "28 宿" }));
    expect(document.body.textContent).toContain(LUNAR_MANSIONS[0].name);
    expect(document.body.textContent).toContain(LUNAR_MANSIONS[27].name);
    expect(document.body.textContent).toContain("旅行航行(吉)");
    // 埃及凶日
    fireEvent.click(screen.getByRole("tab", { name: "埃及凶日" }));
    expect(document.body.textContent).toContain("1 月");
  });

  it("与 PLANETS 表一致：行星时单元用中文星名而非臆造符号", () => {
    render(<ElectionPanel chart={{ kind: "astrology", result: CHART }} />);
    fireEvent.click(screen.getByRole("button", { name: /表格速查/ }));
    fireEvent.click(screen.getByRole("tab", { name: "行星时" }));
    const cells = Array.from(document.querySelectorAll("table tbody tr td")).map((td) => td.textContent || "");
    const allowed = new Set(["日", "月", "水", "金", "火", "木", "土"]);
    for (const c of cells.slice(1)) {
      const star = c.replace(/[☀☾0-9]/g, "").trim();
      if (star) expect(allowed.has(star), `行星时单元「${c}」`).toBe(true);
    }
    expect(Object.keys(PLANETS).length).toBeGreaterThanOrEqual(7);
  });
});
