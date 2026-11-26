import { Card as SharedCard } from "@/components/ui/card";
import { INFO_CARD } from "@/components/shared/surfaces";
import { SectionHeader } from "@/components/shared/SectionHeader";
import { Button as ShadcnButton } from "@/components/ui/button";
import React, { useEffect, useMemo, useState } from "react";
import {
	SEVEN_LAYER_DEFINITIONS,
	fetchPlanetariumState,
	sevenLayerStatuses,
	buildPlanetariumSnapshot,
	registerPlanetariumSnapshot,
	createLayerHost,
	attachLayerMethods,
	MODULES,
	nodeTypeLabel,
	planetariumBeidou,
	planetariumNodes,
	projectedEquatorialItem,
	degToRad,
	normalizeDegrees,
	clamp,
	type PlanetariumRpc,
	type PlanetariumState,
	type SevenLayerCounts,
	type SevenLayerKey,
} from "../../platform/planetarium";
import { loadBsc5Catalog, type Bsc5Star } from "../../planetarium/bsc5Catalog";
import { definePageSettings } from "../../platform/acg/pageSettingsStore.js";

/**
 * 天文馆七图层面板（移动端）：七个默认开图层的开关 + 真实行星/恒星渲染 + 缺数据提示。
 *
 * 真值口径（铁律，详见 platform/planetarium/planetariumState.ts）：
 *  - 行星/月 = Rust chart3d（瑞士星历）真实黄经黄纬 → vendored 投影；
 *  - 南北交点 = Rust chart3d bodies 内的 North/South Node（Swiss SE_TRUE_NODE 真交点），
 *    逐体带 nodeType/nodeSource；星历没给就显式「未取数」，绝不造平均运动点；
 *  - 宫位 = Rust 命盘真实宫头；宿区间 = Rust 派生盘 fixedStarSu28 真实距星；
 *  - 北斗七星 = Rust chart3d 回包 beidou 段（Swiss swe_fixstar_ut，原版 LIST_BEIDOU 七星）；
 *    缺段/星数不足时显式「未取数」（fail-closed，不以星表近似代替）；
 *  - 七层几何由**原版图层代码**（platform/planetarium/planetariumLayers.js 逐字提取）
 *    在记录型宿主（layerHost.js）上真实执行后绘制到 SVG —— 不做二次近似。
 *  - 恒星层 = 原版 BSC5 8404 颗真实星表（client 侧 J2000 岁差 + 投影）。
 *
 * 缺端点/缺数据时本面板一律显式「未取数」，绝不画近似位置。
 */
export interface PlanetariumLayersPanelProps {
	active?: boolean;
	chartParams?: {
		date?: string;
		time?: string;
		latitude?: number;
		longitude?: number;
		zone?: string;
		name?: string;
		pos?: string;
		hsys?: number;
		[key: string]: any;
	};
	fields?: Record<string, any>;
	theme?: string;
	height?: number;
	/** 星等上限（默认 4，与原版出厂一致；4→约 520 颗亮星） */
	magLimit?: number;
	/** 端点注入（测试/前端直连）；默认走 Rust 原生端点 */
	rpc?: PlanetariumRpc;
}

const NOTE: React.CSSProperties = {
	padding: "8px 10px", borderRadius: 6, fontSize: 11,
	background: "var(--xy-surface)", border: "1px dashed var(--xy-border-strong)", color: "var(--xy-text-secondary)",
};
const HINT: React.CSSProperties = { fontSize: 10.5, color: "var(--xy-warning)", marginTop: 2 };

const SEVEN_LAYER_SETTINGS = definePageSettings("horosa.planetarium.seven-layers.v1", {
  layers: { type: "map", keys: Object.fromEntries(SEVEN_LAYER_DEFINITIONS.map((layer) =>
    [layer.key, { def: layer.defaultOn }])) },
});

interface ScreenPoint { x: number; y: number }

/** 原版 toSkyVector 的逆变换：3D 向量 → 视高度/方位（度）。 */
export function skyVectorToAltAz(vec: { x: number; y: number; z: number }): { alt: number; az: number } {
	const r = Math.sqrt(vec.x * vec.x + vec.y * vec.y + vec.z * vec.z) || 1;
	const alt = Math.asin(clamp(vec.y / r, -1, 1)) * 180 / Math.PI;
	const az = normalizeDegrees(Math.atan2(vec.x, vec.z) * 180 / Math.PI + 180);
	return { alt: Number.isFinite(alt) ? alt : 0, az };
}

/** 天顶等距投影（移动端显示口径）：天顶居中、地平圈 = 外圈半径、北向上；alt/az → 屏幕坐标。 */
export function skyToScreen(alt: number, az: number, radius: number): ScreenPoint {
	const r = radius * (90 - clamp(Number(alt) || 0, -90, 90)) / 90;
	const rad = degToRad(Number(az) || 0);
	return { x: Math.sin(rad) * r, y: -Math.cos(rad) * r };
}

function resolveRequest(props: PlanetariumLayersPanelProps) {
	const cp = props.chartParams || {};
	const fields = props.fields || {};
	const lat = cp.latitude !== undefined ? cp.latitude : (fields?.lat?.value ?? 39.9042);
	const lon = cp.longitude !== undefined ? cp.longitude : (fields?.lon?.value ?? 116.4074);
	const date = cp.date || (typeof fields?.date?.value === "string" ? fields.date.value : "2026-10-07");
	const time = cp.time || (typeof fields?.time?.value === "string" ? fields.time.value : "12:00:00");
	const zone = cp.zone || fields?.zone?.value || "+08:00";
	return {
		date: String(date).replace(/\//g, "-"),
		time: String(time),
		zone: String(zone),
		lat: Number(lat),
		lon: Number(lon),
		name: cp.name,
		pos: cp.pos,
		hsys: Number(cp.hsys ?? fields?.hsys?.value ?? 1),
	};
}

function formatDeg(value: unknown, digits = 2): string {
	const n = Number(value);
	return Number.isFinite(n) ? `${n.toFixed(digits)}°` : "--";
}

export function PlanetariumLayersPanel(props: PlanetariumLayersPanelProps): React.ReactElement {
	const { active = true, theme = "ink", rpc, magLimit = 4 } = props;
	const request = useMemo(() => resolveRequest(props), [props.chartParams, props.fields]);
	const [state, setState] = useState<PlanetariumState | null>(null);
	const [error, setError] = useState("");
	const [loading, setLoading] = useState(false);
	const [layers, setLayers] = useState<Record<string, boolean>>(() => SEVEN_LAYER_SETTINGS.load().layers);
	const [stars, setStars] = useState<Bsc5Star[] | null>(null);
	const [starError, setStarError] = useState("");

	useEffect(() => {
		if (active === false) return undefined;
		let gone = false;
		setState(null);
		setError("");
		// 默认 rpc 双通道：桌面 calculate_chart / universal_backend_rpc，浏览器 /api/v1/calculate
		// 与 /api/v1/predict/native。各来源独立 fail-closed，面板逐层显示真实取数或未取数。
		setLoading(true);
		fetchPlanetariumState(request, { magLimit, rpc })
			.then((next) => { if (!gone) setState(next); })
			.catch((err) => { if (!gone) setError(err instanceof Error ? err.message : String(err)); })
			.finally(() => { if (!gone) setLoading(false); });
		return () => { gone = true; };
	}, [active, request.date, request.time, request.zone, request.lat, request.lon, request.name, request.pos, request.hsys, magLimit, rpc]);

	useEffect(() => {
		if (active === false) return undefined;
		let gone = false;
		loadBsc5Catalog()
			.then((catalog) => { if (!gone) setStars(catalog); })
			.catch((err) => { if (!gone) setStarError(err instanceof Error ? err.message : String(err)); });
		return () => { gone = true; };
	}, [active]);

	const jd = state && state.observer ? Number(state.observer.jd) : 0;
	const observer = state ? { lat: state.observer.lat, lon: state.observer.lon, jd } : { lat: 0, lon: 0, jd: 0 };

	/** 七层几何：原版图层代码（vendored 逐字件）在记录型宿主上真实执行。 */
	const record = useMemo(() => {
		if (!state || !(jd > 0)) return null;
		const host = createLayerHost({ layers, viewMode: "orbit", belowHorizon: true });
		attachLayerMethods(host, MODULES.Layers);
		try {
			MODULES.Layers.createOverlayLines(host, state.overlays, observer);
			if (state.traditions.su28.length >= 2) {
				MODULES.Layers.createSu28Sectors(host, state.traditions.su28, observer);
			}
			if (state.traditions.beidou.length > 1) {
				MODULES.Layers.createTraditionalLayer(host, "beidou", state.traditions.beidou, { r: 0.52, g: 0.82, b: 1 }, 6.2);
			}
		} catch (err) {
			// 图层几何失败不得静默：以错误态返回（渲染层显示未取数）。
			return { error: err instanceof Error ? err.message : String(err) } as any;
		}
		return host.record;
	}, [state, jd, layers, observer.lat, observer.lon]);

	const starPoints = useMemo(() => {
		if (!stars || !(jd > 0) || stars.length === 0) return [];
		const limit = 1500;
		const visible = stars.filter((star) => Number(star.mag) <= magLimit);
		const points: Array<{ id: string; alt: number; az: number; mag: number }> = [];
		for (const star of visible) {
			if (points.length >= limit) break;
			const projected = projectedEquatorialItem(
				{ id: star.id, name: star.name, ra: star.ra, decl: star.decl, mag: star.mag, kind: "catalogStar", epoch: "J2000" },
				jd, observer,
			);
			if (!projected) continue;
			const alt = Number(projected.altitudeAppa) || 0;
			if (alt <= 0) continue; // 地平线以下不绘（原版恒星球层同样按地平处理）
			points.push({ id: star.id, alt, az: Number(projected.azimuth) || 0, mag: Number(star.mag) });
		}
		return points;
	}, [stars, jd, magLimit, observer.lat, observer.lon]);

	const counts: Partial<SevenLayerCounts> = useMemo(() => ({
		horizon: state ? state.overlays.horizon.points.length : 0,
		equator: state ? state.overlays.equator.points.length : 0,
		ecliptic: state ? state.overlays.ecliptic.points.length : 0,
		zodiacSectors: state ? state.overlays.zodiac.length : 0,
		houses: state ? state.overlays.houses.length : 0,
		su28Sectors: state ? state.traditions.su28.filter((star: any) => star && star.type === "Fixed Star" && Number.isFinite(Number(star.ra))).length : 0,
		beidou: state ? state.traditions.beidou.length : 0,
	}), [state]);

	const statuses = useMemo(() => sevenLayerStatuses(layers, counts), [layers, counts]);

	useEffect(() => {
		if (!state || state.bodies.length === 0) return undefined;
		return registerPlanetariumSnapshot(() => buildPlanetariumSnapshot({ state, layers, counts }));
	}, [state, layers, counts]);

	const applyLayers = (next: Record<string, boolean>) => {
		setLayers(next);
		SEVEN_LAYER_SETTINGS.save({ layers: next });
	};
	const toggleLayer = (key: SevenLayerKey) => {
		applyLayers({ ...layers, [key]: !layers[key] });
	};

	const paneRadius = Math.max(120, Math.min(Number(props.height || 320), 560) / 2 - 12);
	const paneSize = paneRadius * 2 + 24;
	const cx = paneSize / 2;
	const cy = paneSize / 2;
	const toScreen = (alt: number, az: number, radius = paneRadius): ScreenPoint => {
		const point = skyToScreen(alt, az, radius);
		return { x: cx + point.x, y: cy + point.y };
	};

	// 南北交点：真实值来自 chart3d bodies（Swiss SE_TRUE_NODE 真交点）；缺一体即显式未取数，
	// 绝不以上升点/平交点/平均运动点顶替。
	const nodes = useMemo(() => planetariumNodes(state ? state.bodies : []), [state]);
	const nodeStatus = state ? nodes.status : "missing";
	const nodeType = nodes.north?.nodeType || nodes.south?.nodeType || "";

	// 北斗七星：真实值来自同一次 chart3d 回包的 beidou 段（Swiss swe_fixstar_ut，原版 LIST_BEIDOU 七星）；
	// 缺段/星数不足即显式未取数，绝不以星表 J2000 常量或近似星位代替。
	const beidou = useMemo(
		() => planetariumBeidou(
			state ? state.traditions.beidou : [],
			!!(state && state.sources.beidou.ok),
			state ? state.sources.beidou.error : "",
		),
		[state],
	);

	const lines = record && !(record as any).error ? (record as any).lines as any[] : [];
	const texts = record && !(record as any).error ? (record as any).texts as any[] : [];

	const layerOn = (key: string) => layers[key] !== false;
	const layerColor = (line: any): string => {
		const color = line.color;
		if (Array.isArray(color)) return `rgba(${Math.round(color[0] * 255)},${Math.round(color[1] * 255)},${Math.round(color[2] * 255)},${line.alpha})`;
		if (color && typeof color === "object") return `rgba(${Math.round(color.r * 255)},${Math.round(color.g * 255)},${Math.round(color.b * 255)},${line.alpha})`;
		return `rgba(200,214,236,${line.alpha === undefined ? 1 : line.alpha})`;
	};

	return (
		<section
			role="region"
			aria-label="天文馆七图层"
			aria-busy={loading}
			data-planetarium-layers="1"
			data-theme={theme}
			className="planetarium-layer-panel"
		>
			<div className="planetarium-layer-sidebar">
			<SharedCard size="sm" className={`${INFO_CARD} planetarium-layer-summary gap-0 text-xs leading-relaxed`}>
				<SectionHeader title="天文馆 · 七图层" />
				<div data-observation>
					观测：{request.date} {request.time} {request.zone} · 纬度 {formatDeg(request.lat, 4)} 经度 {formatDeg(request.lon, 4)}
					{state && state.observer.jd > 0 ? ` · JD ${state.observer.jd.toFixed(5)}` : ""}
				</div>
				<div data-ephemeris-source style={{ fontSize: 11, opacity: 0.85 }}>
					{state
						? (state.sources.bodies.ok
							? "行星星历：已就绪"
							: "行星星历：未取数，请查看图层详情")
						: (loading ? "正在取真实星历…" : "未取数")}
				</div>
				{error ? <div style={NOTE} data-panel-error>{error}</div> : null}
			</SharedCard>

			<SharedCard size="sm" className={`${INFO_CARD} planetarium-layer-controls gap-0 text-xs leading-relaxed`}>
				<div className="planetarium-layer-control-heading">
					<strong>图层配置</strong>
					<span>{SEVEN_LAYER_DEFINITIONS.filter((layer) => layerOn(layer.key)).length} / 7 已开启</span>
				</div>
				<div className="planetarium-layer-control-actions">
					<ShadcnButton variant="outline" size="xs" type="button" aria-label="全部关闭图层" onClick={() => applyLayers(Object.fromEntries(SEVEN_LAYER_DEFINITIONS.map((layer) => [layer.key, false])))}>全部关闭</ShadcnButton>
					<ShadcnButton variant="outline" size="xs" type="button" aria-label="恢复默认图层" onClick={() => applyLayers(Object.fromEntries(SEVEN_LAYER_DEFINITIONS.map((layer) => [layer.key, layer.defaultOn])))}>恢复默认</ShadcnButton>
				</div>
				<div className="planetarium-layer-toggles" data-layer-toggles>
				{SEVEN_LAYER_DEFINITIONS.map((definition) => {
					const status = statuses.find((item) => item.key === definition.key)!;
					return (
						<div key={definition.key} style={{ display: "flex", flexDirection: "column", maxWidth: 168 }}>
							<ShadcnButton variant="outline" size="xs"
								type="button"
								role="switch"
								aria-checked={layerOn(definition.key)}
								data-layer-key={definition.key}
								data-layer-status={loading ? "loading" : status.status}
								className={layerOn(definition.key) ? "border-xy-accent bg-xy-accent-soft text-xy-accent" : undefined}
								onClick={() => toggleLayer(definition.key)}
							>
								{definition.cn}
								<span style={{ opacity: 0.7, marginLeft: 4 }}>
									{loading ? "加载中" : status.status === "ready" ? status.count : "未取数"}
								</span>
							</ShadcnButton>
							{!loading && status.status === "missing" ? (
								<div style={HINT} data-layer-hint={definition.key}>{status.hint || definition.missingHint}</div>
							) : null}
						</div>
					);
				})}
				</div>
			</SharedCard>
			</div>

			{record && (record as any).error ? (
				<div className="planetarium-layer-error" style={NOTE} data-layer-geometry-error>
					图层几何执行失败（未取数）：{(record as any).error}
				</div>
			) : null}

			<div className="planetarium-layer-map flex justify-center rounded-xl border border-xy-border bg-xy-surface p-3">
				<svg
					width={paneSize}
					height={paneSize}
					viewBox={`0 0 ${paneSize} ${paneSize}`}
					role="img"
					aria-label="全天星图（天顶等距投影）"
					data-sky-map="1"
					data-bodies-count={state ? state.bodies.length : 0}
					data-stars-count={starPoints.length}
				>
					<defs>
						<clipPath id="planetarium-dome-clip">
							<circle cx={cx} cy={cy} r={paneRadius} />
						</clipPath>
					</defs>
					<circle cx={cx} cy={cy} r={paneRadius} fill="rgba(6,12,26,0.9)" stroke="rgba(96,130,180,0.5)" />
					<g clipPath="url(#planetarium-dome-clip)">
					{/* 地平圈（alt=0 即最外圈） */}
					{layerOn('horizon') ? (
						<circle data-layer-draw="horizon" cx={cx} cy={cy} r={paneRadius} fill="none" stroke="rgba(122,209,245,0.85)" strokeWidth={1.4} />
					) : null}
					{/* 原版图层几何：由 vendored 代码产出的线（含子午线/赤道/黄道/宫头射线/宿区间） */}
					{lines.map((line, index) => {
						if (!line.enabled) return null;
						const name = String(line.name || "");
						const layerKey = name.startsWith("su28-sector") ? "su28Sectors"
							: name.startsWith("house") ? "houses"
								: name === "equator" ? "equator"
									: name === "ecliptic" ? "ecliptic"
										: name === "beidou-line" ? "beidou"
											: name === "meridian" ? "horizon"
												: "horizon";
						if (!layerOn(layerKey)) return null;
						const path = (line.points || []).map((point: any) => {
							const altAz = skyVectorToAltAz(point);
							const screen = toScreen(altAz.alt, altAz.az);
							return `${screen.x.toFixed(2)},${screen.y.toFixed(2)}`;
						}).join(" ");
						if (!path) return null;
						return (
							<polyline
								key={`${name}-${index}`}
								data-layer-draw={layerKey}
								data-line-name={name}
								points={path}
								fill="none"
								stroke={layerColor(line)}
								strokeWidth={name.indexOf("sector") >= 0 ? 0.8 : name === "ecliptic" ? 1.6 : 1.1}
							/>
						);
					})}
					{/* 原版标签（星座区间/宫位/宿区间） */}
					{texts.map((text, index) => {
						if (!text.enabled || !text.position) return null;
						const labelKind = text.metadata && text.metadata.labelKind;
						const layerKey = labelKind === "zodiacSector" ? "zodiacSectors"
							: labelKind === "houseSector" ? "houses"
								: labelKind === "su28Sector" ? "su28Sectors" : "horizon";
						if (!layerOn(layerKey)) return null;
						const altAz = skyVectorToAltAz(text.position);
						const screen = toScreen(altAz.alt, altAz.az);
						return (
							<text
								key={`${text.name || text.text}-${index}`}
								data-layer-label={layerKey}
								x={screen.x}
								y={screen.y}
								fontSize={9}
								fill={labelKind === "zodiacSector" ? "#ffe9a8" : labelKind === "houseSector" ? "#d7ffe4" : "#dceeff"}
								textAnchor="middle"
							>
								{text.text}
							</text>
						);
					})}
					{/* 恒星层（真实 BSC5 星表，J2000 → 当日岁差投影） */}
					{starPoints.map((star) => {
						const screen = toScreen(star.alt, star.az);
						if (star.alt < 0) return null;
						return (
							<circle
								key={star.id}
								data-star-id={star.id}
								cx={screen.x}
								cy={screen.y}
								r={star.mag <= 1.5 ? 1.5 : star.mag <= 3 ? 1.1 : 0.8}
								fill="rgba(226,236,255,0.92)"
							/>
						);
					})}
					{/* 真实星历天体（Rust chart3d）：行星/月为实心点，南北交点为空心圈（交点不是实体） */}
					{state ? state.bodies.map((body) => {
						if (body.altitudeAppa < -6) return null;
						const screen = toScreen(body.altitudeAppa, body.azimuth);
						const below = body.altitudeAppa <= 0;
						const isNode = body.id === "North Node" || body.id === "South Node";
						const nodeColor = body.id === "North Node" ? "rgba(125,211,252,0.95)" : "rgba(252,165,165,0.95)";
						return (
							<g
								key={body.id}
								data-body-id={body.id}
								data-body-kind={isNode ? "node" : "planet"}
								data-node-type={isNode ? (body.nodeType || "unlabeled") : undefined}
								opacity={below ? 0.4 : 1}
							>
								<circle
									cx={screen.x} cy={screen.y}
									r={isNode ? 4 : body.id === "Sun" ? 5 : body.id === "Moon" ? 4.2 : 3}
									fill={isNode ? "none" : below ? "rgba(148,163,184,0.8)" : "rgba(255,214,120,0.95)"}
									stroke={isNode ? nodeColor : undefined}
									strokeWidth={isNode ? 1.5 : undefined}
								/>
								<text x={screen.x + 6} y={screen.y - 4} fontSize={9.5} fill={isNode ? nodeColor : "#ffe9b0"}>
									{isNode ? `${body.id === "North Node" ? "☊" : "☋"}${body.name}` : body.name}
								</text>
							</g>
						);
					}) : null}
					</g>
				</svg>
			</div>

			<details className="planetarium-layer-details rounded-xl border border-xy-border bg-xy-surface p-3 text-xs leading-relaxed text-xy-text" data-solid-glass="card" data-layer-detail>
				<summary>图层详情与数据来源</summary>
				{SEVEN_LAYER_DEFINITIONS.map((definition) => {
					const status = statuses.find((item) => item.key === definition.key)!;
					return (
						<div key={definition.key} data-layer-detail-row={definition.key} style={{ marginBottom: 4 }}>
							<b>{definition.cn}</b>
							<span style={{ opacity: 0.75 }}> · {layerOn(definition.key) ? "开" : "关"} · </span>
							{loading ? <span>加载中</span> : status.status === "ready"
								? <span data-layer-ready={definition.key}>{`已绘制 ${status.count}`}</span>
								: <span data-layer-missing={definition.key} style={{ color: "var(--xy-warning)" }}>{status.hint}</span>}
							<div style={{ fontSize: 10.5, opacity: 0.62 }}>来源：{definition.mobileSource}</div>
						</div>
					);
				})}
				<SectionHeader title="来源状态" className="mt-2.5 mb-1" />
				{state ? (Object.keys(state.sources) as Array<keyof typeof state.sources>).map((key) => {
					const source = state.sources[key];
					return (
						<div key={key} data-source={key} data-ok={source.ok ? "1" : "0"}>
							{key}：{source.ok ? "真实取数" : `未取数（${source.error || "无响应"}）`}
							<span style={{ opacity: 0.6 }}>{` · ${source.endpoint}`}</span>
						</div>
					);
				}) : <div data-source="none" style={NOTE}>尚未取得任何后端结果。</div>}
				<div style={{ ...NOTE, marginTop: 6 }}>
					恒星层：{stars ? `${stars.length} 颗 BSC5 星表（mag ≤ ${magLimit} 绘 ${starPoints.length} 颗）` : (starError ? `星表未加载：${starError}` : "星表加载中…")}
				</div>
				<div
					style={{ ...NOTE, marginTop: 6 }}
					data-node-status={nodeStatus}
					data-node-type={nodeType}
					data-node-gap={nodes.gap === null ? "" : nodes.gap.toFixed(6)}
				>
					{nodeStatus === "ready" ? (
						<>
							南北交点：北交点 {formatDeg(nodes.north!.lon)} · 南交点 {formatDeg(nodes.south!.lon)}
							（互差 {formatDeg(nodes.gap)}）· 口径：{nodeTypeLabel(nodeType)}
							<span style={{ opacity: 0.65 }}>{` · 来源 ${nodes.north!.nodeSource || "chart3d"}`}</span>
						</>
					) : nodeStatus === "unlabeled" ? (
						<>
							南北交点：已取真实星历值（北交点 {formatDeg(nodes.north!.lon)} · 南交点 {formatDeg(nodes.south!.lon)}），
							但星历未标注口径 → {nodes.reason}。
						</>
					) : (
						<>
							南北交点：未取数（{state ? nodes.reason : "chart3d 尚未取数"}；不以平均运动点/上升点代替）。
						</>
					)}
				</div>
				<div
					style={{ ...NOTE, marginTop: 6 }}
					data-beidou-status={beidou.status}
					data-beidou-count={beidou.stars.length}
				>
					{beidou.status === "ready" ? (
						<>
							北斗七星（{beidou.stars.length} 颗，Swiss swe_fixstar_ut 当日真实恒星位置）：
							{beidou.stars.map((star: any) => `${star.nameZh || star.id} ${formatDeg(star.lon)}`).join(" · ")}
							<span style={{ opacity: 0.65 }}>{" · 星序＝LIST_BEIDOU；星等为固定常量（非星历求值）"}</span>
						</>
					) : (
						<>
							北斗七星：未取数（{state ? beidou.reason : "chart3d 尚未取数"}；不以星表近似代替）。
						</>
					)}
				</div>
			</details>
		</section>
	);
}

export default PlanetariumLayersPanel;
