import React from "react";
import { readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render } from "@testing-library/react";
import {
	__resetTechniqueSnapshots,
	loadTechniqueSnapshot,
	saveTechniqueSnapshot,
} from "../src/ai/techniqueSnapshots";

/**
 * 黄道星释 AI 快照**接线**测试（键 → 面板 → 来源 → 落库）。
 *
 * 面板真身：`src/direction/AstroDirectBoard.tsx` 的 `zodialrelease` 页签 →
 *   `<ZodiacalReleaseAiSnapshot chart={effectiveChart}/>`（原版 AstroZR.js:622-638 saveAISnapshot）。
 * 本测试只验接线与 fail-closed，不重复 builder 的逐字节金标（那是 ai-snapshot-zr.test.ts 的事）。
 *
 * 取数源：`ai-zr-fixtures.json` 的 lists（原版 zreleasing.py 真实产出），
 * 经 mock 的 `invokeUniversalBackendRpc('western/timing/compute', {method:'zr-level'})` 供给。
 */
const fixtures: any = JSON.parse(
	readFileSync(path.resolve(process.cwd(), "tests/fixtures/ai-zr-fixtures.json"), "utf8"),
);
const oracle: any = JSON.parse(
	readFileSync(path.resolve(process.cwd(), "tests/fixtures/ai-zr-oracle.json"), "utf8"),
);
const FROZEN_NOW = oracle.meta.frozenNow as string;

const native = vi.hoisted(() => ({
	active: true,
	invoke: vi.fn(),
}));

vi.mock("../src/platform/tauriBridge", () => ({
	isTauri: () => native.active,
	invokeUniversalBackendRpc: native.invoke,
	invokeRustBackend: vi.fn(),
}));

import { ZodiacalReleaseAiSnapshot, zrChartObjFrom } from "../src/direction/ZodiacalReleaseAiSnapshot";
import { sourceSignature } from "../src/ai/sourceIdentity";

/** 本仓 `Chart`（`{params, result:{result:{chart,lots}}}`）——与本仓原生盘结果同形。 */
function chartFromFixture() {
	return {
		kind: "astrology",
		name: "本命",
		params: fixtures.chartObj.params,
		result: {
			result: {
				chart: fixtures.chartObj.chart,
				lots: fixtures.chartObj.lots,
			},
		},
	} as any;
}

/** 假时钟下推进微任务队列（`waitFor` 依赖真实定时器，此处直接排空 promise 链）。 */
async function flushMicrotasks(turns = 400) {
	for (let i = 0; i < turns; i++) {
		await Promise.resolve();
	}
}

/** 按请求顺序发牌（原生 `zr-level` 每次一层），返回真实期表节点。 */
function serveRows(rows: any[]) {
	let index = 0;
	native.invoke.mockImplementation(async (endpoint: string, payload: any) => {
		expect(endpoint).toBe("western/timing/compute");
		expect(payload.method).toBe("zr-level");
		const row = rows[index];
		if (!row) throw new Error("期表已耗尽");
		expect(payload.sign).toBe(row.sign);
		index += 1;
		return {
			ResultCode: 0,
			Result: JSON.parse(JSON.stringify(row)),
			completeWesternTimingAvailable: false,
		};
	});
	return () => index;
}

beforeEach(() => {
	vi.useFakeTimers();
	vi.setSystemTime(new Date(FROZEN_NOW));
	__resetTechniqueSnapshots();
	native.active = true;
	native.invoke.mockReset();
});

afterEach(() => {
	vi.useRealTimers();
});

describe("黄道星释快照接线", () => {
	it("zrChartObjFrom：把本仓 Chart 搬成原版 chartObj（lots 在顶层，供 getObject）", () => {
		const chartObj = zrChartObjFrom(chartFromFixture());
		expect(chartObj.chart.objects.length).toBeGreaterThan(0);
		expect(chartObj.lots.map((l: any) => l.id)).toEqual(["Pars Fortuna", "Pars Spirit"]);
		expect(chartObj.params.zone).toBe("+08:00");
		expect(chartObj.chart.date.jd).toBe(fixtures.chartObj.chart.date.jd);
	});

	it("排盘回包的经纬度优先于输入数字，缺少回包字段时保留输入", () => {
		const chart = chartFromFixture();
		chart.params = { ...chart.params, lon: 120, lat: 30, zone: "+08:00" };
		chart.result.params = { lon: "120e00" };
		chart.result.result.params = { lat: "30n00" };
		expect(zrChartObjFrom(chart).params).toEqual(expect.objectContaining({
			lon: "120e00", lat: "30n00", zone: "+08:00",
		}));
	});

	it("原生取到真实期表 → 落库 zodialrelease 快照（内容 = 原版 builder 逐字节输出）", async () => {
		const rows = fixtures.lists[fixtures.cases.zr_l1_all_fortuna.listRef];
		const served = serveRows(rows);
		render(<ZodiacalReleaseAiSnapshot chart={chartFromFixture()} />);

		await flushMicrotasks();
		expect(native.invoke).toHaveBeenCalled();
		const record = loadTechniqueSnapshot("zodialrelease");
		if (!record) {
			throw new Error("原生取到真实期表后必须落库");
		}
		expect(record.module).toBe("zodialrelease");
		expect(record.meta).toEqual({ tab: "zodialrelease", sourceSignature: sourceSignature(chartFromFixture()) });
		// 键 ↔ 面板 ↔ 来源 ↔ 金标：落库正文必须与原版 goldens 逐字节相同
		expect(record.content).toBe(oracle.cases.zr_l1_all_fortuna.expected);
		expect(record.content).toContain("[基于福点推运]");
		// 一期一次原生取数（原版 :388-394 为单次 /predict/zr，本仓按期取 L1）
		expect(served()).toBeGreaterThan(0);
		expect(native.invoke.mock.calls.length).toBeGreaterThan(0);
	});

	it("网页通过本地预测服务取数并写入同一份黄道星释快照", async () => {
		native.active = false;
		const rows = fixtures.lists[fixtures.cases.zr_l1_all_fortuna.listRef];
		serveRows(rows);
		render(<ZodiacalReleaseAiSnapshot chart={chartFromFixture()} />);
		await flushMicrotasks();
		expect(native.invoke).toHaveBeenCalled();
		expect(loadTechniqueSnapshot("zodialrelease")?.content).toBe(oracle.cases.zr_l1_all_fortuna.expected);
	});

	it("原生失败 → 不落库；且不覆盖已有旧快照（空不覆盖）", async () => {
		saveTechniqueSnapshot("zodialrelease", "旧的真实快照（上一次成功结果）", { tab: "zodialrelease" });
		native.invoke.mockImplementation(async () => {
			throw new Error("native boom");
		});
		render(<ZodiacalReleaseAiSnapshot chart={chartFromFixture()} />);
		await flushMicrotasks();
		expect(native.invoke).toHaveBeenCalled();
		expect(loadTechniqueSnapshot("zodialrelease")?.content).toBe("旧的真实快照（上一次成功结果）");
	});

	it("盘面缺真实儒略日 → 一次原生取数都不发（不猜）", async () => {
		native.invoke.mockImplementation(async () => {
			throw new Error("不应被调用");
		});
		const chart = chartFromFixture();
		delete (chart.result.result.chart.date as any).jd;
		render(<ZodiacalReleaseAiSnapshot chart={chart} />);
		await Promise.resolve();
		await Promise.resolve();
		expect(native.invoke).not.toHaveBeenCalled();
		expect(loadTechniqueSnapshot("zodialrelease")).toBeNull();
	});

	it("空 chart / undefined → 不崩、不落库", async () => {
		native.invoke.mockImplementation(async () => {
			throw new Error("不应被调用");
		});
		const { unmount } = render(<ZodiacalReleaseAiSnapshot chart={null} />);
		unmount();
		render(<ZodiacalReleaseAiSnapshot />);
		await Promise.resolve();
		expect(native.invoke).not.toHaveBeenCalled();
		expect(loadTechniqueSnapshot("zodialrelease")).toBeNull();
	});
});
