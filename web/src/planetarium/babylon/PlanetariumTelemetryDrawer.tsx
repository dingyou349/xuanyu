import React from "react";
import { Button as ShadcnButton } from "@/components/ui/button";
import type { DateTime } from "../dateTime";
import {
	hourAngleDeg,
	localSiderealDeg,
	meanObliquityDeg,
	projectedEquatorialItem,
	riseTransitSet,
} from "../planetariumProjection";
import { formatDeg, observerFromFields } from "../planetariumMath";
import {
	bodyEnglishName,
	bodyName,
	catalogIdText,
	detailRowsForItem,
	formatHourAngle,
	formatRa,
	moonPhaseGlyph,
	northBasedAzimuth,
	valuePresent,
} from "../planetariumFormatters";
import type {
	CelestialItem,
	MeasureInfo,
	ObserverOverride,
	PlanetariumFields,
	PlanetariumMetrics,
	PlanetariumSceneData,
	SkyReadoutInfo,
} from "../planetariumTypes";
import { SKY_MODE_CN } from "./babylonConstants";

export interface SheetHeaderProps {
	title: string;
	sheetDetent: number;
	onChangeDetent: (detent: number) => void;
	onClose: () => void;
	dragStartRef: { current: { y: number; detent: number } | null };
}

export function PlanetariumSheetHeader({
	title,
	sheetDetent,
	onChangeDetent,
	onClose,
	dragStartRef,
}: SheetHeaderProps): React.ReactElement {
	const detentLabels = ["收起", "半屏", "全高"];
	return (
		<div className="planetarium-drawer-head">
			<div
				className="planetarium-sheet-handle"
				onPointerDown={(e) => {
					dragStartRef.current = { y: e.clientY, detent: sheetDetent };
				}}
				onPointerUp={(e) => {
					if (!dragStartRef.current) return;
					const dy = e.clientY - dragStartRef.current.y;
					const startDetent = dragStartRef.current.detent;
					dragStartRef.current = null;
					if (dy < -36) {
						onChangeDetent(Math.min(2, startDetent + 1));
					} else if (dy > 36) {
						if (startDetent === 0) onClose();
						else onChangeDetent(Math.max(0, startDetent - 1));
					}
				}}
				aria-hidden="true"
			>
				<span className="planetarium-sheet-pill" />
			</div>
			<div className="planetarium-drawer-title-row">
				<h3>{title}</h3>
				<div className="planetarium-drawer-head-actions">
					<div className="planetarium-detent-group" role="group" aria-label="抽屉高度">
						{[0, 1, 2].map((d) => (
							<ShadcnButton
								variant="ghost"
								size="xs"
								key={d}
								type="button"
								className={`planetarium-detent-btn ${sheetDetent === d ? "is-on" : ""}`}
								onClick={() => onChangeDetent(d)}
							>
								{detentLabels[d]}
							</ShadcnButton>
						))}
					</div>
					<ShadcnButton variant="ghost" size="icon-xs" type="button" className="planetarium-drawer-close" aria-label="关闭面板" onClick={onClose}>
						✕
					</ShadcnButton>
				</div>
			</div>
		</div>
	);
}

export interface PlanetariumTelemetryDrawerProps {
	sheetDetent: number;
	onChangeDetent: (detent: number) => void;
	onClose: () => void;
	dragStartRef: { current: { y: number; detent: number } | null };
	data: PlanetariumSceneData | null;
	metrics: PlanetariumMetrics;
	time: DateTime;
	effectiveFields: PlanetariumFields;
	observerOverride: ObserverOverride | null;
	selected: CelestialItem | null;
	trackingLocked: boolean;
	measureMode: boolean;
	measureInfo: MeasureInfo | null;
	skyReadout: SkyReadoutInfo | null;
	refractionActive: boolean;
	jdToClock: (jd: number | null | undefined) => string;
	onFocusSelected: () => void;
	onToggleTracking: () => void;
	onAskAboutSelected: () => void;
	onSelectBody?: (body: CelestialItem) => void;
}

export function PlanetariumTelemetryDrawer(props: PlanetariumTelemetryDrawerProps): React.ReactElement {
	const {
		sheetDetent,
		onChangeDetent,
		onClose,
		dragStartRef,
		data,
		metrics,
		time,
		effectiveFields,
		observerOverride,
		selected,
		trackingLocked,
		measureMode,
		measureInfo,
		skyReadout,
		refractionActive,
		jdToClock,
		onFocusSelected,
		onToggleTracking,
		onAskAboutSelected,
		onSelectBody,
	} = props;

	const sky = data?.sky || {};
	const moonPhase = sky.moonPhase;
	const sceneJd = time.jdn || time.calcJdn();
	const sceneObs = observerFromFields(effectiveFields, data);
	const sceneLst = formatRa(localSiderealDeg(sceneJd, sceneObs.lon));
	const sceneEps = formatDeg(meanObliquityDeg(sceneJd));
	const observerName = observerOverride
		? observerOverride.label
		: data?.observer?.locationName || (effectiveFields.pos?.value ? String(effectiveFields.pos.value) : "") || "未命名地点";
	const observerLon = effectiveFields.lon ? String(effectiveFields.lon.value) : "--";
	const observerLat = effectiveFields.lat ? String(effectiveFields.lat.value) : "--";
	const observerGpsLon = effectiveFields.gpsLon ? effectiveFields.gpsLon.value : null;
	const observerGpsLat = effectiveFields.gpsLat ? effectiveFields.gpsLat.value : null;

	const renderMeasure = () => {
		if (!measureMode) return null;
		if (!measureInfo) {
			return <div className="planetarium-measure"><h4>角距测量</h4><p>点选第一点…</p></div>;
		}
		if (measureInfo.stage === "first") {
			return (
				<div className="planetarium-measure">
					<h4>角距测量</h4>
					<div><span>起点</span><strong>{measureInfo.startLabel || "—"}</strong></div>
					<p>再点选第二点…</p>
				</div>
			);
		}
		return (
			<div className="planetarium-measure">
				<h4>角距测量</h4>
				<div><span>起点</span><strong>{measureInfo.startLabel || "—"}</strong></div>
				<div><span>终点</span><strong>{measureInfo.endLabel || "—"}</strong></div>
				<div className="planetarium-measure-result"><span>角距</span><strong>{formatDeg(measureInfo.separation)}</strong></div>
				<p>再点选可重置并重新测量</p>
			</div>
		);
	};

	const renderSkyReadout = () => {
		if (!skyReadout || measureMode) return null;
		return (
			<div className="planetarium-sky-readout">
				<h4>天区方向</h4>
				<div><span>赤经 / 赤纬</span><strong>{formatRa(skyReadout.ra)} / {formatDeg(skyReadout.decl)}</strong></div>
				<div><span>黄经 / 黄纬</span><strong>{formatDeg(skyReadout.eclLon)} / {formatDeg(skyReadout.eclLat)}</strong></div>
				<div><span>方位 / 高度</span><strong>{formatDeg(northBasedAzimuth(skyReadout.azimuth))} / {formatDeg(skyReadout.altitudeAppa)}</strong></div>
			</div>
		);
	};

	const renderSelected = () => {
		if (!selected) {
			if (skyReadout || measureMode) return null;
			return <div className="planetarium-empty">点击太阳、月亮、行星、二十八宿或北斗星点查看详情</div>;
		}
		let item: CelestialItem = selected;
		if (selected.layer === "body" && data && Array.isArray(data.bodies)) {
			const fresh = data.bodies.find((b) => b && (b.id === selected.id || b.name === selected.name));
			if (fresh) item = { ...selected, ...fresh };
		}
		const proj =
			valuePresent(item.ra) && valuePresent(item.decl)
				? projectedEquatorialItem(item, sceneJd, sceneObs, refractionActive)
				: null;
		if (proj) {
			item = {
				...item,
				altitudeAppa: proj.altitudeAppa,
				azimuth: proj.azimuth,
				visible: proj.visible,
				horizonState: proj.horizonState,
			};
		}
		const baseRows = detailRowsForItem(item, moonPhase);
		const extra: [string, string][] = [];
		if (proj) {
			const ra = Number.isFinite(Number(proj.ra)) ? Number(proj.ra) : Number(item.ra);
			const decl = Number.isFinite(Number(proj.decl)) ? Number(proj.decl) : Number(item.decl);
			extra.push(["时角", formatHourAngle(hourAngleDeg(sceneJd, sceneObs.lon, ra))]);
			extra.push(["本地恒星时", formatRa(localSiderealDeg(sceneJd, sceneObs.lon))]);
			extra.push(["真/视高度", `${formatDeg(proj.altitudeTrue)} / ${formatDeg(proj.altitudeAppa)}`]);
			const rsEvents = data?.events?.riseSet;
			const rs = (rsEvents && ((item.id && rsEvents[item.id]) || (item.name && rsEvents[item.name]))) || item.riseSet;
			if (rs) {
				extra.push(["升", rs.rise && rs.rise.time ? rs.rise.time : "不升"]);
				extra.push(["中天", rs.transit && rs.transit.time ? rs.transit.time : "—"]);
				extra.push(["落", rs.set && rs.set.time ? rs.set.time : "不落"]);
			} else {
				const rts = riseTransitSet(ra, decl, sceneJd, sceneObs);
				extra.push([
					"升/中天/落(估算)",
					rts.circumpolar
						? "恒显"
						: rts.neverRises
							? "恒隐"
							: `${jdToClock(rts.riseJd)} / ${jdToClock(rts.transitJd)} / ${jdToClock(rts.setJd)}`,
				]);
			}
		}
		const rows = baseRows.concat(extra.filter((r) => valuePresent(r[1])));
		const subtitle = item.kind === "catalogStar" || item.layer === "stars" ? catalogIdText(item) : bodyEnglishName(item);
		return (
			<div className="planetarium-detail">
				<div className="planetarium-detail-head">
					<div>
						<h3>{bodyName(item)}</h3>
						{valuePresent(subtitle) ? <p>{subtitle}</p> : null}
					</div>
					{trackingLocked ? <span className="planetarium-lock-badge">追踪中</span> : null}
				</div>
				<div className="planetarium-detail-actions">
					<ShadcnButton variant="outline" size="sm" type="button" className="planetarium-action-btn" onClick={onFocusSelected}>
						聚焦居中
					</ShadcnButton>
					<ShadcnButton
						variant="outline"
						size="sm"
						type="button"
						className={`planetarium-action-btn ${trackingLocked ? "is-on" : ""}`}
						aria-pressed={trackingLocked}
						onClick={onToggleTracking}
					>
						{trackingLocked ? "解除追踪" : "锁定追踪"}
					</ShadcnButton>
					<ShadcnButton variant="default" size="sm" type="button" className="planetarium-action-btn is-ask" onClick={onAskAboutSelected}>
						✦ 问此星象
					</ShadcnButton>
				</div>
				{rows.map((row) => (
					<div key={row[0]} className="planetarium-detail-row">
						<span>{row[0]}</span>
						<strong>{row[1]}</strong>
					</div>
				))}
			</div>
		);
	};

	return (
		<aside className={`planetarium-drawer planetarium-telemetry-drawer detent-${sheetDetent}`} role="region" aria-label="天象遥测详情">
			<PlanetariumSheetHeader title="天象遥测" sheetDetent={sheetDetent} onChangeDetent={onChangeDetent} onClose={onClose} dragStartRef={dragStartRef} />
			<div className="planetarium-drawer-body">
				<div className="planetarium-section">
					<div className="planetarium-section-title">天体与天象</div>
					{renderMeasure()}
					{renderSkyReadout()}
					{renderSelected()}
					{!selected && !measureMode && !skyReadout ? (
						<div className="planetarium-detail-actions">
							<ShadcnButton variant="default" size="sm" type="button" className="planetarium-action-btn is-ask" onClick={onAskAboutSelected}>
								✦ 问此时天象
							</ShadcnButton>
						</div>
					) : null}
				</div>
				{Array.isArray(data?.bodies) && data.bodies.length > 0 ? (
					<div className="planetarium-section">
						<div className="planetarium-section-title">天体清单</div>
						<ul className="m-0 flex list-none flex-wrap gap-1.5 p-0" aria-label="天体清单">
							{data.bodies.slice(0, 16).map((body: CelestialItem) => {
								const rawAlt = body.altitudeAppa ?? body.altitudeTrue;
								const altNum = typeof rawAlt === "number" ? rawAlt : typeof rawAlt === "string" && rawAlt.trim() ? Number(rawAlt) : NaN;
								const alt = Number.isFinite(altNum) ? `${Math.round(altNum)}°` : "";
								const active = selected?.id === body.id || selected?.name === body.name;
								return (
									<li key={body.id || body.name}>
										<ShadcnButton
											variant={active ? "default" : "outline"}
											size="xs"
											type="button"
											aria-pressed={active}
											onClick={() => onSelectBody?.(body)}
										>
											{bodyName(body)}
											{alt ? ` ${alt}` : ""}
										</ShadcnButton>
									</li>
								);
							})}
						</ul>
					</div>
				) : null}
				<div className="planetarium-section">
					<div className="planetarium-section-title">观测实况</div>
					<div className="planetarium-metrics">
						<div><span>观测地</span><strong>{observerName}</strong></div>
						<div><span>坐标</span><strong>{observerLon} · {observerLat}</strong></div>
						{observerGpsLon !== null && observerGpsLat !== null ? (
							<div><span>经纬度</span><strong>{Number(observerGpsLat).toFixed(4)}°, {Number(observerGpsLon).toFixed(4)}°</strong></div>
						) : null}
						<div><span>天空</span><strong>{(sky.mode && SKY_MODE_CN[sky.mode]) || sky.mode || "--"}</strong></div>
						<div><span>太阳高度</span><strong>{formatDeg(sky.sunAltitude)}</strong></div>
						<div><span>月相</span><strong>{moonPhase ? `${moonPhaseGlyph(moonPhase)} ${moonPhase.phaseName}` : "--"}</strong></div>
						<div><span>黄赤交角</span><strong>{sceneEps}</strong></div>
						<div><span>本地恒星时</span><strong>{sceneLst}</strong></div>
						<div><span>已绘恒星</span><strong>{metrics.catalogCount}</strong></div>
					</div>
				</div>
			</div>
		</aside>
	);
}
