import React from "react";
import { describe, expect, it } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { IDBFactory } from "fake-indexeddb";
import { createArchiveRepository, type ArchiveRepository } from "../src/archive/repository";
import { YiZhangJingPanel } from "../src/renderers/yizhangjing/YiZhangJingPanel";

/**
 * 一掌经事盘存档回写/恢复（P3「其他（命）」缺口）。
 *
 * 契约：保存真实生时 params + 完整模型 result + 排盘 opts/settings（recordType=case）；
 * 载入时按档案模型原样渲染，不重算；坏档明确失败且不改当前盘面；缺纬度禁止保存。
 */
const CHART_DATE = "1985-06-20";
const CHART_TIME = "09:30:00";

function chartOf(date = CHART_DATE, time = CHART_TIME, withCoords = true) {
	return {
		kind: "yizhangjing",
		name: "一掌经测试",
		coreVersion: "client-interactive-1.0",
		calculatedAt: "2026-10-20T00:00:00.000Z",
		params: {
			date,
			time,
			zone: "+08:00",
			gender: "male",
			...(withCoords ? { latitude: 39.9, longitude: 116.4 } : {}),
		},
		result: {},
	};
}

function setup() {
	const indexedDB = new IDBFactory();
	return { indexedDB, repo: createArchiveRepository({ indexedDB }) };
}

const centerText = () => document.querySelector('[data-testid="yizhangjing-center"]')?.textContent || "";

describe("yizhangjing 事盘 · 保存真实输入/完整模型/设置（既有 ArchiveRecord 契约）", () => {
	it("存为事盘 → recordType=case，params/result.model/settings.opts 全为当前真值", async () => {
		const { repo } = setup();
		render(
			<YiZhangJingPanel
				chart={chartOf()}
				opts={{ shenshaLayer: true, starNaming: "B" }}
				repository={repo}
			/>,
		);

		fireEvent.click(screen.getByRole("button", { name: "存为事盘" }));
		await screen.findByText(/已保存事盘/);

		const [summary] = await repo.listLocal({ kind: "yizhangjing", recordType: "case" });
		expect(summary).toBeTruthy();
		expect(summary.kind).toBe("yizhangjing");
		expect(summary.recordType).toBe("case");
		expect(summary.name).toBe("一掌经事盘 · 1985-06-20 09:30:00");

		const record = await repo.getLocal(summary.id);
		expect(record?.chart?.kind).toBe("yizhangjing");
		expect(record?.chart?.params).toMatchObject({
			date: CHART_DATE, time: CHART_TIME, zone: "+08:00", gender: "male",
			latitude: 39.9, longitude: 116.4, lon: 116.4,
			timeAlg: 1, after23NewDay: 1, lateZiHourUseNextDay: 1,
		});
		const result: any = record?.chart?.result;
		expect(result.schema).toBe("yizhangjing-case-v1");
		expect(result.model.chart.input.gender).toBe("男");
		expect(result.model.naming).toBe("B");
		expect(result.model.shenshaLayer).toBe(true);
		expect(result.model.pillars).toHaveLength(4);
		const settings: any = record?.settings;
		expect(settings.schema).toBe("yizhangjing-case-v1");
		expect(settings.module).toBe("yizhangjing");
		expect(settings.opts).toMatchObject({ shenshaLayer: true, starNaming: "B" });
		expect(settings.ui.tab).toBe("overview");
		expect((record?.chart?.params as any).options).toMatchObject({ shenshaLayer: true, starNaming: "B" });
	});

	it("缺纬度（档案契约必填）→ 禁止保存并给出明确原因；无结果 → 未取数", () => {
		const { repo } = setup();
		const view = render(<YiZhangJingPanel chart={chartOf(CHART_DATE, CHART_TIME, false)} repository={repo} />);
		expect(screen.getByRole("button", { name: "存为事盘" })).toBeDisabled();
		expect(screen.getByText(/缺少真实的纬度/)).toBeTruthy();
		view.unmount();

		render(<YiZhangJingPanel repository={repo} />);
		expect(screen.getByRole("button", { name: "存为事盘" })).toBeDisabled();
		expect(screen.getByTestId("yizhangjing-case-archive").textContent).toMatch(/暂无数据/);
	});
});

describe("yizhangjing 事盘 · 载入按档案模型渲染（不重算）", () => {
	it("载入后显示档案模型（性别/神煞层随档案），返回后恢复当前盘", async () => {
		const { repo } = setup();
		const savedView = render(
			<YiZhangJingPanel
				chart={chartOf()}
				opts={{ shenshaLayer: true, starNaming: "B" }}
				repository={repo}
			/>,
		);
		fireEvent.click(screen.getByRole("button", { name: "存为事盘" }));
		await screen.findByText(/已保存事盘/);
		const [summary] = await repo.listLocal({ kind: "yizhangjing", recordType: "case" });
		await waitFor(() => expect(screen.getByLabelText("已存事盘")).toBeTruthy());
		savedView.unmount();

		// 包装 getLocal：把档案模型里的性别改成女（模型字段，不重算），证明中心区读档案。
		const wrapped: ArchiveRepository = {
			...repo,
			getLocal: async (id: string) => {
				const record = await repo.getLocal(id);
				if (!record?.chart) return record;
				const chart: any = record.chart;
				const model = chart.result.model;
				return {
					...record,
					chart: {
						...chart,
						result: { ...chart.result, model: { ...model, chart: { ...model.chart, input: { ...model.chart.input, gender: "女" } } } },
					},
				} as any;
			},
		};

		// 当前盘：不同日期、关神煞层（与档案设置不同）。
		const view = render(
			<YiZhangJingPanel chart={chartOf("1990-05-05", "06:00:00")} opts={{ shenshaLayer: false }} repository={wrapped} />,
		);
		const liveCenter = centerText();
		expect(liveCenter).toContain("男命");
		expect(screen.queryByTestId("yizhangjing-tab-shensha")).toBeNull();

		await waitFor(() => {
			expect(screen.getByLabelText("已存事盘")).toHaveTextContent(summary.name);
		});
		fireEvent.click(screen.getByRole("button", { name: "载入事盘" }));
		await waitFor(() => {
			expect(screen.getByText(/按档案保存的结果显示，未重算/)).toBeVisible();
		});

		expect(centerText()).toContain("女命");
		expect(centerText()).not.toBe(liveCenter);
		expect(screen.getByTestId("yizhangjing-tab-shensha")).toBeTruthy();
		expect(screen.getByText(/按档案保存的结果显示，未重算/)).toBeVisible();

		fireEvent.click(screen.getByRole("button", { name: "返回当前盘" }));
		await waitFor(() => expect(centerText()).toContain("男命"));
		expect(centerText()).toBe(liveCenter);
		expect(screen.queryByTestId("yizhangjing-tab-shensha")).toBeNull();
		view.unmount();
	});

	it("坏档案（result 为空/旧档）→ 明确失败，当前盘面不变、不显示示例盘", async () => {
		const { repo } = setup();
		const bad = await repo.saveLocal(
			{ ...chartOf(), name: "旧档", result: {} } as any,
			{ name: "旧档", recordType: "case" },
		);
		render(<YiZhangJingPanel chart={chartOf("1990-05-05", "06:00:00")} repository={repo} />);
		const before = centerText();
		expect(before).toContain("命宫主星");

		await waitFor(() => {
			expect(screen.getByLabelText("已存事盘")).toHaveTextContent(bad.name);
		});
		fireEvent.click(screen.getByRole("button", { name: "载入事盘" }));
		const alert = await screen.findByRole("alert");
		expect(alert.textContent).toMatch(/载入失败/);
		expect(alert.textContent).toMatch(/缺少可还原的一掌经结果/);
		expect(centerText()).toBe(before);
		expect(screen.queryByText(/已载入事盘/)).toBeNull();
	});
});

describe("yizhangjing 事盘 · 空档案", () => {
	it("空状态提示仍允许保存，已有事盘后可选择并载入", async () => {
		const { repo } = setup();
		render(<YiZhangJingPanel chart={chartOf()} repository={repo} />);
		const archive = within(screen.getByRole("region", { name: "一掌经事盘存档" }));
		expect(await archive.findByText("暂无已存事盘")).toBeVisible();
		expect(archive.queryByRole("button", { name: "载入事盘" })).toBeNull();
		const save = archive.getByRole("button", { name: "存为事盘" });
		expect(save).toBeEnabled();
		fireEvent.click(save);
		expect(await archive.findByRole("combobox", { name: "已存事盘" })).toHaveTextContent("一掌经事盘");
		expect(archive.getByRole("button", { name: "载入事盘" })).toBeEnabled();
	});
});
