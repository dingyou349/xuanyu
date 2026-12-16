import { describe, expect, it, afterEach, vi } from "vitest";
import { render, screen, fireEvent, within, cleanup } from "@testing-library/react";
import oracle from "./fixtures/mundane-original-source-oracle.json";
import { MundanePanel } from "../src/renderers/mundane/MundanePanel";
import { collectAiSnapshots } from "../src/ai/snapshotRegistry";

/**
 * 世俗占星面板：真实值、缺参数未取数、后端缺失 fail-closed、AI 快照。
 *
 * 断言用到的期望值一律取自 `mundane-original-source-oracle.json`（由
 * scripts/generate-mundane-oracle.cjs 直接执行原版 astrostudyui 代码冻结），
 * 面板不得自行编造任何数值。
 */

const META = (oracle as any).meta;
const CHARTS = META.charts as Record<string, any>;
const CASES = (oracle as any).cases as Array<{ fn: string; args: any[]; expected: any }>;

function golden(fn: string, match: (c: any) => boolean): any {
  const found = CASES.find((c) => c.fn === fn && match(c));
  if (!found) throw new Error(`fixture 缺金标 ${fn}`);
  return found.expected;
}

const isDayFacts = (c: any) => c.args[0] && c.args[0].__factsOf === "day";

const DAY = CHARTS.day;
const YEAR = 2024;

afterEach(() => { cleanup(); vi.restoreAllMocks(); });

function renderPanel(props: any) {
  return render(<MundanePanel {...props} />);
}

/** 把字面量编成安全正则（判词里含 () 等正则元字符）。 */
function esc(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** 切到某个右栏页签（页签是 role=tab 的按钮）。 */
function openTab(name: string) {
  fireEvent.click(screen.getByRole("tab", { name }));
}

async function choose(name: string, label: string) {
  fireEvent.click(screen.getByRole("combobox", { name }));
  const option = await screen.findByRole("option", { name: label });
  fireEvent.pointerDown(option, { pointerType: "mouse" });
  fireEvent.click(option);
}

describe("世俗占星面板 · 缺参数一律显式未取数", () => {
  it("完全缺参数时不出任何判定卡，只出「未取数」", () => {
    renderPanel({});
    const root = screen.getByLabelText("世俗占星");
    expect(within(root).getAllByText(/暂无数据/).length).toBeGreaterThan(0);
    // 无真实盘 → 不得出现金标中的判词
    expect(within(root).queryByText(/定局 · 年主/)).toBeNull();
    expect(within(root).queryByText(/散布型 Splash/)).toBeNull();
  });

  it("只给年份不给盘 → 大年时代可算(纯常量派生)，判读层仍显未取数", async () => {
    renderPanel({ year: YEAR });
    await choose("世俗盘类型", "行星周期");
    openTab("大年时代");
    const root = screen.getByLabelText("世俗占星");
    const age = golden("computeCurrentAge", (c) => c.args[0] === YEAR && c.args[1] === "fagan");
    expect(within(root).getByText(new RegExp(`${YEAR} 年春分点`))).toBeTruthy();
    expect(within(root).getByText(new RegExp(esc(`${age.signCn}座时代`)))).toBeTruthy();
    expect(within(root).getAllByText(/暂无数据/).length).toBeGreaterThan(0);
  });
});

describe("世俗占星面板 · 真实盘面与判定（原版金标对照）", () => {
  it("概览页出年盘/入境骨架的真实判定（上升·年主星落宫）", () => {
    renderPanel({ chart: DAY, year: YEAR });
    const root = screen.getByLabelText("世俗占星");
    const skel = golden("describeIngressSkeleton", isDayFacts);
    expect(within(root).getByText(/入境判读骨架/)).toBeTruthy();
    expect(within(root).getAllByText(new RegExp(esc(skel.ascSignCn))).length).toBeGreaterThan(0);
    expect(
      within(root).getAllByText(new RegExp(esc(`${skel.ascRulerCn} 落 第${skel.ascRulerHouse}宫`))).length,
    ).toBeGreaterThan(0);
  });

  it("判读页出定局年主/盘型分布/行星落世俗宫的真实值", () => {
    renderPanel({ chart: DAY, year: YEAR });
    openTab("判读");
    const root = screen.getByLabelText("世俗占星");
    const victor = golden("describeMundaneVictor", (c) => isDayFacts(c) && c.args[1] === "modern");
    expect(within(root).getByText(new RegExp(esc(`${victor.victorCn} · 年主星`)))).toBeTruthy();
    expect(within(root).getByText(new RegExp(esc(`累分 ${victor.maxScore}`)))).toBeTruthy();

    const dist = golden("mundaneDistribution", (c) => isDayFacts(c) && c.args[1] === true);
    expect(within(root).getByText(new RegExp(esc(dist.jonesInfo.cn)))).toBeTruthy();

    const rows = golden("describeMundaneChart", isDayFacts);
    const first = rows[0];
    expect(within(root).getByText(new RegExp(esc(`${first.planetCn} 第${first.house}宫 · ${first.houseMeaning}`)))).toBeTruthy();
    expect(rows.length).toBeGreaterThan(5);
  });

  it("恒星页出岁差校正后的真实恒星命中", () => {
    renderPanel({ chart: DAY, year: YEAR });
    openTab("恒星");
    const root = screen.getByLabelText("世俗占星");
    const points = [
      { key: "sun", cn: "太阳", lon: 135.5 }, { key: "moon", cn: "月亮", lon: 95.2 },
      { key: "mercury", cn: "水星", lon: 165.1 }, { key: "venus", cn: "金星", lon: 200.3 },
      { key: "mars", cn: "火星", lon: 10.4 }, { key: "jupiter", cn: "木星", lon: 255.6 },
      { key: "saturn", cn: "土星", lon: 285.7 }, { key: "uranus", cn: "天王星", lon: 47.9 },
      { key: "neptune", cn: "海王星", lon: 333.2 }, { key: "pluto", cn: "冥王星", lon: 302.6 },
      { key: "asc", cn: "上升", lon: 120 }, { key: "mc", cn: "天顶", lon: 210 },
    ];
    const hits = golden("mundaneFixedStarHits", (c) => JSON.stringify(c.args[0]) === JSON.stringify(points) && c.args[1] === YEAR && c.args[2] === 1.5);
    expect(hits.length).toBeGreaterThan(0);
    expect(within(root).getAllByText(new RegExp(esc(hits[0].starCn))).length).toBeGreaterThan(0);
    expect(within(root).getByText(new RegExp(esc(`${YEAR} 年岁差校正`)))).toBeTruthy();
  });

  it("分野页出四轴分野(含国家/城市条目)", () => {
    renderPanel({ chart: DAY, year: YEAR });
    openTab("分野");
    const root = screen.getByLabelText("世俗占星");
    const ch = golden("describeChorography", (c) => isDayFacts(c) && c.args[1] === "modern");
    expect(within(root).getByText(/地理分野/)).toBeTruthy();
    expect(within(root).getAllByText(new RegExp(esc(ch.axes[0].regions.countries[0]))).length).toBeGreaterThan(0);
  });

  it("地区盘推运页出小限/法达真实值（建置年×目标年）", async () => {
    renderPanel({ chart: DAY, year: YEAR });
    await choose("世俗盘类型", "地区盘");
    const root = screen.getByLabelText("世俗占星");
    openTab("推运");
    fireEvent.change(within(root).getByLabelText("建置年"), { target: { value: "1977" } });
    const prof = golden("mundaneProfection", (c) => c.args[0] === "leo" && c.args[1] === YEAR - 1977);
    expect(within(root).getByText(new RegExp(esc(`年小限 ${prof.profectedSignCn}`)))).toBeTruthy();
    expect(within(root).getByText(new RegExp(esc(`激活第 ${prof.activatedHouse} 宫`)))).toBeTruthy();
  });

  it("世运卜卦页出三类问判的真实取值明细", async () => {
    renderPanel({ chart: DAY, year: YEAR });
    await choose("世俗盘类型", "世运卜卦");
    const root = screen.getByLabelText("世俗占星");
    const war = golden("describeWarQuestion", isDayFacts);
    expect(within(root).getByText(war.verdict.text)).toBeTruthy();
    await choose("问题类型", "天气");
    const weather = golden("describeWeatherQuestion", isDayFacts);
    expect(within(root).getByText(weather.tone)).toBeTruthy();
  });
});

describe("世俗占星面板 · 后端缺失时 fail-closed", () => {
  it("事件扫描失败时显示可重试的提示", async () => {
    renderPanel({ chart: DAY, year: YEAR });
    await choose("世俗盘类型", "新月图");
    const root = screen.getByLabelText("世俗占星");
    fireEvent.click(within(root).getByRole("button", { name: /扫描/ }));
    expect(await within(root).findByText(/本地计算服务暂未返回结果，请稍后重试/)).toBeVisible();
    expect(root).not.toHaveTextContent(/\/astroextra\/|Rust/);
    // 事件列表必须为空（不得以示例时刻填充）
    expect(within(root).queryByText(/新月图判读/)).toBeNull();
  });

  it("相位格局计算失败时隐藏接口细节", async () => {
    const fetchAnalysis = vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("/astroextra/analysis unavailable"));
    renderPanel({ chart: { ...DAY, params: { ...DAY.params, date: "2024-03-20" } }, year: YEAR, lat: 30, lon: 120 });
    openTab("判读");
    const root = screen.getByLabelText("世俗占星");
    expect(within(root).getByText("相位格局")).toBeVisible();
    expect(await within(root).findByRole("alert")).toHaveTextContent("格局计算失败");
    expect(fetchAnalysis).toHaveBeenCalled();
    expect(root).not.toHaveTextContent(/detect_patterns|\/astroextra\//);
  });
});

describe("世俗占星面板 · AI 快照", () => {
  it("有真实盘时注册 mundane.pan 快照，且内容取自真实判定", () => {
    renderPanel({ chart: DAY, year: YEAR });
    const snap = collectAiSnapshots().find((s) => s.id === "mundane.pan");
    expect(snap).toBeTruthy();
    expect(snap!.title).toContain("世俗");
    const victor = golden("describeMundaneVictor", (c) => isDayFacts(c) && c.args[1] === "modern");
    expect(snap!.text).toContain(victor.victorCn);
  });

  it("缺盘时不注册快照（不得写入空/伪造内容）", () => {
    renderPanel({ year: YEAR });
    expect(collectAiSnapshots().find((s) => s.id === "mundane.pan")).toBeUndefined();
  });
});


it("shares the mundane information-card shell while preserving its sections", () => {
  const {container} = renderPanel({chart: DAY, year: YEAR});
  const blocks = [...container.querySelectorAll("section.mundane-block")];
  expect(blocks.length).toBeGreaterThan(0);
  for (const block of blocks) {
    expect(block.getAttribute("data-slot")).toBe("card");
    expect(block.querySelector("[data-slot=section-header]")).toBeTruthy();
  }
});
