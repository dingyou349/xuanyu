// Stage, canvas, anti-collision labels, top/bottom HUDs, and drawers for PlanetariumBabylon.

import React, { type ChangeEvent, type MutableRefObject } from "react";
import type { DateTime } from "../dateTime";
import type { GeoLocationRecord } from "../geoCoordModal";
import { localSiderealDeg, meanObliquityDeg } from "../planetariumProjection";
import type { PlanetariumPreset } from "../planetariumConstants";
import { formatDeg, observerFromFields } from "../planetariumMath";
import { formatRa } from "../planetariumFormatters";
import type {
	AstroEventItem,
	CelestialItem,
	PlanetariumDrawerKind,
	PlanetariumLayerKey,
	PlanetariumViewMode,
	SearchSuggestion,
} from "../planetariumTypes";
import { TELEMETRY_DEFAULT, type BabylonHost } from "./babylonConstants";
import { PlanetariumHudTop } from "./PlanetariumHudTop";
import { PlanetariumHudBottom } from "./PlanetariumHudBottom";
import { PlanetariumAntiCollisionLabels } from "./PlanetariumAntiCollisionLabels";
import { PlanetariumTelemetryDrawer } from "./PlanetariumTelemetryDrawer";
import { PlanetariumLayersDrawer } from "./PlanetariumLayersDrawer";
import { PlanetariumGuidedTourBar } from "./PlanetariumGuidedTourBar";

export interface BabylonStageHost extends BabylonHost {
	changeViewMode(viewMode: PlanetariumViewMode): void;
	changeObserverGeo(rec: GeoLocationRecord | null | undefined): void;
	clearObserverOverride(): void;
	setSearchQuery(e: string | ChangeEvent<HTMLInputElement>): void;
	searchTarget(): void;
	toggleDrawer(drawer: Exclude<PlanetariumDrawerKind, null>): void;
	toggleTelemetryVisible(): void;
	applyObservatoryPreset(preset: PlanetariumPreset | null | undefined): void;
	changeMagLimit(e: number | ChangeEvent<HTMLInputElement>): void;
	toggleLayer(key: PlanetariumLayerKey): void;
	applyPreset(): void;
	resetLayers(): void;
	toggleGroup(id: string): void;
	changeObserverTime(res: { value?: DateTime | null; confirmed?: boolean } | null | undefined): void;
	stepTime(amount: number, unit: "d" | "h"): void;
	scrubDayMinutes(nextMinutes: number): void;
	jumpToJd(targetJd: number | undefined): void;
	jumpNow(): void;
	getAstronomicalEvents(): AstroEventItem[];
	jdToClock(jd: number | null | undefined): string;
	focusSelectedTarget(): void;
	toggleTargetTracking(): void;
	askAboutSelected(): void;
	selectProjectedBody(body: CelestialItem | null | undefined): void;
}

export interface PlanetariumBabylonStageViewProps {
	host: BabylonStageHost;
	sheetDragRef: MutableRefObject<{ y: number; detent: number } | null>;
}

export function PlanetariumBabylonStageView({
	host,
	sheetDragRef,
}: PlanetariumBabylonStageViewProps) {
	const { metrics, data, telemetry, activeDrawer } = host.state;
	const sky = data?.sky || {};
	const readoutDensity = !sky.mode || sky.mode === "day" || sky.mode === "civilTwilight" ? "dense" : "standard";
	const effectiveFields = host.getEffectiveFields();
	const observerName = host.state.observerOverride
		? host.state.observerOverride.label
		: data?.observer?.locationName || (effectiveFields.pos?.value ? String(effectiveFields.pos.value) : "") || "北京";
	const rawGpsLon = effectiveFields.gpsLon?.value;
	const rawGpsLat = effectiveFields.gpsLat?.value;
	const observerGpsLon = typeof rawGpsLon === "number" ? rawGpsLon : rawGpsLon != null ? Number(rawGpsLon) : undefined;
	const observerGpsLat = typeof rawGpsLat === "number" ? rawGpsLat : rawGpsLat != null ? Number(rawGpsLat) : undefined;
	const sceneJd = host.state.time.jdn || host.state.time.calcJdn();
	const sceneObs = observerFromFields(effectiveFields, data);
	const sceneLst = formatRa(localSiderealDeg(sceneJd, sceneObs.lon));
	const sceneEps = formatDeg(meanObliquityDeg(sceneJd));
	const suggestions: SearchSuggestion[] = host.state.searchFocused ? host.getSearchSuggestions() : [];
	const minutesOfDay = ((host.state.time.hour || 0) * 60 + (host.state.time.minute || 0)) % 1440;
	const astroEvents = host.getAstronomicalEvents();
	const compassTelemetry = telemetry || TELEMETRY_DEFAULT;

	return (
		<div
			ref={host._pageRef}
			className={`xuanyu-planetarium-page ${activeDrawer ? "has-drawer" : ""} ${host.state.immersive ? "is-immersive" : ""} ${host.state.fullscreen ? "is-fullscreen" : ""}`}
		>
			<main ref={host._stageRef} className="planetarium-stage">
				<canvas
					ref={host.canvasRef}
					className="planetarium-canvas"
					tabIndex={0}
					role="application"
					aria-label="三维天球画布，画面中的天体与方位列在天象遥测「天体清单」；方向键旋转视角，加减号缩放，R 回正，H 沉浸，空格播放或暂停"
				/>
				<div className="sr-only" role="status" aria-live="polite">
					{`${host.state.viewMode === "orbit" ? "天球外观" : "地表观测"} · 方位 ${Math.round(compassTelemetry.azimuthDeg ?? 0)}° 仰角 ${Math.round(compassTelemetry.altitudeDeg ?? 0)}° · ${host.state.speed === 0 ? "已暂停" : `播放 ${host.state.speed}x`}${host.state.selected?.name ? ` · 已选 ${host.state.selected.name}` : ""}`}
				</div>
				<PlanetariumAntiCollisionLabels
					telemetry={telemetry}
					selected={host.state.selected}
					onSelectBody={(b) => host.selectProjectedBody(b)}
					onFlyToBody={(b) => host.renderer?.flyTo(b)}
				/>
				<div className="planetarium-hud-overlay">
					<PlanetariumHudTop
						viewSwitch={host.props.viewSwitch}
						viewMode={host.state.viewMode}
						onChangeViewMode={host.changeViewMode}
						observerName={observerName}
						observerGpsLat={Number.isFinite(observerGpsLat) ? observerGpsLat : undefined}
						observerGpsLon={Number.isFinite(observerGpsLon) ? observerGpsLon : undefined}
						observerOverride={host.state.observerOverride}
						onChangeObserverGeo={host.changeObserverGeo}
						onClearObserverOverride={host.clearObserverOverride}
						compassTelemetry={compassTelemetry}
						searchInputRef={host._searchInputRef}
						searchQuery={host.state.searchQuery}
						searchMessage={host.state.searchMessage}
						searchHighlightIdx={host.state.searchHighlightIdx}
						suggestions={suggestions}
						onSearchQueryChange={host.setSearchQuery}
						onSearchFocus={() => host.setState({ searchFocused: true })}
						onSearchBlur={() => {
							setTimeout(() => {
								if (!host._isUnmounted) host.setState({ searchFocused: false });
							}, 160);
						}}
						onSearchHighlightChange={(updater) => host.setState((prev) => ({ searchHighlightIdx: updater(prev.searchHighlightIdx) }))}
						onSearchDismiss={() => host.setState({ searchFocused: false, searchHighlightIdx: -1 })}
						onSearchSubmit={host.searchTarget}
						onSelectSearchResult={(item) => host.selectSearchResult(item)}
						activeDrawer={activeDrawer}
						onToggleDrawer={host.toggleDrawer}
						measureMode={host.state.measureMode}
						onToggleMeasureMode={host.toggleMeasureMode}
						onZoomBy={(factor) => host.renderer?.zoomBy(factor)}
						onResetView={() => host.renderer?.resetView()}
						immersive={host.state.immersive}
						onToggleImmersive={host.toggleImmersive}
						fullscreen={host.state.fullscreen}
						onToggleFullscreen={host.toggleFullscreen}
						telemetryVisible={host.state.telemetryVisible}
						metrics={metrics}
					/>
					<div className="planetarium-hud-middle">
						<PlanetariumGuidedTourBar
							data={data}
							fields={effectiveFields}
							selectedName={host.state.selected?.displayName || host.state.selected?.name}
							onSelectTarget={(target) => {
								host.selectProjectedBody(target.body);
								if (host.renderer) {
									host.renderer.flyTo(target.body, { lock: false });
								} else {
									host.focusSelectedTarget();
								}
							}}
							onAskAboutSelected={host.askAboutSelected}
						/>
						{activeDrawer === "telemetry" ? (
							<PlanetariumTelemetryDrawer
								sheetDetent={host.state.sheetDetent}
								onChangeDetent={(sheetDetent) => host.setState({ sheetDetent })}
								onClose={() => host.setState({ activeDrawer: null })}
								dragStartRef={sheetDragRef}
								data={data}
								metrics={metrics}
								time={host.state.time}
								effectiveFields={effectiveFields}
								observerOverride={host.state.observerOverride}
								selected={host.state.selected}
								trackingLocked={host.state.trackingLocked}
								measureMode={host.state.measureMode}
								measureInfo={host.state.measureInfo}
								skyReadout={host.state.skyReadout}
								refractionActive={host.refractionActiveState()}
								jdToClock={(jd) => host.jdToClock(jd)}
								onFocusSelected={host.focusSelectedTarget}
								onToggleTracking={host.toggleTargetTracking}
								onAskAboutSelected={host.askAboutSelected}
								onSelectBody={(body) => {
									host.selectProjectedBody(body);
									host.renderer?.flyTo(body, { lock: false });
								}}
							/>
						) : null}
						{activeDrawer === "layers" ? (
							<PlanetariumLayersDrawer
								sheetDetent={host.state.sheetDetent}
								onChangeDetent={(sheetDetent) => host.setState({ sheetDetent })}
								onClose={() => host.setState({ activeDrawer: null })}
								dragStartRef={sheetDragRef}
								activePresetId={host.state.activePresetId}
								onApplyObservatoryPreset={host.applyObservatoryPreset}
								magLimit={host.state.magLimit}
								onChangeMagLimit={host.changeMagLimit}
								layers={host.state.layers}
								onToggleLayer={host.toggleLayer}
								onApplyProfessionalPreset={() => host.applyPreset()}
								onResetLayers={() => host.resetLayers()}
								collapsedGroups={host.state.collapsedGroups}
								onToggleGroup={(id) => host.toggleGroup(id)}
								speed={host.state.speed}
								onChangeSpeed={host.changeSpeed}
								telemetryVisible={host.state.telemetryVisible}
								onToggleTelemetryVisible={host.toggleTelemetryVisible}
								metrics={metrics}
								data={data}
								perfLog={host.state.perfLog}
							/>
						) : null}
					</div>
					<PlanetariumHudBottom
						readoutDensity={readoutDensity}
						sceneJd={sceneJd}
						sceneLst={sceneLst}
						sceneEps={sceneEps}
						syncing={host.state.syncing}
						syncLabel={host.state.syncLabel}
						error={host.state.error}
						time={host.state.time}
						speed={host.state.speed}
						minutesOfDay={minutesOfDay}
						astroEvents={astroEvents}
						onTimeChange={(time, confirmed) => host.changeObserverTime({ value: time, confirmed })}
						onStepTime={host.stepTime}
						onChangeSpeed={host.changeSpeed}
						onScrubDayMinutes={host.scrubDayMinutes}
						onJumpToJd={host.jumpToJd}
						onJumpNow={host.jumpNow}
					/>
				</div>
			</main>
		</div>
	);
}
