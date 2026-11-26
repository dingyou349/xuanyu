import { Table as SharedTable, TableCell as Td } from "@/components/ui/table";
import { Card as SharedCard, CardContent } from "@/components/ui/card";
import { SectionHeader } from "@/components/shared/SectionHeader";
import { KeyValueRow } from "@/components/shared/KeyValueRow";
import { Button as ShadcnButton } from "@/components/ui/button";
import { NativeSelect as ShadcnNativeSelect } from "@/components/ui/native-select";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { CSSProperties, ReactNode } from "react";
import { computeBazi } from "../../platform/offline/offlineBazi";
import {
	BRANCHES, ZODIAC, STARS, gradeOf, daoOf, xunShenAt, xiaoxianStarAtDir, starLabel, daoLabel,
	buildYizhangjingModel, buildYizhangjingSnapshotText,
	YIZHANGJING_DATA as DATA, YIZHANGJING_LORE as LORE,
	type YiZhangJingModel, type YiZhangJingOpts,
} from "../../platform/yizhangjing";
import { invalidateTechniqueSnapshot, saveTechniqueSnapshot } from "../../ai/techniqueSnapshots";
import { sourceSignature } from "../../ai/sourceIdentity";
import { XQSideSection } from "../../components/xq-ui";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../../components/ui/tabs";
import { ResponsiveWorkbench } from "../../components/workbench/ResponsiveWorkbench";
import { TechniqueQuickFunctions } from "../../components/result/TechniqueQuickFunctions";
import type { ArchiveRepository } from "../../archive/repository";
import { LiuYaoTimePlace, liuyaoCoordinate, type LiuYaoTimePlaceValue } from "../liuyao/LiuYaoTimePlace";
import { chartZoneCurrentCivil } from "../astroOriginalRadixParams";
import { parseDateParts } from "../../platform/qimen/dateStrSafe.js";
import { YiZhangJingCaseArchive } from "./YiZhangJingCaseArchive";
import {
	YiZhangJingSettings, readYiZhangJingSettings, saveYiZhangJingSettings, yiZhangJingOptions,
} from "./YiZhangJingSettings";
import {
	buildYiZhangJingCase, genderBit, resolveYiZhangJingInputs, yizhangjingSaveBlocker,
	type YiZhangJingCaseSnapshot,
} from "./yizhangjingCase";
import "./yizhangjing-chart.css";
import "./yizhangjing-inspector.css";

/**
 * 一掌经面板（原版 components/yizhangjing/YiZhangJingMain.js 的移动端移植）。
 *
 * 中栏：起盘题头 + 十二宫盘（4×4）+ 四世权重、四柱与六道分布；
 * 右栏 8 页签：概览 / 格局 / 十二宫 / 运限 / 神煞（随合参层开关）/ 断法 / 诗文 / 四柱文献。
 * 盘算一律走 platform/yizhangjing（原版逐字随包）；四柱农历由 repo 离线八字引擎
 * （platform/offline/offlineBazi，即原版 baziLunarLocal 移植）按原版同参数（lon/timeAlg/日界/晚子时）
 * 现算；也可由宿主直供已排命盘（chart.bazi）。
 *
 * 取数纪律（严禁造假）：缺出生输入且无直供命盘 → 显式「未取数」，绝不补造示例值；
 * 一切断语/星名/品级/诗词均来自引擎与数据层真实结果。
 */
export interface YiZhangJingPanelProps {
	/** 已排命盘：接受 `{ bazi: { nongli, fourColumns, gender } }` / `{ result: { bazi } }` / 直接 bazi 对象。 */
	chart?: any;
	/** 出生日期 `YYYY-MM-DD`（原版左栏 fields.date）。 */
	dateStr?: string;
	/** 出生时间 `HH:mm:ss`。 */
	timeStr?: string;
	/** 性别：1/0 或 男/女/Male/Female（原版缺省 1=男）。 */
	gender?: any;
	/** 经度（原版缺省 120＝东八区标准经线；timeAlg=0 时按真太阳时校正）。 */
	lon?: number | string;
	/** 时法：0=真太阳时 / 1=直接时间（缺省） / 3=平太阳时。 */
	timeAlg?: number | string;
	/** 时区（如 `+09:00`；缺省空＝+08:00）。 */
	zone?: string;
	/** 日界：1=23 点算第二天（原版缺省） / 0=24 点算第二天。 */
	after23NewDay?: number | string;
	/** 晚子时时干：1=次日日干起子时（原版缺省） / 0=当日日干起。 */
	lateZiHourUseNextDay?: number | string;
	/** 排盘/显示层选项（同原版左栏 opts：逐年法/星名系统/品级分类/神煞合参…）。 */
	opts?: YiZhangJingOpts;
	/** 测试注入本地档案库；生产缺省用全局 archiveRepository。 */
	repository?: ArchiveRepository;
	/** 工作台宿主（技法工作区）注入：确定时地后回传新输入，由宿主重排本盘。 */
	onRecalculate?: (updated?: any, updatedName?: string) => void;
	/** 设置变更（流派预设/星名系统/性别…）即时上抛，供宿主同步工作区选项。 */
	onWorkspaceOptionsChange?: (options: any) => void;
	/** 宿主正在重算（起盘中）。 */
	calculating?: boolean;
}

/** 从已排命盘回读时地（与六爻/测天工作台同一坐标系）。 */
function placeFromChart(chart: any): LiuYaoTimePlaceValue {
	const p = (chart && chart.params) || {};
	return {
		date: String(p.date || ""),
		time: String(p.time || ""),
		zone: String(p.zone || ""),
		latitude: liuyaoCoordinate(p.latitude ?? p.lat, "latitude"),
		longitude: liuyaoCoordinate(p.longitude ?? p.lon, "longitude"),
		cityName: String(p.cityName || p.place || ""),
	};
}

const GOLD = "var(--xy-gold)";

const MONTH_LABELS = ["", "正月", "二月", "三月", "四月", "五月", "六月", "七月", "八月", "九月", "十月", "十一月", "十二月"];
const DAO_ALL = ["佛道", "仙道", "人道", "畜生道", "鬼道", "修羅道"];
const PALACE_POSITIONS: Record<string, readonly [number, number]> = {
	巳: [1, 1], 午: [2, 1], 未: [3, 1], 申: [4, 1], 辰: [1, 2], 酉: [4, 2],
	卯: [1, 3], 戌: [4, 3], 寅: [1, 4], 丑: [2, 4], 子: [3, 4], 亥: [4, 4],
};
const PILLAR_LABELS = ["年 · 祖上", "月 · 父母事业", "日 · 夫妻", "时 · 自身主星"];

const panelStyle = { display: "flex", gap: 14, alignItems: "flex-start", flexWrap: "wrap", width: "100%", maxWidth: "100%", boxSizing: "border-box", fontSize: 12.5 } as const;
const colStyle = { flex: "1 1 460px", minWidth: 0, maxWidth: "100%", boxSizing: "border-box", display: "grid", gap: 10, alignContent: "start" } as const;

const gradeClass = (grade: string) => grade === "上品" ? "text-xy-gold" : grade === "下品" ? "text-xy-danger" : "text-xy-text-secondary";
const stripParen = (s: any) => `${s || ""}`.replace(/\(.*\)/, "");
const stripParens = (s: any) => `${s || ""}`.replace(/（.*?）/g, "");

function Card({ title, children }: { title: ReactNode; children: ReactNode }) {
  return <SharedCard as="section" size="sm" className="min-w-0 gap-0 py-0 wrap-anywhere">
    <SectionHeader title={title} titleAs="h3" />
    <CardContent className="yizhangjing-info-section">{children}</CardContent>
  </SharedCard>;
}

function Kv({ label, children }: { label: ReactNode; children: ReactNode }) {
  return <KeyValueRow label={label} value={children} />;
}

function pickBazi(chart: any): any | null {
	if (!chart || typeof chart !== "object") return null;
	const candidates = [chart.bazi, chart.result && chart.result.bazi, chart];
	for (const c of candidates) {
		if (c && typeof c === "object" && c.nongli && c.fourColumns) return c;
	}
	return null;
}

/** 中栏先读十二宫盘，再对照四世、四柱和六道。 */
function renderCenterBody(m: YiZhangJingModel, presetLabel = "", zoomed = false, setZoomed?: (next: boolean) => void) {
	const c = m.chart;
	const opts = c.opts;
	const raw = m.input.lunarMonth || c.input.month;
	const core = `${m.input.leap ? "闰" : ""}${raw}月${c.input.day}日`;
	const monthRule = String(m.input.monthNote || "").includes("节气") ? "节气" : "闰月";
	const pai = c.input.month !== raw ? `（${monthRule}排作${c.input.month}月）` : "";
	const naming = m.naming || "A";
	const gradeSet = m.gradeSet === "variant" ? "variant" : undefined;
	const roles: Record<number, string> = {};
	const addRole = (idx: number, label: string) => { roles[idx] = (roles[idx] || "") + label; };
	addRole(c.fourIdx.year, "年");
	addRole(c.fourIdx.month, "月");
	addRole(c.fourIdx.day, "日");
	addRole(c.fourIdx.time, "时");
	const palaceByIdx = new Map((m.renshi || []).map((palace) => [palace.idx, palace.palace] as const));
	return (
		<div className="yizhangjing-chart" data-testid="yizhangjing-center">
			<div className="yizhangjing-board">
				<div className="yizhangjing-board-header">
					<SectionHeader
						title="十二宫盘"
						titleAs="h2"
						titleClassName="yizhangjing-board-title"
						className="items-center gap-2"
						description={
							<strong className="font-medium text-xy-text">
								{c.input.gender}命 · {c.input.yearBranch}（{ZODIAC[BRANCHES.indexOf(c.input.yearBranch)]}）年 农历{core} {c.input.hourBranch}时{pai}
							</strong>
						}
						action={setZoomed && (
							<ShadcnButton className="yizhangjing-zoom" variant="outline" size="sm" type="button" aria-pressed={zoomed} onClick={() => setZoomed(!zoomed)}>
								{zoomed ? "适合屏幕" : "放大盘面"}
							</ShadcnButton>
						)}
					/>
					<p className="mt-1 text-xy-text-secondary">
						命宫{opts.mgMethod === "shuZhiMao" ? "数至卯" : "时上起命"} · 大限{opts.N}年 · 流年{opts.flowSet}组{presetLabel ? ` · ${presetLabel}` : ""}
					</p>
				</div>
				<div className={`yizhangjing-chart-viewport${zoomed ? " is-zoomed" : ""}`}
					role={zoomed ? "region" : undefined} aria-label={zoomed ? "一掌经盘面横向滚动" : undefined}
					tabIndex={zoomed ? 0 : undefined}>
					<section className="yizhangjing-palace-grid" aria-label="一掌经十二宫盘">
						{BRANCHES.map((branch, i) => {
							const [column, row] = PALACE_POSITIONS[branch];
							const star = STARS[i];
							const grade = gradeOf(star, gradeSet);
							const isMing = i === c.mingIdx;
							const palace = stripParen(palaceByIdx.get(i));
							const palaceName = isMing && (!palace || palace === "命") ? "命宫" : palace;
							return (
								<div key={branch} className="yizhangjing-palace" data-board-branch={branch} data-grade={grade}
									data-ming-palace={isMing ? "" : undefined} style={{ gridColumn: column, gridRow: row }}>
									<div className="yizhangjing-palace-meta">
										<span>{branch}{ZODIAC[i]}</span>
										{roles[i] && <span className="yizhangjing-palace-marks">{roles[i]}</span>}
									</div>
									<div className="grid gap-0.5">
										<strong className="yizhangjing-palace-star">{starLabel(star, naming)}</strong>
										{palaceName && <span className="yizhangjing-palace-name">{palaceName}</span>}
									</div>
									<div className="yizhangjing-palace-meta">
										<span>{daoLabel(daoOf(i), m.daoTerm)}</span>
										<span className="yizhangjing-palace-grade">{grade}</span>
									</div>
								</div>
							);
						})}
						<div className="yizhangjing-chart-core">
							<div className="yizhangjing-core-star">
								<span>命宫主星</span>
								<strong>{starLabel(c.mingStar, naming)}</strong>
							</div>
							<span>{c.mingBranch}宫 · {c.yinyang}年{c.dirText}</span>
							<div className="yizhangjing-core-rank">
								<span>{stripParens(c.fourPalaceRank)}</span><span>{stripParens(c.mingGe)}</span>
							</div>
						</div>
					</section>
				</div>
			</div>
			<div className="yizhangjing-readings">
				{m.sishi?.rows && (
					<div className="yizhangjing-reading" role="group" aria-label="四世权重">
						<h3>四世权重</h3>
						<div className="yizhangjing-weights">
							{m.sishi.rows.map((row: any, i: number) => (
								<div key={i} className="yizhangjing-weight" data-grade={row.grade} title={`${row.shi}·${row.age}`}
									style={{ "--yizhangjing-weight": row.weight } as CSSProperties}>
									<div className="flex flex-wrap items-baseline justify-between gap-x-1 text-xy-text-secondary">
										<span>{String(row.shi).split("·")[0]}</span>
										<span className="tabular-nums">{row.weight}%</span>
									</div>
									<strong>{row.star}</strong>
									<div className="yizhangjing-weight-meter" aria-hidden="true" />
								</div>
							))}
						</div>
					</div>
				)}
				<div className="yizhangjing-reading" role="group" aria-label="四柱">
					<h3>四柱</h3>
					<div className="yizhangjing-pillars">
						{PILLAR_LABELS.map((label, i) => {
							const p = c.pillars[i];
							return (
								<div key={label} className="yizhangjing-pillar" data-grade={p.grade} data-hour-pillar={i === 3 ? "" : undefined}>
									<span className="text-xy-text-secondary">{label}</span>
									<div className="yizhangjing-pillar-title">
										<strong>{starLabel(p.star, naming)}</strong>
										<span className="yizhangjing-pillar-grade">{p.grade}</span>
									</div>
									<span className="text-xy-text-secondary">{p.branch}{p.zodiac} · {daoLabel(p.dao, m.daoTerm)}</span>
								</div>
							);
						})}
					</div>
				</div>
				<div className="yizhangjing-reading" role="group" aria-label="六道分布">
					<h3>六道分布</h3>
					<div className="flex flex-wrap gap-1">
						{DAO_ALL.map((dao) => {
							const count = c.pillars?.filter((pillar) => pillar.dao === dao).length ?? 0;
							const traits = m.daoRows?.find((row) => row.dao === dao)?.traits;
							return (
								<span key={dao} className="yizhangjing-dao" data-dao-badge={dao} title={traits}
									data-present={count > 0 ? "" : undefined}>
									<span>{daoLabel(dao, m.daoTerm).replace("道", "")}</span>
									{count > 0 && <strong className="tabular-nums">{count}</strong>}
								</span>
							);
						})}
					</div>
				</div>
			</div>
		</div>
	);
}
function renderOverview(m: YiZhangJingModel) {
	const c = m.chart;
	const raw = m.input.lunarMonth || c.input.month;
	const core = `${m.input.leap ? "闰" : ""}${raw}月${c.input.day}日`;
	const pai = c.input.month !== raw
		? `（${`${m.input.monthNote || ""}`.indexOf("节气") >= 0 ? "节气" : "闰月"}排作${c.input.month}月）`
		: "";
	const pillarStarData = (star: string) => (DATA.data && DATA.data[star]) || {};
	return (
		<div className="grid min-w-0 gap-2">
			<Card title="命宫 · 格局速览">
				<Kv label="命宫"><span className="yizhangjing-inspector-star">{c.mingBranch}·{c.mingStar}</span></Kv>
				<Kv label="四宫等第">{c.fourPalaceRank}</Kv>
				<Kv label="命格">{c.mingGe}</Kv>
				<Kv label="九品定格">{(m.ninePinExact && m.ninePinExact.grade) || c.nineGrade}</Kv>
			</Card>
			<Card title="起盘信息">
				<Kv label="性别 / 生年支">{c.input.gender} / {c.input.yearBranch}（{ZODIAC[BRANCHES.indexOf(c.input.yearBranch)]}）</Kv>
				<Kv label="农历">{core} {c.input.hourBranch}时{pai}</Kv>
				<Kv label="阴阳 / 顺逆">{c.yinyang}年 / {c.dirText}</Kv>
				<Kv label="命宫定法">{c.opts.mgMethod === "shuZhiMao" ? "数至卯" : "时上起命"}</Kv>
			</Card>
			{m.sishi && m.sishi.rows ? (
				<Card title={`四世权重（加权分 ${m.sishi.score}）`}>
					<SharedTable density="compact" wrap aria-label="四世权重">
						<thead><tr><th>世</th><th>柱·星</th><th>权重</th><th>品级</th></tr></thead>
						<tbody>
							{m.sishi.rows.map((r: any, i: number) => (
								<tr key={i}>
									<th scope="row">{String(r.shi).split("·")[0]}</th>
									<Td>{r.pillar}·{r.star}</Td>
									<Td>{r.weight}%</Td>
									<Td><span className={gradeClass(r.grade)}>{r.grade}</span></Td>
								</tr>
							))}
						</tbody>
					</SharedTable>
				</Card>
			) : null}
			{m.daoRows && m.daoRows.length ? (
				<Card title="六道分布">
					{m.daoRows.map((d: any, i: number) => (
						<div key={i}>
							<Kv label={`${daoLabel(d.dao, m.daoTerm)}×${d.count}`}>{d.traits}</Kv>
							{(d.prevLife || []).length ? <p className="yizhangjing-info-note">前世：{d.prevLife.join("；")}</p> : null}
						</div>
					))}
				</Card>
			) : null}
			{m.pillars.map((p, i) => {
				const jy = pillarStarData(p.star).jingyue || "";
				const pq = (m.posQuick && m.posQuick[i] && m.posQuick[i].text) || "";
				return (
					<Card key={i} title={`${["年柱(祖上)", "月柱(父母/兄弟/事业)", "日柱(夫妻)", "时柱(子女/自身·主星)"][i]}：${p.star}（${p.dao}·${p.grade}）`}>
						<p><b>该柱：</b>{p.text || "—"}</p>
						{jy ? <p><b>经曰：</b>{jy}</p> : null}
						{pq ? <p><b>位置速断：</b>{pq}</p> : null}
						<p><b>象义：</b>{p.xiangyi || "—"}</p>
						<p className="yizhangjing-info-note"><b>星性：</b>{p.xingxing || "—"}</p>
					</Card>
				);
			})}
		</div>
	);
}

/** 格局页：格局判定 / 九品定格 / 年上运程 / 各柱逢星速断 / 交互格 / 职业适性 / 重犯。 */
function renderGeju(m: YiZhangJingModel) {
	const c = m.chart;
	const np: any = m.ninePinExact || {};
	return (
		<div className="grid min-w-0 gap-2">
			<Card title="格局判定（以时宫为主）">
				<Kv label="四宫等第">{c.fourPalaceRank}</Kv>
				<Kv label="命格">{c.mingGe}</Kv>
				<Kv label="品级分布">上品×{c.gradeCount.up}{"　"}中品×{c.gradeCount.mid}{"　"}下品×{c.gradeCount.down}</Kv>
				{c.opts.gradeSet === "variant" ? <p className="yizhangjing-info-note">品级分类：变体（天驿归下品）——与九品格口径冲突，仅一家之言。</p> : null}
			</Card>
			<Card title="九品定格">
				{np.matched
					? <Kv label="星组合精确">{np.grade}{np.level ? "·" + np.level : ""}</Kv>
					: <Kv label="按品级数估">{np.grade || c.nineGrade}</Kv>}
				{np.matched && np.text ? <p>{np.text}</p> : null}
				{!np.matched ? <p className="yizhangjing-info-note">四星组合未落精确表，按上/中/下品数估算层次。</p> : null}
			</Card>
			{m.nianyun ? (
				<Card title={`年上运程 · 生年星${c.pillars[0].star}`}>
					<p>{m.nianyun}</p>
				</Card>
			) : null}
			{m.pillarQuickHits && m.pillarQuickHits.length ? (
				<Card title="各柱逢星速断">
					{m.pillarQuickHits.map((r: any, i: number) => (
						<p key={i}><b>{r.pillar}柱</b>（{(r.stars || []).join("/")}）：{r.text}</p>
					))}
				</Card>
			) : null}
			<Card title="主星象义（时柱）">
				<p>{(m.pillars[3] || ({} as any)).xiangyi || "—"}</p>
			</Card>
			{m.rishi ? (
				<Card title={`交互格 · 日${m.dayStar}×时${m.timeStar}`}>
					<p>{m.rishi}</p>
				</Card>
			) : null}
			{m.zhiye ? (
				<Card title={`职业适性 · 月柱${m.monthStar}`}>
					<p>{m.zhiye}</p>
				</Card>
			) : null}
			{renderChongfan(m)}
		</div>
	);
}

function renderChongfan(m: YiZhangJingModel) {
	if (!m.repeats.length) {
		return (
			<Card title="重犯（伏吟）">
				<p className="yizhangjing-info-note">四柱无重犯（四星各异）。</p>
			</Card>
		);
	}
	return (
		<div className="grid min-w-0 gap-2">
			<h3 className="px-1 text-sm font-semibold">重犯（伏吟）</h3>
			{m.repeats.map((r: any, i: number) => (
				<Card key={i} title={`${r.star} ×${r.count}（${r.count}犯）`}>
					<p><b>详解：</b>{r.detail || "—"}</p>
					<Kv label="速断·常见组"><span style={{ color: r.chosen === "alpha" ? GOLD : "inherit" }}>{r.alpha || "—"}</span></Kv>
					<Kv label="速断·异传组"><span style={{ color: r.chosen === "beta" ? GOLD : "inherit" }}>{r.beta || "—"}</span></Kv>
				</Card>
			))}
			<p className="yizhangjing-info-note">
				两组口诀结论有别，依所宗取用；当前左栏选「{m.repeats[0].chosen === "beta" ? "异传组" : "常见组"}」。{(DATA.gradeTables && DATA.gradeTables.chongfanRule) || ""}
			</p>
		</div>
	);
}

/** 十二宫页（新）：人事十二宫表 宫名/支·星/品级/寓意/[神煞]；命宫金亮。 */
function renderRenshiTab(m: YiZhangJingModel) {
	const shensha: Record<string, string[]> = {};
	(m.shenshaHits || []).forEach((h: any) => { shensha[h.palace] = (shensha[h.palace] || []).concat(h.name); });
	return (
		<Card title="人事十二宫（命宫起顺布）">
			<SharedTable density="compact" wrap aria-label="人事十二宫">
				<thead><tr><th>宫位</th><th>支·星</th><th>品级</th><th>寓意</th></tr></thead>
				<tbody>
					{(m.renshi || []).map((g, i) => (
						<tr key={i} className={i === 0 ? "yizhangjing-ming-row" : undefined}>
							<th scope="row">
								{stripParen(g.palace)}
								{shensha[g.palace] ? <span className="ms-0.5 text-xy-gold">·</span> : null}
							</th>
							<Td>{g.branch}·<b>{g.label || g.star}</b></Td>
							<Td><span className={gradeClass(g.grade || "")}>{g.grade}</span></Td>
							<Td>{g.meaning || "—"}</Td>
						</tr>
					))}
				</tbody>
			</SharedTable>
			{Object.keys(shensha).length ? <p className="yizhangjing-info-note">带·点的宫位有合参神煞落入（详见「神煞」页）。</p> : null}
		</Card>
	);
}

/** 断法页（新）：刑冲害/星组合互见/阴阳克父母/兄弟数/四柱旺衰/总纲男女/带疾延年。 */
function renderDuanfa(m: YiZhangJingModel) {
	const cl: any = m.clashes || {};
	const pol: any = m.polarity || {};
	const gen: any = DATA.general || {};
	return (
		<div className="grid min-w-0 gap-2">
			<Card title="刑冲害叠断">
				{(cl.hits && cl.hits.length)
					? cl.hits.map((h: any, i: number) => (
						<p key={i}>{h.type === "刑" ? `${h.group}相刑` : (h.type === "自刑" ? `${h.a}自刑` : `${h.a}${h.b}相${h.type}`)}</p>
					))
					: <p className="yizhangjing-info-note">四柱地支无显著刑冲害。</p>}
				{(cl.harmTexts && cl.harmTexts.length) ? cl.harmTexts.map((t: any, i: number) => (
					<p key={"h" + i} className="yizhangjing-info-note">{t.branch}：{t.text}</p>
				)) : null}
			</Card>
			{m.pairHits && m.pairHits.length ? (
				<Card title="星组合互见">
					{m.pairHits.map((r: any, i: number) => <p key={i}>{r.text}</p>)}
				</Card>
			) : null}
			<Card title="阴阳克父母">
				<Kv label="星曜阴阳">六阳×{pol.yang}{"　"}六阴×{pol.yin}</Kv>
				<p>{pol.judge}</p>
				<p className="yizhangjing-info-note">此「阴阳」按星曜本身归六阳六阴，与判顺逆用的「年支阴阳」是两回事。</p>
			</Card>
			{m.brothers ? (
				<Card title="兄弟数（取象）">
					<Kv label={`${m.brothers.wuxing}月·区间`}>{m.brothers.text}</Kv>
					<p className="yizhangjing-info-note">{m.brothers.note}。</p>
				</Card>
			) : null}
			{m.pillarWuxing && m.pillarWuxing.length ? (
				<Card title="四柱旺衰">
					<SharedTable density="compact" wrap aria-label="四柱旺衰">
						<thead><tr><th>柱</th><th>支·五行</th><th>状态</th><th>断</th></tr></thead>
						<tbody>
							{m.pillarWuxing.map((w: any, i: number) => (
								<tr key={i}>
									<th scope="row">{w.pillar}</th>
									<Td>{w.branch}·{w.wuxing}</Td>
									<Td>{w.state}{w.stateText ? `（${w.stateText}）` : ""}</Td>
									<Td>{w.omen}</Td>
								</tr>
							))}
						</tbody>
					</SharedTable>
				</Card>
			) : null}
			{(gen.male || gen.female) ? (
				<Card title="总纲（男女所忌）">
					{gen.male ? <p><b>男：</b>{gen.male}</p> : null}
					{gen.female ? <p><b>女：</b>{gen.female}</p> : null}
					{gen.pureYang ? <p className="yizhangjing-info-note">{gen.pureYang}</p> : null}
					{gen.tianE ? <p className="yizhangjing-info-note"><b>天厄带疾延年：</b>{gen.tianE}</p> : null}
				</Card>
			) : null}
			{gen.femaleNote ? (
				<Card title="女命专论">
					<p>{gen.femaleNote}</p>
				</Card>
			) : null}
		</div>
	);
}

function renderTongxian(m: YiZhangJingModel) {
	if (!m.tongxian || !m.tongxian.length) {
		if (m.chart.startAge > 1) return null;
		return (
			<Card title="童限">
				<p className="yizhangjing-info-note">1岁起运，无童限。</p>
			</Card>
		);
	}
	return (
		<Card title="童限（未交大运·一律逆行·一宫一年）">
			<SharedTable density="compact" wrap aria-label="童限">
				<thead><tr><th>虚岁</th><th>宫·星</th></tr></thead>
				<tbody>
					{m.tongxian.map((t: any) => (
						<tr key={t.age}>
							<th scope="row">{t.age}</th>
							<Td>{stripParen(t.palace)}·{t.star}（{t.dao}·{t.grade}）</Td>
						</tr>
					))}
				</tbody>
			</SharedTable>
		</Card>
	);
}

/** 运限页：童限 + 大限 + 小限/流年十二神（逐年法互斥）+ 流月流日流时。 */
function renderDayun(m: YiZhangJingModel, flowYearIdx: number, setFlowYearIdx: (v: number) => void) {
	const c = m.chart;
	const showXiao = m.annualMethod !== "liunian";
	const showLiunian = m.annualMethod !== "xiaoxian";
	const xiaoDir = m.xiaoDir === "always" ? "always" : "chart";
	const rows: { age: number; star: string }[] = [];
	for (let a = 1; a <= 12; a++) {
		rows.push({ age: a, star: xiaoxianStarAtDir(c.xiaoStartIdx, c.dir, a, xiaoDir) });
	}
	const flowIdx = flowYearIdx;
	const marks: Record<number, string> = {};
	const mk = (i: number, ch: string) => { marks[i] = (marks[i] || "") + ch; };
	mk(c.fourIdx.year, "年"); mk(c.fourIdx.month, "月"); mk(c.fourIdx.day, "日"); mk(c.fourIdx.time, "时"); mk(c.mingIdx, "命");
	const flowStar = STARS[flowIdx];
	const flowYunshi = (m.liunianYunshi && m.liunianYunshi[BRANCHES[flowIdx]]) || "";
	return (
		<div className="grid min-w-0 gap-2">
			{m.annualMethod ? (
				<p className="yizhangjing-info-note">逐年法：当前只用「{m.annualMethod === "liunian" ? "流年十二神" : "小限"}」一套（文献明训二者不并用）。</p>
			) : null}
			{renderTongxian(m)}
			<Card title={`大限（从月宫起·一宫${c.opts.N}年·${c.dirText}）`}>
				<SharedTable density="compact" wrap aria-label="大限">
					<thead><tr><th>虚岁</th><th>宫·星·道</th><th>运×时断语</th></tr></thead>
					<tbody>
						{m.dayun.map((d, i) => (
							<tr key={i}>
								<Td>{d.from}–{d.to}</Td>
								<Td>{d.branch}·<b>{d.star}</b><br /><span className="text-xy-text-secondary">{d.dao}·{d.grade}{d.wuxing ? "·" + d.wuxing : ""}</span></Td>
								<Td>{d.yunshi || "—"}</Td>
							</tr>
						))}
					</tbody>
				</SharedTable>
			</Card>
			{showXiao ? (
				<Card title={`小限（一宫一年·起${c.xiaoStartLabel}·${xiaoDir === "always" ? "一律顺行" : "随盘向"}）`}>
					<SharedTable density="compact" wrap aria-label="小限">
						<thead><tr><th>虚岁</th><th>小限星</th></tr></thead>
						<tbody>
							{rows.map((r) => (
								<tr key={r.age} data-xiao-age={r.age}><th scope="row">{r.age}</th><Td>{r.star}</Td></tr>
							))}
						</tbody>
					</SharedTable>
					<p className="yizhangjing-info-note">第13岁起循环，规律同上。</p>
				</Card>
			) : null}
			{showLiunian ? (
				<Card title={`流年十二神（${c.opts.flowSet === "A" ? "甲组·太阳系" : c.opts.flowSet === "B" ? "乙组·六合系" : "丙组·岁破系"}）`}>
					<label className="flex flex-wrap items-center gap-2 text-xs">
						<span className="text-xy-text-secondary">流年地支</span>
						<ShadcnNativeSelect size="sm" value={flowIdx} onChange={(e) => setFlowYearIdx(Number(e.target.value))}>
							{BRANCHES.map((b, i) => <option key={i} value={i}>{b}{ZODIAC[i]}年</option>)}
						</ShadcnNativeSelect>
					</label>
					<SharedTable density="compact" wrap aria-label="流年十二神">
						<thead><tr><th>地支</th><th>值神</th></tr></thead>
						<tbody>
							{BRANCHES.map((b, i) => (
								<tr key={i} data-liunian-branch={i}>
									<th scope="row" data-marked={marks[i] ? "" : undefined}>{b}{ZODIAC[i]}{marks[i] ? "·" + marks[i] : ""}</th>
									<Td>{xunShenAt(flowIdx, i, c.opts.flowSet)}</Td>
								</tr>
							))}
						</tbody>
					</SharedTable>
					{(m.xunRoles && m.xunRoles.length) ? (
						<p className="yizhangjing-info-note">巡宫四位：{m.xunRoles.map((r: any) => `${r.pillar}${r.role}=${r.shen}`).join("　")}</p>
					) : null}
					{flowYunshi ? <p className="yizhangjing-info-note">运×时（论流年用月柱星{m.monthStar}×流年星{flowStar}）：{flowYunshi}</p> : null}
					<p className="yizhangjing-info-note">流年落「{BRANCHES[flowIdx]}{ZODIAC[flowIdx]}」，以其上起太岁顺布十二神；表头标「年/月/日/时/命」处即四柱与命宫落宫值神。</p>
				</Card>
			) : null}
			{m.flowSub ? (
				<Card title="流月·流日·流时（一律顺行）">
					<Kv label="流月">{m.flowSub.month.branch}·{m.flowSub.month.star}</Kv>
					<Kv label="流日">{m.flowSub.day.branch}·{m.flowSub.day.star}</Kv>
					<Kv label="流时">{m.flowSub.time.branch}·{m.flowSub.time.star}</Kv>
					<p className="yizhangjing-info-note">流年宫起正月→初一→子时顺行（示本命年流值，切流年支后随之变）。</p>
				</Card>
			) : null}
		</div>
	);
}

/** 神煞页（合参层·非原生）：按人事宫聚合本盘落入之神煞与断语。 */
function renderShensha(m: YiZhangJingModel) {
	const hits = (m && m.shenshaHits) || [];
	if (!hits.length) {
		return (
			<Card title="神煞入人事十二宫（合参层·非原生）">
				<p className="yizhangjing-info-note">本盘未定位到可入宫之合参神煞。</p>
			</Card>
		);
	}
	const groups: { palace: string; branch: string; star: string; items: any[] }[] = [];
	const idx: Record<string, number> = {};
	hits.forEach((h: any) => {
		if (idx[h.palace] == null) { idx[h.palace] = groups.length; groups.push({ palace: h.palace, branch: h.branch, star: h.star, items: [] }); }
		groups[idx[h.palace]].items.push(h);
	});
	return (
		<Card title="神煞入人事十二宫（合参层·非原生）">
			<p className="yizhangjing-info-note">通用命理合参层：由生年支／日干／月支／日柱旬定位各神煞落地支，落坐哪一人事宫方现该宫断语（仅列本盘落宫，非全表罗列）。</p>
			<div className="grid gap-2">
				{groups.map((grp) => (
					<div key={grp.palace} className="min-w-0 overflow-hidden rounded-(--xy-radius-sm) border border-xy-border">
						<div className="flex flex-wrap items-baseline justify-between gap-x-2 bg-xy-surface-sunken px-2 py-1.5 font-semibold">
							<span>{stripParen(grp.palace)}</span>
							<span className="text-xs font-medium text-xy-text-secondary">{grp.branch}·{grp.star}</span>
						</div>
						<ul className="divide-y divide-xy-border">
							{grp.items.map((it: any, k: number) => (
								<li key={it.name + k} className="grid gap-1 px-2 py-1.5">
									<div className="flex flex-wrap items-baseline gap-x-2 text-xs">
										<strong className="text-xy-gold">{it.name}</strong>
										<span className="text-xy-text-secondary">{it.group}</span>
									</div>
									<p>{it.text || "—"}</p>
								</li>
							))}
						</ul>
					</div>
				))}
			</div>
		</Card>
	);
}

/** 诗文页：本月生人诗 / 本时生人 / 时组诗 / 逐日值星 / 时辰细断。 */
function renderLore(m: YiZhangJingModel) {
	const c = m.chart;
	const hourMain = (LORE.poems && LORE.poems.hourMain && LORE.poems.hourMain[c.input.hourBranch]) || null;
	const monthPoem = (LORE.poems && LORE.poems.month && LORE.poems.month[MONTH_LABELS[(m.input && m.input.lunarMonth) || c.input.month]]) || null;
	const hg = m.hourGroupPick;
	const ds = m.dayStarPick;
	const hd = m.hourDetail;
	return (
		<div className="grid min-w-0 gap-2">
			{monthPoem ? (
				<Card title="本月生人诗（文献）">
					<p className="whitespace-pre-wrap">{monthPoem.poem}</p>
					<p>{monthPoem.prose}</p>
				</Card>
			) : null}
			{hourMain ? (
				<Card title="本时生人（文献）">
					<p>{hourMain.text}</p>
				</Card>
			) : null}
			{hg && hg.poem ? (
				<Card title={`时组诗（${hg.key}）`}>
					<p className="whitespace-pre-wrap">{hg.poem}</p>
				</Card>
			) : null}
			{ds && ds.text ? (
				<Card title={`逐日值星 · ${ds.star}`}>
					<p className="yizhangjing-info-note">值日：{ds.days}</p>
					<p>{ds.text}</p>
				</Card>
			) : null}
			{hd && (hd.prose || (hd.poems && hd.poems.length)) ? (
				<Card title={`时辰细断 · ${c.input.hourBranch}时${m.hourSub}${hd.range ? `（${hd.range}）` : ""}`}>
					{hd.prose ? <p>{hd.prose}</p> : null}
					{(hd.poems || []).map((pm: string, i: number) => (
						<p key={i} className="whitespace-pre-wrap">{pm}</p>
					))}
				</Card>
			) : null}
			<p className="yizhangjing-info-note">古本诗文含旧时代观念，仅作文献保留。</p>
		</div>
	);
}

/** 四柱文献：年/月/日/时四柱各主星的逐星全文，各柱独立成卡。 */
function renderSiZhuLore(m: YiZhangJingModel) {
	const labels = ["年柱 · 祖上", "月柱 · 父母事业", "日柱 · 夫妻", "时柱 · 自身主星"];
	const pillars = m.chart.pillars;
	const anyFull = pillars.some((p) => LORE.starFull && LORE.starFull[p.star]);
	return (
		<div className="grid min-w-0 gap-2">
			{pillars.map((p, i) => {
				const full = (LORE.starFull && LORE.starFull[p.star]) || "";
				return (
					<Card key={i} title={`${labels[i]} · ${p.star}`}>
						{full
							? <pre className="yizhangjing-info-prose">{full}</pre>
							: <p className="yizhangjing-info-note">暂无该星逐星全文。</p>}
					</Card>
				);
			})}
			{anyFull ? <p className="yizhangjing-info-note">古本诗文含旧时代观念，仅作文献保留。</p> : null}
		</div>
	);
}

function renderEmpty(message: string) {
	return (
		<div className="p-4 text-sm leading-relaxed text-xy-text-secondary">
			<div className="font-semibold text-xy-gold">未取数</div>
			<div>{message}</div>
		</div>
	);
}

export function YiZhangJingPanel(props: YiZhangJingPanelProps) {
	const {
		chart, dateStr, timeStr, gender, lon, timeAlg, zone,
		after23NewDay, lateZiHourUseNextDay, opts, repository,
		onRecalculate, onWorkspaceOptionsChange, calculating = false,
	} = props;
	const [tab, setTab] = useState("overview");
	const [quickDetailsOpen, setQuickDetailsOpen] = useState(false);
	const [zoomed, setZoomed] = useState(false);
	const [flowYearIdx, setFlowYearIdx] = useState<number | null>(null);
	// 已载入事盘：中心/右栏全部用档案模型（不重算），直到用户返回当前盘。
	// 记下载入时的盘：宿主换盘后自动退出，避免把上一则事盘显示到新盘上。
	const [restoredState, setRestoredState] = useState<{ source: any; snapshot: YiZhangJingCaseSnapshot } | null>(null);
	const restored = restoredState && restoredState.source === chart ? restoredState.snapshot : null;

	// 工作区保留当前设置；时刻变更携带最新值回传宿主重排。
	const sourceWorkspace = useMemo(() => ({
		settings: readYiZhangJingSettings(opts ?? chart?.params?.options),
		gender: genderBit(gender ?? chart?.params?.gender) ? "male" as const : "female" as const,
		place: placeFromChart(chart),
	}), [chart, opts, gender]);
	const [workspaceState, setWorkspaceState] = useState(() => ({ source: chart, ...sourceWorkspace }));
	const workspace = workspaceState.source === chart ? workspaceState : { source: chart, ...sourceWorkspace };
	const [workspaceError, setWorkspaceError] = useState("");
	useEffect(() => {
		setWorkspaceState({ source: chart, ...sourceWorkspace });
		setWorkspaceError("");
	}, [chart, sourceWorkspace]);
	const pendingPlace = JSON.stringify(workspace.place) !== JSON.stringify(sourceWorkspace.place);

	const updateSettings = (settings: typeof workspace.settings) => {
		setWorkspaceState({ ...workspace, settings });
		saveYiZhangJingSettings(settings);
		onWorkspaceOptionsChange?.({ ...yiZhangJingOptions(settings), sex: workspace.gender === "male" ? 1 : 0 });
	};
	const updateGender = (value: "male" | "female") => {
		setWorkspaceState({ ...workspace, gender: value });
		onWorkspaceOptionsChange?.({ ...yiZhangJingOptions(workspace.settings), sex: value === "male" ? 1 : 0 });
	};
	const applyPlace = (place = workspace.place) => {
		const latitude = liuyaoCoordinate(place.latitude, "latitude");
		const longitude = liuyaoCoordinate(place.longitude, "longitude");
		const match = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(place.time);
		if (!parseDateParts(place.date) || !match || Number(match[1]) > 23 || Number(match[2]) > 59
			|| Number(match[3] || 0) > 59 || !place.zone || latitude === undefined || longitude === undefined) {
			setWorkspaceError("请选择有效的日期、时间、时区和地点。");
			return;
		}
		try {
			chartZoneCurrentCivil(new Date(), place.zone);
		} catch {
			setWorkspaceError("请选择有效的时区。");
			return;
		}
		setWorkspaceError("");
		onRecalculate?.({
			date: place.date, time: place.time, zone: place.zone,
			latitude, longitude, lat: latitude, lon: longitude,
			cityName: place.cityName, place: place.cityName, gender: workspace.gender,
			options: { ...(chart?.params?.options || {}), ...yiZhangJingOptions(workspace.settings), sex: workspace.gender === "male" ? 1 : 0 },
		});
	};

	// 输入解析：显式 props 优先；工作台宿主在时以草稿设置为准（设置改了要立刻反映在盘上）。
	const inputs = useMemo(
		() => resolveYiZhangJingInputs({
			chart, dateStr, timeStr,
			gender: onRecalculate ? workspace.gender : gender,
			lon, timeAlg, zone,
			after23NewDay, lateZiHourUseNextDay,
			opts: onRecalculate ? yiZhangJingOptions(workspace.settings) : opts,
		}),
		[chart, dateStr, timeStr, gender, lon, timeAlg, zone, after23NewDay, lateZiHourUseNextDay, opts, onRecalculate, workspace.settings, workspace.gender],
	);

	const computedModel: YiZhangJingModel | null = useMemo(() => {
		let bazi = pickBazi(chart);
		if (!bazi && inputs.date && inputs.time) {
			try {
				const r = computeBazi({
					date: inputs.date,
					time: inputs.time,
					gender: genderBit(inputs.gender),
					lon: inputs.lon,
					timeAlg: inputs.timeAlg,
					zone: inputs.zone,
					after23NewDay: inputs.after23NewDay,
					lateZiHourUseNextDay: inputs.lateZiHourUseNextDay,
				});
				bazi = (r && r.bazi) || null;
			} catch (e) {
				bazi = null;
			}
		}
		if (!bazi) return null;
		// 直供命盘里已写的性别会盖过设置；工作台宿主以草稿性别为准。
		if (onRecalculate) bazi = { ...bazi, gender: genderBit(inputs.gender) ? "Male" : "Female" };
		try {
			return buildYizhangjingModel(bazi, inputs.opts) || null;
		} catch (e) {
			return null;
		}
	}, [chart, inputs, onRecalculate]);

	const model: YiZhangJingModel | null = restored ? restored.model : computedModel;
	// 盘面题头要显示当前流派预设（「古本正统」/「自定义」），事盘视图用档案里存的那份。
	const presetLabel = restored
		? (typeof restored.opts?.yizhangjingPresetName === "string"
			? restored.opts.yizhangjingPresetName
			: typeof restored.opts?.yizhangjingPreset === "string"
				? yiZhangJingOptions(readYiZhangJingSettings(restored.opts)).yizhangjingPresetName
				: "")
		: onRecalculate
			? yiZhangJingOptions(workspace.settings).yizhangjingPresetName
			: "";

	// AI 模块快照落库（原版 YiZhangJingMain.saveModuleAISnapshot('yizhangjing')）：
	// 正文 = 本仓逐字随包的 platform/yizhangjing buildYizhangjingSnapshotText(model)；
	// 首行带流派预设；无模型（缺八字/域外）不写，空不覆盖旧值。
	const snapModel = model;
	useEffect(() => {
		invalidateTechniqueSnapshot("yizhangjing");
		if (!snapModel) return;
		try {
			const text = buildYizhangjingSnapshotText(snapModel);
			if (text && `${text}`.trim()) {
				const source = restored
					? { restoredRecordId: restored.recordId }
					: { sourceSignature: sourceSignature({ kind: "yizhangjing", params: { ...inputs, options: inputs.opts } }) };
				saveTechniqueSnapshot(
					"yizhangjing",
					presetLabel ? `流派预设：${presetLabel}\n${text}` : text,
					{ builder: "buildYizhangjingSnapshotText", ...source },
				);
			}
		} catch { /* 快照失败不阻断页面 */ }
	}, [snapModel, inputs, restored, presetLabel]);

	const shenshaLayer = model ? !!model.shenshaLayer : !!(opts && opts.shenshaLayer);
	const TAB_DEFS: { key: string; label: string }[] = [
		{ key: "overview", label: "概览" },
		{ key: "geju", label: "格局" },
		{ key: "renshi", label: "十二宫" },
		{ key: "dayun", label: "运限" },
		...(shenshaLayer ? [{ key: "shensha", label: "神煞" }] : []),
		{ key: "duanfa", label: "断法" },
		{ key: "lore", label: "诗文" },
		{ key: "sizhu", label: "四柱文献" },
	];
	const active = TAB_DEFS.some((t) => t.key === tab) ? tab : "overview";
	const detailsRef = useRef<HTMLDivElement>(null);
	useLayoutEffect(() => {
		const pane = detailsRef.current;
		if (pane) (pane.closest<HTMLElement>(".xy-overlay-body") ?? pane).scrollTop = 0;
	}, [active]);
	const archiveSaveBlocker = restored
		? "当前为已载入事盘；如需另存，请先返回当前盘。"
		: onRecalculate && pendingPlace
			? "时间或地点已修改；请先确定后再存为事盘。"
			: yizhangjingSaveBlocker({ chart, inputs, model: computedModel, tab: active, flowYearIdx });

	const missingMsg = "请提供出生日期与时间（dateStr/timeStr）或已排命盘（chart.bazi）。";

	let auxBody: ReactNode = null;
	if (model) {
		switch (active) {
			case "overview": auxBody = renderOverview(model); break;
			case "geju": auxBody = renderGeju(model); break;
			case "renshi": auxBody = renderRenshiTab(model); break;
			case "dayun": auxBody = renderDayun(model, flowYearIdx == null ? model.chart.fourIdx.year : flowYearIdx, setFlowYearIdx); break;
			case "shensha": auxBody = renderShensha(model); break;
			case "duanfa": auxBody = renderDuanfa(model); break;
			case "lore": auxBody = renderLore(model); break;
			case "sizhu": auxBody = renderSiZhuLore(model); break;
			default: auxBody = renderOverview(model);
		}
	} else {
		auxBody = renderEmpty(missingMsg);
	}

	const settingsPanel = (
		<aside data-workbench-settings="" className="yizhangjing-sidebar xy-workbench-side" aria-label="一掌经设置">
			{restored ? <p role="status">当前显示已载入的档案结果；返回当前盘后可编辑以下设置。</p> : null}
			<XQSideSection title="时间与地点" storageKey="yizhangjing.time">
				<fieldset disabled={!!restored} className="yizhangjing-time-fieldset">
					<LiuYaoTimePlace
						label="一掌经"
						heading={null}
						referenceView
						showLocation={false}
						showZone
						className="yizhangjing-time-place"
						value={workspace.place}
						onChange={(place) => {
							setWorkspaceState({ ...workspace, place });
							setWorkspaceError("");
							applyPlace(place);
						}}
					/>
				</fieldset>
				{pendingPlace ? <p role="status">{onRecalculate ? "时刻已提交，等待盘面更新。" : "时刻已修改，当前显示原盘。"}</p> : null}
				{workspaceError ? <p role="alert">{workspaceError}</p> : null}
			</XQSideSection>
			<YiZhangJingSettings
				settings={workspace.settings}
				onChange={updateSettings}
				gender={workspace.gender}
				onGenderChange={updateGender}
				disabled={!!restored || calculating}
			/>
			<ShadcnButton variant="default" className="yizhangjing-calculate" disabled={!!restored || calculating} onClick={() => applyPlace()} type="button">
				{calculating ? "起盘中…" : "起盘"}
			</ShadcnButton>
		</aside>
	);

	const archive = (
		<div className="yizhangjing-archive-slot min-w-0 basis-full" data-testid="yizhangjing-case-archive-slot">
			<YiZhangJingCaseArchive
				repository={repository}
				buildSave={() => buildYiZhangJingCase({
					chart, inputs, model: computedModel, tab: active, flowYearIdx,
				})}
				saveBlockedReason={archiveSaveBlocker}
				loadedId={restored?.recordId ?? null}
				loadedName={restored?.name}
				onLoad={(snapshot) => {
					setRestoredState({ source: chart, snapshot });
					setTab(snapshot.tab || "overview");
					setFlowYearIdx(snapshot.flowYearIdx);
				}}
				onClearLoaded={() => { setRestoredState(null); setFlowYearIdx(null); }}
			/>
		</div>
	);

	const center = model ? renderCenterBody(model, presetLabel, zoomed, onRecalculate ? setZoomed : undefined) : (
		<div data-testid="yizhangjing-center" style={colStyle}>
			{renderEmpty(missingMsg)}
		</div>
	);

	const details = (
		<div ref={detailsRef} className="yizhangjing-details xy-workbench-side" data-workbench-inspector="pane" data-testid="yizhangjing-aux">
			<Tabs unstyled className="min-w-0" value={active} onValueChange={(value) => { if (typeof value === "string") setTab(value); }}>
				<div className="yizhangjing-info-nav">
					<TabsList unstyled fill activateOnFocus aria-label="一掌经信息" className="yizhangjing-info-tabs">
						{TAB_DEFS.map((t) => (
							<TabsTrigger
								key={t.key}
								unstyled
								value={t.key}
								data-testid={`yizhangjing-tab-${t.key}`}
								data-tab-key={t.key}
							>
								{t.label}
							</TabsTrigger>
						))}
					</TabsList>
				</div>
				{onRecalculate ? archive : null}
				<TabsContent unstyled value={active} className="yizhangjing-info-content" data-testid={`yizhangjing-pane-${active}`} data-pane-key={active}>
					{auxBody}
				</TabsContent>
			</Tabs>
		</div>
	);

	const desktopPanel = (
		<div data-testid="yizhangjing-panel" style={panelStyle}>
			{archive}
			{center}
			{details}
		</div>
	);

	// 不带工作台回调时（例如仅作只读展示）保持原桌面排版，不额外包一层工作台。
	const quickFunctions = <TechniqueQuickFunctions kind="yizhangjing" label="一掌经" ai={false} actions={[
		{ label: "起盘", onClick: () => applyPlace(), disabled: !!restored || calculating || !onRecalculate },
		...TAB_DEFS.map(item => ({ label: item.label, active: active === item.key, onClick: () => { setTab(item.key); setQuickDetailsOpen(true); } })),
	]} />;
	if (!onRecalculate) return <div>{quickFunctions}{desktopPanel}</div>;

	return (
		<>{quickFunctions}<ResponsiveWorkbench
			detailsOpen={quickDetailsOpen} onDetailsOpenChange={setQuickDetailsOpen}
			title="一掌经"
			className="yizhangjing-workspace"
			overlayClassName="yizhangjing-mobile-overlay"
			desktopColumns="standard"
			desktopFill
			settings={settingsPanel}
			stage={<div className="yizhangjing-chart-stage" data-testid="yizhangjing-panel">{center}</div>}
			details={details}
		/></>
	);
}

export default YiZhangJingPanel;
