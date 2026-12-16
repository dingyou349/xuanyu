import { describe, expect, it } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { readFileSync } from "node:fs";
import path from "node:path";
import { YiZhangJingPanel } from "../src/renderers/yizhangjing/YiZhangJingPanel";
import { starLabel } from "../src/platform/yizhangjing";

/**
 * 一掌经面板渲染契约（原版 components/yizhangjing/__tests__/yizhangjingRender.test.js 关键断言的移动端复现）。
 *
 * 不复刻原版 class 组件直调 render 的白盒法，实际 mount 面板并以页签点击切换，
 * 断言：中栏命盘/右栏 7+1 页签、真实引擎值（与金标模型同源）、开关真联动（防死开关）、缺输入显式「未取数」。
 * 期望值全部取自 `tests/fixtures/yizhangjing-oracle.json`（原版金标），不写死猜测值。
 */
const oracle: any = JSON.parse(
	readFileSync(path.resolve(process.cwd(), "tests/fixtures/yizhangjing-oracle.json"), "utf8"),
);
const CASES: any[] = Array.isArray(oracle.cases) ? oracle.cases : [];

const ANCHOR_DATE = "1985-06-20";
const ANCHOR_TIME = "09:30:00";

const sortKeys = (o: any) => Object.keys(o || {}).sort();
const optsKey = (o: any) => JSON.stringify(o || {}, sortKeys(o));

/** anchor 例：原版测试同参数（1985-06-20 09:30:00·男·lon120·timeAlg1），按 opts 档取金标。 */
const anchorOf = (opts: any = {}) => {
	const found = CASES.find((c) => c.params.date === ANCHOR_DATE
		&& c.params.time === ANCHOR_TIME
		&& c.params.lon === 120 && c.params.timeAlg === 1 && c.params.gender === 1
		&& optsKey(c.opts) === optsKey(opts));
	if (!found) throw new Error(`夹具缺 anchor 例：${optsKey(opts)}`);
	return found;
};

const panelProps = (c: any) => ({
	dateStr: c.params.date,
	timeStr: c.params.time,
	gender: c.params.gender,
	lon: c.params.lon,
	timeAlg: c.params.timeAlg,
	zone: c.params.zone,
	after23NewDay: c.params.after23NewDay,
	lateZiHourUseNextDay: c.params.lateZiHourUseNextDay,
	opts: c.opts,
});

const paneEl = (key: string) => document.querySelector(`[data-testid="yizhangjing-pane-${key}"]`) as HTMLElement | null;
const paneText = (key: string) => (paneEl(key)?.textContent || "").replace(/\s+/g, " ");
const centerText = () => (document.querySelector('[data-testid="yizhangjing-center"]')?.textContent || "").replace(/\s+/g, " ");
const panelText = () => (document.querySelector('[data-testid="yizhangjing-panel"]')?.textContent || "").replace(/\s+/g, " ");
const tabKeys = () => Array.from(document.querySelectorAll("[data-tab-key]")).map((el) => el.getAttribute("data-tab-key"));
const clickTab = (key: string) => fireEvent.click(screen.getByTestId(`yizhangjing-tab-${key}`));

describe("一掌经面板 · 渲染契约", () => {
	it("右栏页签集合：概览/格局/十二宫/运限/断法/诗文/四柱文献（神煞随合参层开关）", () => {
		const a = anchorOf({});
		const { unmount } = render(<YiZhangJingPanel {...panelProps(a)} />);
		expect(tabKeys()).toEqual(["overview", "geju", "renshi", "dayun", "duanfa", "lore", "sizhu"]);
		unmount();
		const b = anchorOf({ shenshaLayer: true });
		render(<YiZhangJingPanel {...panelProps(b)} />);
		expect(tabKeys()).toEqual(["overview", "geju", "renshi", "dayun", "shensha", "duanfa", "lore", "sizhu"]);
	});

	it("十二宫页出人事十二宫全 12 宫星/品级/寓意（真值同金标模型）", () => {
		const a = anchorOf({});
		const m = a.expect.model;
		render(<YiZhangJingPanel {...panelProps(a)} />);
		clickTab("renshi");
		const text = paneText("renshi");
		expect(text).toMatch(/人事十二宫/);
		expect(text).toMatch(/寓意/);
		// 全 12 宫逐宫「支·星」与金标一致（十二星落宫）
		m.renshi.forEach((g: any) => {
			expect(text, `十二宫 ${g.palace}`).toContain(`${g.branch}·${starLabel(g.star, m.naming)}`);
		});
		const ming = m.renshi[0];
		expect(text).toContain(`${m.chart.mingBranch}·${starLabel(m.chart.mingStar, m.naming)}`);
		expect(text).toContain(ming.grade);
		expect(text).toContain(String(ming.meaning).replace(/\s+/g, " "));
	});

	it("神煞页（合参层）出本盘落宫神煞与断语（真值同金标模型）", () => {
		const a = anchorOf({ shenshaLayer: true });
		const m = a.expect.model;
		expect(m.shenshaHits.length, "anchor 应有落宫神煞").toBeGreaterThan(0);
		render(<YiZhangJingPanel {...panelProps(a)} />);
		clickTab("shensha");
		const text = paneText("shensha");
		expect(text).toMatch(/神煞入人事十二宫/);
		const hit = m.shenshaHits[0];
		expect(text).toContain(hit.name);
		expect(text).toContain(String(hit.text).replace(/\s+/g, " "));
		expect(text).toContain(String(hit.palace).replace(/\(.*\)/, ""));
	});

	it("断法页出刑冲害/阴阳克父母/兄弟数（真值同金标模型）", () => {
		const a = anchorOf({});
		const m = a.expect.model;
		render(<YiZhangJingPanel {...panelProps(a)} />);
		clickTab("duanfa");
		const text = paneText("duanfa");
		expect(text).toMatch(/刑冲害/);
		expect(text).toMatch(/克父母/);
		expect(text).toMatch(/兄弟数/);
		expect(text).toContain(`六阳×${m.polarity.yang}`);
		expect(text).toContain(`六阴×${m.polarity.yin}`);
		expect(text).toContain(m.brothers.text);
		expect(text).toContain(`四柱旺衰`);
	});

	it("中栏先读十二宫盘，再对照四世权重、四柱和六道分布", () => {
		const a = anchorOf({});
		const m = a.expect.model;
		render(<YiZhangJingPanel {...panelProps(a)} />);
		const text = centerText();
		expect(text).toMatch(/%/);
		expect(text).toContain("命宫主星");
		expect(text).toContain(m.chart.mingStar);
		expect(text).toContain(`${m.chart.mingBranch}宫 · ${m.chart.yinyang}年${m.chart.dirText}`);
		expect(text).toContain(`${m.chart.pillars[3].branch}${m.chart.pillars[3].zodiac}`);
		expect(text).toContain(`${m.chart.input.gender}命`);
		expect(text).not.toMatch(/掌诀图/);
		const board = screen.getByRole("region", { name: "一掌经十二宫盘" });
		const center = within(screen.getByTestId("yizhangjing-center"));
		const readingOrder = [
			center.getByRole("heading", { name: "十二宫盘" }),
			board,
			center.getByRole("group", { name: "四世权重" }),
			center.getByRole("group", { name: "四柱" }),
			center.getByRole("group", { name: "六道分布" }),
		];
		for (let i = 1; i < readingOrder.length; i++) {
			expect(readingOrder[i - 1].compareDocumentPosition(readingOrder[i])).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
		}
		const palaces = board.querySelectorAll("[data-board-branch]");
		expect(palaces).toHaveLength(12);
		for (const palace of palaces) expect(palace).toHaveTextContent(/[上中下]品/);
		const lifePalace = board.querySelector("[data-ming-palace]");
		expect(lifePalace).toHaveAttribute("data-board-branch", m.chart.mingBranch);
		expect(lifePalace).toHaveTextContent(`命宫`);
		expect(lifePalace).toHaveTextContent(starLabel(m.chart.mingStar, m.naming));
		expect(document.querySelectorAll("[data-dao-badge]").length).toBe(6);
	});

	it("在概览先展示命宫，切换右栏页签时回到内容开头", () => {
		const a = anchorOf({});
		render(<YiZhangJingPanel {...panelProps(a)} />);
		const details = screen.getByTestId("yizhangjing-aux");
		const tabs = within(details).getByRole("tablist", { name: "一掌经信息" });
		const overview = within(details).getByRole("tabpanel", { name: "概览" });
		expect(within(overview).getAllByRole("heading")[0]).toHaveTextContent("命宫 · 格局速览");

		details.scrollTop = 200;
		const fortune = within(tabs).getByRole("tab", { name: "运限" });
		fireEvent.click(fortune);
		expect(fortune).toHaveAttribute("aria-selected", "true");
		expect(details.scrollTop).toBe(0);
		expect(within(details).getByRole("tabpanel", { name: "运限" })).toHaveTextContent("大限");
	});

	it("诗文页出逐日值星/时辰细断（真值同金标模型）", () => {
		const a = anchorOf({});
		const m = a.expect.model;
		render(<YiZhangJingPanel {...panelProps(a)} />);
		clickTab("lore");
		const text = paneText("lore");
		expect(text).toMatch(/逐日值星/);
		expect(text).toContain(m.dayStarPick.star);
		expect(text).toMatch(/时辰细断/);
		expect(text).toContain(m.hourSub);
		if (m.hourGroupPick) expect(text).toContain(m.hourGroupPick.key);
		expect(text).toMatch(/古本诗文含旧时代观念/);
	});

	it("运限页：大限/小限逐岁与金标一致，流年十二神逐宫与金标一致", () => {
		const a = anchorOf({});
		const m = a.expect.model;
		render(<YiZhangJingPanel {...panelProps(a)} />);
		clickTab("dayun");
		const text = paneText("dayun");
		// 大限首行与金标 chart.dayun[0] 一致
		const first = m.chart.dayun[0];
		expect(text).toContain(`${first.from}–${first.to}`);
		expect(text).toContain(`${first.branch}·${first.star}`);
		// 小限逐岁（12 行）
		const xiaoRows = Array.from(document.querySelectorAll("[data-xiao-age]"));
		expect(xiaoRows.length).toBe(12);
		xiaoRows.forEach((el, i) => {
			expect(el.textContent, `小限第 ${i + 1} 岁`).toBe(`${i + 1}${a.expect.xiaoStars[i]}`);
		});
		// 流年十二神逐宫（默认流年支=本命年支）
		const liunianRows = Array.from(document.querySelectorAll("[data-liunian-branch]"));
		expect(liunianRows.length).toBe(12);
		liunianRows.forEach((el, i) => {
			expect(el.textContent, `流年十二神第 ${i} 宫`).toContain(a.expect.xunShenYearRow[i]);
		});
	});

	it("开关真联动：逐年法互斥（xiaoxian 藏流年神、liunian 藏小限）", () => {
		const x = anchorOf({ annualMethod: "xiaoxian" });
		const l = anchorOf({ annualMethod: "liunian" });
		const r1 = render(<YiZhangJingPanel {...panelProps(x)} />);
		clickTab("dayun");
		const xiaoText = paneText("dayun");
		expect(xiaoText).toMatch(/只用/);
		expect(xiaoText).toMatch(/小限/);
		expect(xiaoText).not.toMatch(/流年十二神/);
		r1.unmount();
		render(<YiZhangJingPanel {...panelProps(l)} />);
		clickTab("dayun");
		const liuText = paneText("dayun");
		expect(liuText).toMatch(/只用/);
		expect(liuText).toMatch(/流年十二神/);
		expect(liuText).not.toMatch(/小限（/);
		expect(xiaoText).not.toBe(liuText);
	});

	it("开关真联动：星名系统 B（辰=天合 等异名进入盘面）", () => {
		const aCase = anchorOf({ starNaming: "A" });
		const bCase = anchorOf({ starNaming: "B" });
		const r1 = render(<YiZhangJingPanel {...panelProps(aCase)} />);
		const aText = centerText();
		expect(aText).toContain("天刃");
		expect(aText).not.toContain("天忍");
		r1.unmount();
		render(<YiZhangJingPanel {...panelProps(bCase)} />);
		const bText = centerText();
		expect(bText).toContain("天忍");
		expect(aText).not.toBe(bText);
	});

	it("开关真联动：品级分类 variant（格局/品级随之变）", () => {
		const std = anchorOf({ gradeSet: "standard" });
		const vr = anchorOf({ gradeSet: "variant" });
		const r1 = render(<YiZhangJingPanel {...panelProps(std)} />);
		const stdText = panelText();
		r1.unmount();
		render(<YiZhangJingPanel {...panelProps(vr)} />);
		const vrText = panelText();
		expect(stdText).not.toBe(vrText);
		clickTab("geju");
		expect(paneText("geju")).toMatch(/变体/);
	});

	it("缺输入显式「未取数」：无 props / 仅日期 / 非法日期 / chart 不合法", () => {
		const r1 = render(<YiZhangJingPanel />);
		expect(panelText()).toMatch(/暂无数据/);
		expect(tabKeys()).toEqual(["overview", "geju", "renshi", "dayun", "duanfa", "lore", "sizhu"]);
		r1.unmount();
		const r2 = render(<YiZhangJingPanel dateStr="1985-06-20" />);
		expect(panelText()).toMatch(/暂无数据/);
		r2.unmount();
		const r3 = render(<YiZhangJingPanel gender="x" chart={{ nongli: {} }} />);
		expect(panelText()).toMatch(/暂无数据/);
		r3.unmount();
		const r4 = render(<YiZhangJingPanel dateStr="not-a-date" timeStr="09:30:00" />);
		expect(panelText()).toMatch(/暂无数据/);
		r4.unmount();
		render(<YiZhangJingPanel dateStr="1985-06-20" timeStr="09:30:00" />);
		// 缺省 lon/timeAlg 与原版自检例同（120/1）：应能出真实盘而非暂无数据
		expect(panelText()).not.toMatch(/暂无数据/);
	});

	it("chart 直供金标盘：中栏/概览与金标模型同值", () => {
		const a = anchorOf({});
		const m = a.expect.model;
		render(<YiZhangJingPanel chart={{ bazi: a.bazi }} opts={{}} />);
		const text = panelText();
		expect(text).toContain(`四世权重（加权分 ${m.sishi.score}）`);
		expect(text).toContain(`${m.chart.mingBranch}宫 · ${m.chart.yinyang}年${m.chart.dirText}`);
		expect(text).toContain(m.chart.fourPalaceRank.replace(/（.*?）/g, ""));
		expect(text).toContain(m.chart.mingGe.replace(/（.*?）/g, ""));
		expect(text).toContain(m.renshi[0].star);
	});

	it("概览页起盘信息与四柱逐柱断语同金标模型", () => {
		const a = anchorOf({});
		const m = a.expect.model;
		render(<YiZhangJingPanel {...panelProps(a)} />);
		const text = paneText("overview");
		expect(text).toMatch(/起盘信息/);
		expect(text).toContain(`农历${m.input.leap ? "闰" : ""}${m.input.lunarMonth}月${m.chart.input.day}日`);
		expect(text).toContain("九品定格");
		expect(text).toContain(m.ninePinExact.grade);
		expect(text).toContain(`四宫等第`);
		expect(text).toContain(m.chart.fourPalaceRank);
		const last = m.pillars[3];
		expect(text).toContain(`时柱(子女/自身·主星)：${last.star}`);
		expect(text).toContain(String(last.text).replace(/\s+/g, " "));
	});
});
