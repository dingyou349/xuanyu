import React from "react";
import { beforeEach, describe, expect, it } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { IDBFactory } from "fake-indexeddb";
import { createArchiveRepository, type ArchiveRepository } from "../src/archive/repository";
import { XianQinPanel } from "../src/renderers/xianqin/XianQinPanel";
import { setYanqinSchool, setYanqinSwitch } from "../src/platform/yanqin/yanqinStore.js";
import { setOption } from "../src/platform/yanqin/yanqinSchools.js";
import { parseXianQinCase } from "../src/renderers/xianqin/xianqinCase";
import { chooseSelectValue } from "./helpers/select";

/**
 * 演禽事盘存档回写/恢复（P3「其他（命）」缺口）。
 *
 * 契约：保存真实输入 params + 当前实算结果 result + 演法设置 settings（recordType=case）；
 * 载入时按档案 result 原样渲染，不重算；坏档明确失败且不改当前盘面；缺经纬度禁止保存。
 */
const CHART_DATE = "2008-01-01";
const CHART_TIME = "12:30:00";

function chartOf(date = CHART_DATE, time = CHART_TIME, withCoords = true) {
	return {
		kind: "xianqin",
		name: "演禽测试",
		coreVersion: "client-interactive-1.0",
		calculatedAt: "2026-10-20T00:00:00.000Z",
		params: {
			date,
			time,
			zone: "+08:00",
			gender: "male",
			...(withCoords ? { latitude: 39.9, longitude: 116.4, cityName: "北京", place: "北京" } : {}),
		},
		result: {},
	};
}

function setup() {
	const indexedDB = new IDBFactory();
	return { indexedDB, repo: createArchiveRepository({ indexedDB }) };
}

const centerText = () => document.querySelector(".xianqin-panel > div:nth-child(2)")?.textContent || "";

beforeEach(() => {
	setYanqinSchool("chibenli");
});

describe("xianqin 事盘 · 保存真实输入/结果/设置（既有 ArchiveRecord 契约）", () => {
	it("存为事盘 → recordType=case，params/result/settings 全为当前真值", async () => {
		const { repo } = setup();
		setYanqinSchool("fenghuang");
		render(<XianQinPanel chart={chartOf()} repository={repo} />);

		fireEvent.click(screen.getByRole("button", { name: "存为事盘" }));
		await screen.findByText(/已保存事盘/);

		const [summary] = await repo.listLocal({ kind: "xianqin", recordType: "case" });
		expect(summary).toBeTruthy();
		expect(summary.kind).toBe("xianqin");
		expect(summary.recordType).toBe("case");
		expect(summary.name).toBe("演禽事盘 · 2008-01-01 午时");

		const record = await repo.getLocal(summary.id);
		expect(record?.chart?.kind).toBe("xianqin");
		expect(record?.chart?.params).toMatchObject({
			date: CHART_DATE, time: CHART_TIME, zone: "+08:00", gender: "male",
			latitude: 39.9, longitude: 116.4, cityName: "北京", place: "北京",
		});
		const result: any = record?.chart?.result;
		expect(result.schema).toBe("xianqin-case-v1");
		expect(result.ft).toMatchObject({ year: 2008, month: 1, day: 1, hour: 12, hourBranch: 6, gender: 1 });
		expect(result.cast.dayQin.name).toBe("翼火蛇"); // 原版金标真值
		expect(result.cast.hourQin.name).toBe("星日马");
		expect(result.lunarMonth).toBe(11);
		expect(result.mq.name).toBe("毕月乌");
		const settings: any = record?.settings;
		expect(settings.schema).toBe("xianqin-case-v1");
		expect(settings.module).toBe("xianqin");
		expect(settings.yanqin.school).toBe("fenghuang");
		expect(settings.ui.sub).toBe("zeri");
	});

	it("自定义流派的来源随事盘保存并恢复", async () => {
		const { repo } = setup();
		setYanqinSchool("jiangxi");
		setYanqinSwitch("xunOffset", false);
		render(<XianQinPanel chart={chartOf()} repository={repo} />);
		fireEvent.click(screen.getByRole("button", { name: "存为事盘" }));
		await screen.findByText(/已保存事盘/);
		const [summary] = await repo.listLocal({ kind: "xianqin", recordType: "case" });
		const record = await repo.getLocal(summary.id);
		const settings = parseXianQinCase(record!).settings;
		expect(settings).toMatchObject({ school: "custom", schoolBase: "jiangxi", xunOffset: false });
		expect(setOption(settings, "xunOffset", true).school).toBe("jiangxi");
	});

	it("缺经纬度（档案契约必填）→ 禁止保存并给出明确原因", () => {
		const { repo } = setup();
		render(<XianQinPanel chart={chartOf(CHART_DATE, CHART_TIME, false)} repository={repo} />);
		expect(screen.getByRole("button", { name: "存为事盘" })).toBeDisabled();
		expect(screen.getByText(/缺少真实的纬度/)).toBeTruthy();
	});

	it("无有效时间 → 未取数且禁止保存", () => {
		const { repo } = setup();
		render(<XianQinPanel repository={repo} />);
		expect(screen.getByRole("button", { name: "存为事盘" })).toBeDisabled();
		expect(screen.getByTestId("xianqin-case-archive").textContent).toMatch(/暂无数据/);
	});
});

describe("xianqin 事盘 · 载入按档案结果渲染（不重算）", () => {
	it("从多个事盘选择指定档案后载入", async () => {
		const { repo } = setup();
		const first = await repo.saveLocal({ ...chartOf(), name: "较早事盘", result: {} } as any, { name: "较早事盘", recordType: "case" });
		await repo.saveLocal({ ...chartOf(), name: "另一事盘", result: {} } as any, { name: "另一事盘", recordType: "case" });
		render(<XianQinPanel chart={chartOf()} repository={repo} />);
		await waitFor(() => expect(screen.getByRole("combobox", { name: "已存事盘" })).toBeEnabled());
		chooseSelectValue("已存事盘", first.id);
		expect(screen.getByRole("combobox", { name: "已存事盘" })).toHaveAttribute("data-value", first.id);
		fireEvent.click(screen.getByRole("button", { name: "载入事盘" }));
		expect(await screen.findByRole("alert")).toHaveTextContent("载入失败");
	});
	it("载入后显示档案 result（即使与当前实时盘不同），返回后恢复当前盘", async () => {
		const { repo } = setup();
		const savedView = render(<XianQinPanel chart={chartOf()} repository={repo} />);
		fireEvent.click(screen.getByRole("button", { name: "存为事盘" }));
		await screen.findByText(/已保存事盘/);
		const [summary] = await repo.listLocal({ kind: "xianqin", recordType: "case" });
		savedView.unmount();

		// 包装 getLocal：把档案结果里的日干支改成甲子（2 字合法），证明面板读档案而非重算。
		const wrapped: ArchiveRepository = {
			...repo,
			getLocal: async (id: string) => {
				const record = await repo.getLocal(id);
				if (!record?.chart) return record;
				const chart: any = record.chart;
				return {
					...record,
					chart: {
						...chart,
						result: { ...chart.result, cast: { ...chart.result.cast, ganzhi: "甲子" } },
					},
				} as any;
			},
		};

		const view = render(<XianQinPanel chart={chartOf("1990-05-05", "06:00:00")} repository={wrapped} />);
		const liveCenter = centerText();
		expect(liveCenter).not.toContain("甲子日");

		await waitFor(() => {
			expect(screen.getByRole("combobox", { name: "已存事盘" })).toHaveAttribute("data-value", summary.id);
		});
		fireEvent.click(screen.getByRole("button", { name: "载入事盘" }));
		const loadedNotice = await screen.findByText(/按档案保存的结果显示，未重算/);
		expect(loadedNotice.closest(".xy-toast-stack")).not.toBeNull();

		expect(centerText()).toContain("甲子日");
		expect(centerText()).not.toBe(liveCenter);
		expect(screen.getByTestId("xianqin-case-archive").textContent).toContain("当前显示档案原结果（不重算）");

		fireEvent.click(screen.getByRole("button", { name: "返回当前盘" }));
		await waitFor(() => expect(centerText()).not.toContain("甲子日"));
		expect(centerText()).toBe(liveCenter);
		view.unmount();
	});

	it("坏档案（result 为空/旧档）→ 明确失败，当前盘面不变、不显示示例盘", async () => {
		const { repo } = setup();
		const bad = await repo.saveLocal(
			{ ...chartOf(), name: "旧档", result: {} } as any,
			{ name: "旧档", recordType: "case" },
		);
		render(<XianQinPanel chart={chartOf("1990-05-05", "06:00:00")} repository={repo} />);
		const before = centerText();
		expect(before).toContain("圆形演禽盘");

		await waitFor(() => {
			expect(screen.getByRole("combobox", { name: "已存事盘" })).toHaveAttribute("data-value", bad.id);
		});
		fireEvent.click(screen.getByRole("button", { name: "载入事盘" }));
		const alert = await screen.findByRole("alert");
		expect(alert.textContent).toMatch(/载入失败/);
		expect(alert.textContent).toMatch(/缺少可还原的演禽结果/);
		expect(centerText()).toBe(before);
		expect(screen.queryByText(/已载入事盘/)).toBeNull();
	});
});

describe("xianqin 事盘 · 320px 宽度不横向溢出", () => {
	it("存档区与三栏均无超过 320px 的固定最小宽度", () => {
		const { repo } = setup();
		const { container } = render(<XianQinPanel chart={chartOf()} repository={repo} />);
		const archive = screen.getByTestId("xianqin-case-archive");
		expect(archive).toHaveClass("max-w-full", "min-w-0", "box-border");
		Array.from(container.querySelectorAll(".xianqin-panel > div")).forEach((node) => {
			const minWidth = parseFloat((node as HTMLElement).style.minWidth || "0");
			expect(minWidth).toBeLessThanOrEqual(320);
		});
	});
});
