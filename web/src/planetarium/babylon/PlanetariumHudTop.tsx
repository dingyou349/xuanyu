import React, { type ChangeEvent, type KeyboardEvent, type ReactNode, type RefObject } from "react";
import { Button as ShadcnButton } from "@/components/ui/button";
import { Input as ShadcnInput } from "@/components/ui/input";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { ObservatoryCompassBar } from "../../components/observatory/ObservatoryCompassBar";
import GeoCoordModal, { type GeoLocationRecord } from "../geoCoordModal";
import { XQIcon } from "../planetariumHelpers";
import type {
	ObserverOverride,
	PlanetariumDrawerKind,
	PlanetariumMetrics,
	PlanetariumTelemetry,
	PlanetariumViewMode,
	SearchSuggestion,
} from "../planetariumTypes";

export interface PlanetariumHudTopProps {
	viewSwitch?: ReactNode;
	viewMode: PlanetariumViewMode;
	onChangeViewMode: (mode: PlanetariumViewMode) => void;
	observerName: string;
	observerGpsLat?: number;
	observerGpsLon?: number;
	observerOverride: ObserverOverride | null;
	onChangeObserverGeo: (rec: GeoLocationRecord) => void;
	onClearObserverOverride: () => void;
	compassTelemetry: PlanetariumTelemetry;
	searchInputRef: RefObject<HTMLInputElement | null>;
	searchQuery: string;
	searchMessage: string;
	searchHighlightIdx: number;
	suggestions: SearchSuggestion[];
	onSearchQueryChange: (e: ChangeEvent<HTMLInputElement>) => void;
	onSearchFocus: () => void;
	onSearchBlur: () => void;
	onSearchHighlightChange: (updater: (prev: number) => number) => void;
	onSearchDismiss: () => void;
	onSearchSubmit: () => void;
	onSelectSearchResult: (item: SearchSuggestion) => void;
	activeDrawer: PlanetariumDrawerKind;
	onToggleDrawer: (drawer: Exclude<PlanetariumDrawerKind, null>) => void;
	measureMode: boolean;
	onToggleMeasureMode: () => void;
	onZoomBy: (factor: number) => void;
	onResetView: () => void;
	immersive: boolean;
	onToggleImmersive: () => void;
	fullscreen: boolean;
	onToggleFullscreen: () => void;
	telemetryVisible: boolean;
	metrics: PlanetariumMetrics;
}

const VIEW_MODES: ReadonlyArray<readonly [PlanetariumViewMode, string]> = [
	["ground", "地表观测"],
	["orbit", "天球外观"],
];

export function PlanetariumHudTop(props: PlanetariumHudTopProps): React.ReactElement {
	const {
		viewSwitch,
		viewMode,
		onChangeViewMode,
		observerName,
		observerGpsLat,
		observerGpsLon,
		observerOverride,
		onChangeObserverGeo,
		onClearObserverOverride,
		compassTelemetry,
		searchInputRef,
		searchQuery,
		searchMessage,
		searchHighlightIdx,
		suggestions,
		onSearchQueryChange,
		onSearchFocus,
		onSearchBlur,
		onSearchHighlightChange,
		onSearchDismiss,
		onSearchSubmit,
		onSelectSearchResult,
		activeDrawer,
		onToggleDrawer,
		measureMode,
		onToggleMeasureMode,
		onZoomBy,
		onResetView,
		immersive,
		onToggleImmersive,
		fullscreen,
		onToggleFullscreen,
		telemetryVisible,
		metrics,
	} = props;

	const handleSearchKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
		if (e.key === "ArrowDown" && suggestions.length) {
			e.preventDefault();
			onSearchHighlightChange((prev) => (prev + 1) % suggestions.length);
		} else if (e.key === "ArrowUp" && suggestions.length) {
			e.preventDefault();
			onSearchHighlightChange((prev) => (prev <= 0 ? suggestions.length - 1 : prev - 1));
		} else if (e.key === "Enter") {
			e.preventDefault();
			onSearchSubmit();
		} else if (e.key === "Escape") {
			onSearchDismiss();
		}
	};

	return (
		<div className="planetarium-hud-top-stack">
			<div className="planetarium-hud-top">
				<div className="planetarium-hud-top-left">
					{viewSwitch || null}
					<RadioGroup<PlanetariumViewMode>
						className="planetarium-view-mode-pill xy-obs-glass-pill"
						data-canvas-glass="dense"
						aria-label="观察模式"
						value={viewMode}
						onValueChange={onChangeViewMode}
					>
						{VIEW_MODES.map(([mode, label]) => (
							<RadioGroupItem
								variant="segment"
								nativeButton
								render={<button type="button" />}
								key={mode}
								value={mode}
								className={`planetarium-hud-seg ${viewMode === mode ? "is-active" : ""}`}
								onClick={() => {
									if (viewMode === mode) onChangeViewMode(mode);
								}}
							>
								{label}
							</RadioGroupItem>
						))}
					</RadioGroup>
					<div className="xy-obs-glass-pill planetarium-location-pill" data-canvas-glass="dense">
						<GeoCoordModal onOk={onChangeObserverGeo} lat={observerGpsLat} lng={observerGpsLon}>
							<ShadcnButton variant="ghost" size="xs" type="button" className="planetarium-hud-btn" aria-label={`经纬度选择，当前 ${observerName}`}>
								{observerName}
							</ShadcnButton>
						</GeoCoordModal>
						{observerOverride ? (
							<ShadcnButton variant="ghost" size="xs" type="button" className="planetarium-hud-btn is-subtle" onClick={onClearObserverOverride}>
								回命盘地点
							</ShadcnButton>
						) : null}
					</div>
				</div>

				<div className="planetarium-hud-top-center">
					<ObservatoryCompassBar
						mode={viewMode === "orbit" ? "celestial" : "horizon"}
						azimuthDeg={compassTelemetry.azimuthDeg}
						altitudeDeg={compassTelemetry.altitudeDeg}
						eclipticLonDeg={compassTelemetry.eclipticLonDeg ?? undefined}
						fovDeg={compassTelemetry.fovDeg}
						zoomPercent={compassTelemetry.zoomPercent}
					/>
				</div>

				<div className="planetarium-hud-top-right">
					<div className="planetarium-float-search" data-canvas-glass="dense">
						<ShadcnInput
							ref={searchInputRef}
							className="planetarium-float-search-input"
							value={searchQuery}
							onChange={onSearchQueryChange}
							onFocus={onSearchFocus}
							onBlur={onSearchBlur}
							onKeyDown={handleSearchKeyDown}
							aria-label="搜索天体"
							aria-autocomplete="list"
							aria-expanded={suggestions.length > 0}
							placeholder="搜星体 · 星宿 · 北斗 (/)"
						/>
						<ShadcnButton variant="ghost" size="xs" type="button" className="planetarium-hud-btn" onClick={onSearchSubmit}>
							定位
						</ShadcnButton>
						{suggestions.length > 0 ? (
							<div className="planetarium-search-dropdown" data-canvas-glass="dense" role="listbox" aria-label="天体搜索建议">
								{suggestions.map((item, idx) => (
									<ShadcnButton
										variant="ghost"
										size="sm"
										key={item.id}
										type="button"
										role="option"
										aria-selected={searchHighlightIdx === idx}
										className={`planetarium-search-option ${searchHighlightIdx === idx ? "is-highlighted" : ""}`}
										onMouseDown={(ev) => {
											ev.preventDefault();
											onSelectSearchResult(item);
										}}
										onClick={() => onSelectSearchResult(item)}
									>
										<span className="planetarium-search-option-main">
											<strong>{item.label}</strong>
											<small>{item.sub}</small>
										</span>
										<em className="planetarium-search-option-tag">{item.tag}</em>
									</ShadcnButton>
								))}
							</div>
						) : null}
					</div>
					<div className="xy-obs-glass-pill planetarium-hud-actions" data-canvas-glass="dense">
						<ShadcnButton
							variant="ghost"
							size="xs"
							type="button"
							className={`planetarium-hud-btn ${activeDrawer === "layers" ? "is-on" : ""}`}
							aria-expanded={activeDrawer === "layers"}
							onClick={() => onToggleDrawer("layers")}
						>
							图层与设置
						</ShadcnButton>
						<ShadcnButton
							variant="ghost"
							size="xs"
							type="button"
							className={`planetarium-hud-btn ${activeDrawer === "telemetry" ? "is-on" : ""}`}
							aria-expanded={activeDrawer === "telemetry"}
							onClick={() => onToggleDrawer("telemetry")}
						>
							天象详情
						</ShadcnButton>
						<ShadcnButton
							variant="ghost"
							size="xs"
							type="button"
							className={`planetarium-hud-btn ${measureMode ? "is-on" : ""}`}
							aria-pressed={measureMode}
							onClick={onToggleMeasureMode}
						>
							{measureMode ? "角距测量·开" : "角距测量"}
						</ShadcnButton>
						<ShadcnButton variant="ghost" size="icon-xs" type="button" className="planetarium-hud-btn is-icon" aria-label="放大视角" title="放大" onClick={() => onZoomBy(1)}>
							+
						</ShadcnButton>
						<ShadcnButton variant="ghost" size="icon-xs" type="button" className="planetarium-hud-btn is-icon" aria-label="缩小视角" title="缩小" onClick={() => onZoomBy(-1)}>
							−
						</ShadcnButton>
						<ShadcnButton variant="ghost" size="xs" type="button" className="planetarium-hud-btn is-icon" aria-label="回正视角" title="回正 (R)" onClick={onResetView}>
							回正
						</ShadcnButton>
						<ShadcnButton
							variant="ghost"
							size="xs"
							type="button"
							className={`planetarium-hud-btn ${immersive ? "is-on" : ""}`}
							onClick={onToggleImmersive}
							aria-pressed={immersive}
							aria-label={immersive ? "退出沉浸" : "隐藏控制条进入沉浸模式"}
							title="沉浸模式 / 隐藏 HUD (H)"
						>
							沉浸
						</ShadcnButton>
						<ShadcnButton
							variant="ghost"
							size="xs"
							type="button"
							className={`planetarium-hud-btn ${fullscreen ? "is-on" : ""}`}
							onClick={onToggleFullscreen}
							aria-label={fullscreen ? "退出全屏" : "全屏查看"}
							title={fullscreen ? "退出全屏 (Esc)" : "全屏查看 (F)"}
						>
							{fullscreen ? "退出全屏" : "全屏"}
						</ShadcnButton>
					</div>
					{searchMessage ? (
						<div className="planetarium-search-toast" data-canvas-glass="dense" role="status">
							{searchMessage}
						</div>
					) : null}
				</div>
			</div>

			{immersive || telemetryVisible ? (
				<div className="planetarium-hud-subbar">
					{immersive ? (
						<ShadcnButton variant="outline" size="sm" type="button" className="planetarium-immersive-exit" data-canvas-glass="dense" onClick={onToggleImmersive} aria-label="退出沉浸">
							<XQIcon name="prev" />
							<span>退出沉浸</span>
						</ShadcnButton>
					) : (
						<span className="planetarium-hud-subbar-spacer" aria-hidden="true" />
					)}
					{telemetryVisible ? (
						<div className="planetarium-scene-readout planetarium-scene-readout-tr" data-canvas-glass="dense">
							<span>FPS<b>{metrics.fps}</b></span>
							<span>网格<b>{metrics.meshes}</b></span>
							<span>载入<b>{metrics.loadMs}ms</b></span>
							<span>数据<b>{metrics.apiMs}ms</b></span>
							<span>渲染<b>{metrics.renderMs}ms</b></span>
							<span>首次<b>{metrics.firstReadyMs}ms</b></span>
							<span>Babylon<b>{metrics.runtimeLoadMs}ms</b></span>
						</div>
					) : null}
				</div>
			) : null}
		</div>
	);
}
