import { Button as ShadcnButton } from "@/components/ui/button";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import {
	buildYizhangjingSnapshotText,
	type YiZhangJingModel, type YiZhangJingOpts,
} from "../../platform/yizhangjing";
import { invalidateTechniqueSnapshot, saveTechniqueSnapshot } from "../../ai/techniqueSnapshots";
import { sourceSignature } from "../../ai/sourceIdentity";
import { SidebarSection } from "../../components/shared";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../../components/ui/tabs";
import { ResponsiveWorkbench } from "../../components/workbench/ResponsiveWorkbench";
import { TechniqueQuickFunctions } from "../../components/workbench/TechniqueQuickFunctions";
import { DualPersonaStudioFrame } from "../../components/workbench/DualPersonaStudioFrame";
import { StudioPlainInsightDeck } from "../../components/workbench/StudioPlainInsightDeck";
import { buildYizhangjingPlainModel } from "../mingother/mingOtherPlainInsights";
import type { ArchiveRepository } from "../../archive/repository";
import { TimePlaceControls, parseCoordinateDegrees, type TimePlaceValue } from "../../components/time/TimePlaceControls";
import { chartZoneCurrentCivil } from "../shared/civilTime";
import { parseDateParts } from "../../platform/qimen/dateStrSafe.js";
import { YiZhangJingCaseArchive } from "./YiZhangJingCaseArchive";
import {
	YiZhangJingSettings, readYiZhangJingSettings, saveYiZhangJingSettings, yiZhangJingOptions,
} from "./YiZhangJingSettings";
import {
	buildYiZhangJingCase, genderBit, resolveYiZhangJingInputs, yizhangjingSaveBlocker,
	type YiZhangJingCaseSnapshot,
} from "./yizhangjingCase";
import { calculateYiZhangJingModel, yiZhangJingPeriodAt } from "./yizhangjingCalculation";
import { renderYiZhangJingRenshiTab } from "./yizhangjingPalaceDetail";
import { renderYiZhangJingCenterBody } from "./YiZhangJingBoard";
import {
	YzjEmpty, renderYiZhangJingDuanfa, renderYiZhangJingGeju, renderYiZhangJingOverview,
} from "./YiZhangJingCoreTabs";
import {
	renderYiZhangJingDayun, renderYiZhangJingLore, renderYiZhangJingShensha, renderYiZhangJingSiZhuLore,
} from "./YiZhangJingFortuneLoreTabs";
import type { YiZhangJingChartInput } from "./yizhangjingTypes";
import "./yizhangjing-chart.css";
import "./yizhangjing-inspector.css";

export interface YiZhangJingPanelProps {
	/** 已排命盘：接受 `{ bazi: { nongli, fourColumns, gender } }` / `{ result: { bazi } }` / 直接 bazi 对象。 */
	chart?: YiZhangJingChartInput;
	/** 出生日期 `YYYY-MM-DD`。 */
	dateStr?: string;
	/** 出生时间 `HH:mm:ss`。 */
	timeStr?: string;
	/** 性别：1/0 或 男/女/Male/Female（缺省 1=男）。 */
	gender?: unknown;
	/** 经度（缺省 120＝东八区标准经线；timeAlg=0 时按真太阳时校正）。 */
	lon?: number | string;
	/** 时法：0=真太阳时 / 1=直接时间（缺省） / 3=平太阳时。 */
	timeAlg?: number | string;
	/** 时区（如 `+09:00`；缺省空＝+08:00）。 */
	zone?: string;
	/** 日界：1=23 点算第二天（缺省） / 0=24 点算第二天。 */
	after23NewDay?: number | string;
	/** 晚子时时干：1=次日日干起子时（缺省） / 0=当日日干起。 */
	lateZiHourUseNextDay?: number | string;
	/** 排盘/显示层选项（逐年法/星名系统/品级分类/神煞合参…）。 */
	opts?: YiZhangJingOpts;
	/** 测试注入本地档案库；生产缺省用全局 archiveRepository。 */
	repository?: ArchiveRepository;
	/** 工作台宿主注入：确定时地后回传新输入，由宿主重排本盘。 */
	onRecalculate?: (updated?: Record<string, unknown>, updatedName?: string) => void;
	/** 设置变更（流派预设/星名系统/性别…）即时上抛，供宿主同步工作区选项。 */
	onWorkspaceOptionsChange?: (options: Record<string, string | number | boolean>) => void;
	/** 宿主正在重算（起盘中）。 */
	calculating?: boolean;
	/** 观象打开运限时，所查看运限的日期。 */
	referenceDate?: string;
}

/** 从已排命盘回读时地（与六爻/测天工作台同一坐标系）。 */
function placeFromChart(chart: YiZhangJingChartInput | undefined): TimePlaceValue {
	const p = chart?.params || {};
	return {
		date: String(p.date || ""),
		time: String(p.time || ""),
		zone: String(p.zone || ""),
		latitude: parseCoordinateDegrees(p.latitude ?? p.lat, "latitude"),
		longitude: parseCoordinateDegrees(p.longitude ?? p.lon, "longitude"),
		cityName: String(p.cityName || p.place || ""),
	};
}

export function YiZhangJingPanel(props: YiZhangJingPanelProps) {
	const {
		chart, dateStr, timeStr, gender, lon, timeAlg, zone,
		after23NewDay, lateZiHourUseNextDay, opts, repository,
		onRecalculate, onWorkspaceOptionsChange, calculating = false, referenceDate,
	} = props;
	const [tab, setTab] = useState(referenceDate ? "dayun" : "overview");
	const [selectedPalaceIdx, setSelectedPalaceIdx] = useState<number | null>(null);
	const [quickDetailsOpen, setQuickDetailsOpen] = useState(false);
	const [zoomed, setZoomed] = useState(false);
	const [flowYearIdx, setFlowYearIdx] = useState<number | null>(null);
	const handleSelectPalace = (idx: number) => {
		setSelectedPalaceIdx((prev) => {
			const next = prev === idx ? null : idx;
			if (next !== null) setTab("renshi");
			return next;
		});
	};
	const [restoredState, setRestoredState] = useState<{ source: YiZhangJingChartInput | undefined; snapshot: YiZhangJingCaseSnapshot } | null>(null);
	const restored = restoredState && restoredState.source === chart ? restoredState.snapshot : null;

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
		const latitude = parseCoordinateDegrees(place.latitude, "latitude");
		const longitude = parseCoordinateDegrees(place.longitude, "longitude");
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

	const computedModel = useMemo(() => calculateYiZhangJingModel(inputs, chart, Boolean(onRecalculate)),
		[chart, inputs, onRecalculate]);

	const model: YiZhangJingModel | null = restored ? restored.model : computedModel;
	const period = useMemo(() => model && !restored && inputs.date && referenceDate
		? yiZhangJingPeriodAt(model, inputs.date, referenceDate) : null, [model, restored, inputs.date, referenceDate]);
	const presetLabel = restored
		? (typeof restored.opts?.yizhangjingPresetName === "string"
			? restored.opts.yizhangjingPresetName
			: typeof restored.opts?.yizhangjingPreset === "string"
				? yiZhangJingOptions(readYiZhangJingSettings(restored.opts)).yizhangjingPresetName
				: "")
		: onRecalculate
			? yiZhangJingOptions(workspace.settings).yizhangjingPresetName
			: "";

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

	const missingMsg = "请先填写出生日期与时间，或选择已有命盘后再排盘。";

	let auxBody: ReactNode = null;
	if (model) {
		switch (active) {
			case "overview": auxBody = renderYiZhangJingOverview(model); break;
			case "geju": auxBody = renderYiZhangJingGeju(model); break;
			case "renshi": auxBody = renderYiZhangJingRenshiTab(model, selectedPalaceIdx, () => setSelectedPalaceIdx(null)); break;
			case "dayun": auxBody = renderYiZhangJingDayun(model, flowYearIdx ?? period?.yearIndex ?? model.chart.fourIdx.year,
				setFlowYearIdx, period, referenceDate); break;
			case "shensha": auxBody = renderYiZhangJingShensha(model); break;
			case "duanfa": auxBody = renderYiZhangJingDuanfa(model); break;
			case "lore": auxBody = renderYiZhangJingLore(model); break;
			case "sizhu": auxBody = renderYiZhangJingSiZhuLore(model); break;
			default: auxBody = renderYiZhangJingOverview(model);
		}
	} else {
		auxBody = <YzjEmpty message={missingMsg} />;
	}

	const settingsPanel = (
		<aside data-workbench-settings="" className="yizhangjing-sidebar xy-workbench-side" aria-label="一掌经设置">
			{restored ? <p role="status">当前显示已载入的档案结果；返回当前盘后可编辑以下设置。</p> : null}
			<SidebarSection title="时间与地点" storageKey="yizhangjing.time">
				<fieldset disabled={!!restored} className="yizhangjing-time-fieldset">
					<TimePlaceControls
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
			</SidebarSection>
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

	const center = model ? renderYiZhangJingCenterBody(model, presetLabel, zoomed, onRecalculate ? setZoomed : undefined, selectedPalaceIdx, handleSelectPalace) : (
		<div data-testid="yizhangjing-center" className="box-border grid min-w-0 max-w-full flex-[1_1_460px] content-start gap-2.5">
			<YzjEmpty message={missingMsg} />
		</div>
	);

	const details = (
		<div ref={detailsRef} className="yizhangjing-details xy-workbench-side" data-workbench-inspector="pane" data-testid="yizhangjing-aux">
			<Tabs unstyled className="min-w-0" value={active} onValueChange={(value) => { if (typeof value === "string") setTab(value); }}>
				<div className="yizhangjing-info-nav">
					<TabsList variant="line" fill activateOnFocus aria-label="一掌经信息" className="yizhangjing-info-tabs">
						{TAB_DEFS.map((t) => (
							<TabsTrigger key={t.key} value={t.key} data-testid={`yizhangjing-tab-${t.key}`} data-tab-key={t.key}>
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
		<div data-testid="yizhangjing-panel" className="box-border flex w-full max-w-full flex-wrap items-start gap-3.5 text-[12.5px]">
			{archive}
			{center}
			{details}
		</div>
	);

	const yzjPlainModel = useMemo(
		() => buildYizhangjingPlainModel({ model, presetLabel }),
		[model, presetLabel],
	);
	const yzjSummary = () => (model ? buildYizhangjingSnapshotText(model) : undefined);

	const quickFunctions = <TechniqueQuickFunctions kind="yizhangjing" label="一掌经" ai={false} actions={[
		{ label: "起盘", onClick: () => applyPlace(), disabled: !!restored || calculating || !onRecalculate },
		...TAB_DEFS.map(item => ({ label: item.label, active: active === item.key, mobileOnly: true, onClick: () => { setTab(item.key); setQuickDetailsOpen(true); } })),
	]} />;
	if (!onRecalculate) return <div>{quickFunctions}{desktopPanel}</div>;

	return (
		<DualPersonaStudioFrame
			studio="mingother"
			title="达摩一掌经"
			testId="yizhangjing-dual-studio"
			guideSummary={yzjPlainModel.guideLine}
			commandCenter={
				<span className="xy-telemetry-num text-xs text-xy-text-secondary">
					{model ? model.chart.pillars.map(({ star }) => star).join(" · ") : presetLabel}
				</span>
			}
			getSummaryText={yzjSummary}
			aiPrompt={yzjPlainModel.aiPrompts[0]?.prompt}
			plainDeck={({ setViewMode }) => (
				<StudioPlainInsightDeck model={yzjPlainModel} onSwitchToPro={() => setViewMode("pro")} testId="yizhangjing-plain-deck" />
			)}
		>{quickFunctions}<ResponsiveWorkbench
			detailsOpen={quickDetailsOpen} onDetailsOpenChange={setQuickDetailsOpen}
			title="一掌经"
			className="yizhangjing-workspace"
			overlayClassName="yizhangjing-mobile-overlay"
			desktopColumns="standard"
			desktopFill
			settings={settingsPanel}
			stage={<div className="yizhangjing-chart-stage" data-testid="yizhangjing-panel">{center}</div>}
			details={details}
		/></DualPersonaStudioFrame>
	);
}
