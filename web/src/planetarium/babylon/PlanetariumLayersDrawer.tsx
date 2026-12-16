import React from "react";
import { Button as ShadcnButton } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import {
	LAYER_GROUPS,
	PLANETARIUM_PRESETS,
	STAR_MAG_LIMIT_MAX,
	STAR_MAG_LIMIT_MIN,
	type PlanetariumPreset,
} from "../planetariumConstants";
import type {
	PerfLogRow,
	PlanetariumLayerKey,
	PlanetariumLayersMap,
	PlanetariumMetrics,
	PlanetariumSceneData,
} from "../planetariumTypes";
import { PLAYBACK_SPEEDS, SKY_MODE_CN } from "./babylonConstants";
import { PlanetariumSheetHeader } from "./PlanetariumTelemetryDrawer";

export interface PlanetariumLayersDrawerProps {
	sheetDetent: number;
	onChangeDetent: (detent: number) => void;
	onClose: () => void;
	dragStartRef: { current: { y: number; detent: number } | null };
	activePresetId: string;
	onApplyObservatoryPreset: (preset: PlanetariumPreset) => void;
	magLimit: number;
	onChangeMagLimit: (val: number) => void;
	layers: PlanetariumLayersMap;
	onToggleLayer: (key: PlanetariumLayerKey) => void;
	onApplyProfessionalPreset: () => void;
	onResetLayers: () => void;
	collapsedGroups: Set<string>;
	onToggleGroup: (id: string) => void;
	speed: number;
	onChangeSpeed: (speed: number) => void;
	telemetryVisible: boolean;
	onToggleTelemetryVisible: () => void;
	metrics: PlanetariumMetrics;
	data: PlanetariumSceneData | null;
	perfLog: PerfLogRow[];
}

export function PlanetariumLayersDrawer(props: PlanetariumLayersDrawerProps): React.ReactElement {
	const {
		sheetDetent,
		onChangeDetent,
		onClose,
		dragStartRef,
		activePresetId,
		onApplyObservatoryPreset,
		magLimit,
		onChangeMagLimit,
		layers,
		onToggleLayer,
		onApplyProfessionalPreset,
		onResetLayers,
		collapsedGroups,
		onToggleGroup,
		speed,
		onChangeSpeed,
		telemetryVisible,
		onToggleTelemetryVisible,
		metrics,
		data,
		perfLog,
	} = props;
	const sky = data?.sky || {};

	return (
		<aside className={`planetarium-drawer planetarium-layers-drawer detent-${sheetDetent}`} role="region" aria-label="图层与观星设置">
			<PlanetariumSheetHeader title="图层与设置" sheetDetent={sheetDetent} onChangeDetent={onChangeDetent} onClose={onClose} dragStartRef={dragStartRef} />
			<div className="planetarium-drawer-body">
				<div className="planetarium-section">
					<div className="planetarium-section-title">观星场景预设</div>
					<div className="planetarium-presets-grid">
						{PLANETARIUM_PRESETS.map((preset) => (
							<ShadcnButton
								variant="outline"
								size="sm"
								key={preset.id}
								type="button"
								className={`planetarium-preset-card ${activePresetId === preset.id ? "is-on" : ""}`}
								aria-pressed={activePresetId === preset.id}
								onClick={() => onApplyObservatoryPreset(preset)}
							>
								<strong>{preset.label}</strong>
								<small>{preset.description}</small>
							</ShadcnButton>
						))}
					</div>
				</div>
				<div className="planetarium-section">
					<div className="planetarium-section-title">星等与显示</div>
					<div className="planetarium-mag-filter">
						<div className="planetarium-mag-head">
							<span>星等上限</span>
							<b>{Number(magLimit).toFixed(1)}</b>
						</div>
						<Slider
							className="planetarium-mag-slider"
							min={STAR_MAG_LIMIT_MIN}
							max={STAR_MAG_LIMIT_MAX}
							step={0.1}
							value={magLimit}
							onValueChange={(val) => onChangeMagLimit(Array.isArray(val) ? val[0] : val)}
							disabled={!layers.stars}
							title={layers.stars ? undefined : "恒星层未开:开启恒星后生效"}
							thumbLabel="星等上限"
							thumbValueText={`${Number(magLimit).toFixed(1)} 等`}
							data-mag-limit-disabled={layers.stars ? "0" : "1"}
						/>
						<div className="planetarium-mag-scale">
							<span>亮 {STAR_MAG_LIMIT_MIN.toFixed(1)}</span>
							<span>暗 {STAR_MAG_LIMIT_MAX.toFixed(1)}</span>
						</div>
						{!layers.stars ? (
							<div className="planetarium-hint" data-mag-limit-hint="1">
								恒星层未开,星等上限暂不生效 ·{" "}
								<ShadcnButton variant="link" size="xs" type="button" className="planetarium-inline-link" onClick={() => onToggleLayer("stars")}>
									开启恒星
								</ShadcnButton>
							</div>
						) : null}
						{data?.meta?.ephemerisNotice ? (
							<div className="planetarium-hint" data-ephemeris-notice="1">{data.meta.ephemerisNotice}</div>
						) : null}
						{data?.meta?.starCatalogError ? (
							<div className="planetarium-hint" data-star-catalog-error="1">BSC5 星表加载失败：{data.meta.starCatalogError}</div>
						) : null}
					</div>
				</div>
				<div className="planetarium-section">
					<div className="planetarium-section-title planetarium-layer-head">
						<span>天球图层</span>
						<span className="planetarium-layer-actions">
							<ShadcnButton variant="outline" size="xs" type="button" onClick={onApplyProfessionalPreset}>对标专业星图</ShadcnButton>
							<ShadcnButton variant="ghost" size="xs" type="button" onClick={onResetLayers}>重置</ShadcnButton>
						</span>
					</div>
					{LAYER_GROUPS.map((g) => {
						const collapsed = collapsedGroups.has(g.id);
						const legendMap = g.legend as Record<string, string> | undefined;
						return (
							<div key={g.id} className={`planetarium-subgroup ${collapsed ? "is-collapsed" : ""}`}>
								<ShadcnButton variant="ghost" size="xs" type="button" className="planetarium-subgroup-header" onClick={() => onToggleGroup(g.id)} aria-expanded={!collapsed}>
									<span>{g.title}</span>
									<span className="chevron" aria-hidden="true">▾</span>
								</ShadcnButton>
								<div className="planetarium-layer-grid">
									{g.chips.map(([k, label]) => {
										const layerKey = k as PlanetariumLayerKey;
										const legendDot = legendMap ? legendMap[k] : undefined;
										return (
											<ShadcnButton
												variant="ghost"
												size="xs"
												key={k}
												type="button"
												className={`planetarium-chip ${layers[layerKey] ? "is-on" : ""} ${legendDot ? "has-legend" : ""}`}
												aria-pressed={Boolean(layers[layerKey])}
												onClick={() => onToggleLayer(layerKey)}
											>
												{legendDot ? <span className={`planetarium-legend-dot ${legendDot}`} /> : null}
												{label}
											</ShadcnButton>
										);
									})}
								</div>
							</div>
						);
					})}
				</div>
				<div className="planetarium-section">
					<div className="planetarium-section-title">高阶推演倍率</div>
					{PLAYBACK_SPEEDS.map((row, index) => (
						<div key={index} className={`planetarium-speed-grid${index ? " planetarium-speed-grid-rev" : ""}`}>
							{row.map(([spd, lbl]) => (
								<ShadcnButton
									variant="outline"
									size="xs"
									key={spd}
									type="button"
									className={speed === spd ? "is-active" : ""}
									aria-pressed={speed === spd}
									onClick={() => onChangeSpeed(spd)}
								>
									{lbl}
								</ShadcnButton>
							))}
						</div>
					))}
				</div>
				<details className="planetarium-section planetarium-dev-section">
					<summary className="cursor-pointer select-none text-xs text-xy-text-muted">调试设置</summary>
					<div className="mt-2">
						<ShadcnButton variant="ghost" size="sm" type="button" className={`planetarium-dev-toggle ${telemetryVisible ? "is-on" : ""}`} aria-pressed={telemetryVisible} onClick={onToggleTelemetryVisible}>
							<span>开发者遥测</span>
							<em>{telemetryVisible ? "已开启" : "已收纳"}</em>
						</ShadcnButton>
						{telemetryVisible ? (
							<div className="planetarium-dev-panel">
								<div className="planetarium-metrics">
									<div><span>FPS / 网格</span><strong>{metrics.fps} fps · {metrics.meshes}</strong></div>
									<div><span>载入 / 数据 / 渲染</span><strong>{metrics.loadMs} / {metrics.apiMs} / {metrics.renderMs} ms</strong></div>
									<div><span>天空模式</span><strong>{(sky.mode && SKY_MODE_CN[sky.mode]) || sky.mode || "--"}</strong></div>
								</div>
								<div className="planetarium-perf-log">
									{(perfLog || []).map((item, idx) => (
										<div key={`${item.event}-${idx}`}>
											<span>{item.event}</span>
											<strong>{item.totalMs || item.apiMs || item.renderMs || 0} ms</strong>
										</div>
									))}
								</div>
							</div>
						) : null}
					</div>
				</details>
			</div>
		</aside>
	);
}
