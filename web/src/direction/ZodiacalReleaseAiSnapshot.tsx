/**
 * 「黄道星释（Zodiacal Releasing）」AI 技法快照接线件。
 *
 * 落库处：`components/astro/AstroZR.js:622-638 saveAISnapshot()`
 *   → `saveModuleAISnapshot('zodialrelease', buildZRAISnapshot(this.props.value, this.state.params,
 *      this.state.basePoint, this.state.list, this.state))`
 *   meta: `{ tab:'zodialrelease', mode, basePoint, l1, l2, l3 }`
 *   （同文件 :643-669 `handleSnapshotRefreshRequest` 为导出侧刷新通道；本仓无该事件消费方，不复制）
 *
 * 本仓等价：面板算出的 `zr-level` 结果只覆盖「单个起始座的根节点」，而快照的 `list` 是
 * **L1 全列表**（后端 `/predict/zr` 一次返回整棵树）→ 因此快照不能从面板 state 拼，必须像原版
 * 「无头 builder」那样**自己取一次**（:367-413 亦是独立 fetch，与面板 state 无关）。
 * 取数走移植件 `buildZodialReleaseSnapshotText`（原生 `western/timing/compute` method=`zr-level`）。
 *
 * 纪律（对齐 `techniqueSnapshots.ts` 头注）：
 *   - 只有真实结果才写；任何缺参/非原生/失败 → builder 返回 '' → `saveTechniqueSnapshot` 本身
 *     对空串返回 null（**空不覆盖旧值**）。
 *   - 不合成期表、不补假期名/日期；`chartObj` 只做键搬运（不新增任何数值）。
 *   - 默认档 = `ZR_DEFAULT_OPTS`（福点起 / 输出所有 L1 / 三级下标 0）；本仓面板未暴露
 *     基点与 AI 输出模式的挂载设置控件，故按「默认即现状」写入（本端无头 builder 同口径）。
 */
import React, { useEffect } from "react";
import type { Chart } from "../types";
import { saveTechniqueSnapshot } from "../ai/techniqueSnapshots";
import { sourceSignature } from "../ai/sourceIdentity";
import {
	buildZodialReleaseSnapshotText,
	ZR_DEFAULT_OPTS,
} from "../ai/original/predictive/zrSnapshot";
import { asRecord, asUnknownArray, type AstroChartBody, type AstroPointObject, type DirectionChartLike, type UnknownRecord } from "./directionTypes";

export interface ZrChartObj {
	params: UnknownRecord;
	chart: AstroChartBody & {
		objects: AstroPointObject[];
		date: { jd?: number; [key: string]: unknown };
	};
	lots: AstroPointObject[];
}

/**
 * 本仓命盘 `Chart` → `chartObj` 形状（`{ params, chart, lots }`）。
 *
 * `AstroHelper.getObject`（AstroHelper.js:195-214）读 **`chartObj.lots`（顶层）** 与
 * `chartObj.chart.objects`；因此 `lots` 必须在顶层（`AppendBirthAndChart` 只读 params/chart）。
 * 键搬运来源：原生盘结果 `r = chart.result.result ?? chart.result`（`r.chart` / `r.lots`），
 * 与 `components/result/WesternTimeLordsPanel.tsx:120-128` 取 jd/zone 的来源同一处。
 */
export function zrChartObjFrom(chart: DirectionChartLike): ZrChartObj {
	const chartRec = asRecord(chart);
	const payload = chartRec.result !== undefined ? asRecord(chartRec.result) : chartRec;
	const r = payload.result !== undefined ? asRecord(payload.result) : payload;
	const c = (r.chart !== undefined ? asRecord(r.chart) : asRecord(chartRec.chart)) as ZrChartObj["chart"];
	// The computed chart carries the reference-formatted coordinates and actual
	// calculation settings. Preserve input-only fields while preferring that reply.
	const params: UnknownRecord = { ...asRecord(chartRec.params), ...asRecord(payload.params), ...asRecord(r.params) };
	const lots = (Array.isArray(r.lots) ? r.lots : asUnknownArray(c.lots)) as AstroPointObject[];
	return { params, chart: c, lots };
}

/**
 * 挂载即尝试落库一次快照；`chart` 变化（换盘）时重算。
 * 渲染 null（纯副作用组件）。
 */
export function ZodiacalReleaseAiSnapshot({ chart }: { chart?: Chart | null }) {
	useEffect(() => {
		// 网页与桌面同源：western/timing/compute 已接入 /predict/native；
		// builder 自身 fail-closed，取不到真值时不落库。
		if (!chart) {
			return;
		}
		let cancelled = false;
		const chartObj = zrChartObjFrom(chart);
		void buildZodialReleaseSnapshotText(chartObj, { ...ZR_DEFAULT_OPTS })
			.then((text) => {
				if (cancelled || !text) {
					return;
				}
				saveTechniqueSnapshot("zodialrelease", text, { tab: "zodialrelease", sourceSignature: sourceSignature(chart) });
			})
			.catch(() => {
				/* 无真实结果：不写、不覆盖（builder 自身已 fail-closed） */
			});
		return () => {
			cancelled = true;
		};
	}, [chart]);
	return null;
}

