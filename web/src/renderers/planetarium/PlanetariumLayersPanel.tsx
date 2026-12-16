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
	planetariumBeidou,
	planetariumNodes,
	projectedEquatorialItem,
	type PlanetariumState,
	type SevenLayerCounts,
	type SevenLayerKey,
} from "../../platform/planetarium";
import { loadBsc5Catalog, type Bsc5Star } from "../../planetarium/bsc5Catalog";
import { definePageSettings } from "../../platform/acg/pageSettingsStore.js";
import {
	HINT_STYLE,
	NOTE_STYLE,
	formatDeg,
	resolveRequest,
	skyToScreen,
	skyVectorToAltAz,
	type BeidouStarEntry,
	type LayerHostRecord,
	type LayerRecordResult,
	type PlanetariumLayersPanelProps,
	type StarProjectionPoint,
	type Su28StarEntry,
} from "./planetariumLayersTypes";
import { PlanetariumLayersSkySvg } from "./PlanetariumLayersSkySvg";
import { PlanetariumLayersDetails } from "./PlanetariumLayersDetails";

export type { PlanetariumLayersPanelProps };
export { skyToScreen, skyVectorToAltAz };

const SEVEN_LAYER_SETTINGS = definePageSettings("horosa.planetarium.seven-layers.v1", {
	layers: {
		type: "map",
		keys: Object.fromEntries(SEVEN_LAYER_DEFINITIONS.map((layer) => [layer.key, { def: layer.defaultOn }])),
	},
});

function hasRecordError(record: LayerRecordResult): record is { error: string } {
	return Boolean(record && "error" in record && typeof record.error === "string");
}

export function PlanetariumLayersPanel(props: PlanetariumLayersPanelProps): React.ReactElement {
	const { active = true, theme = "ink", rpc, magLimit = 4 } = props;
	const request = useMemo(() => resolveRequest(props), [props.chartParams, props.fields]);
	const [state, setState] = useState<PlanetariumState | null>(null);
	const [error, setError] = useState("");
	const [loading, setLoading] = useState(false);
	const [layers, setLayers] = useState<Record<string, boolean>>(() => {
		const loaded = SEVEN_LAYER_SETTINGS.load() as { layers?: Record<string, boolean> };
		return loaded.layers || {};
	});
	const [stars, setStars] = useState<Bsc5Star[] | null>(null);
	const [starError, setStarError] = useState("");

	useEffect(() => {
		if (active === false) return undefined;
		let gone = false;
		setState(null);
		setError("");
		setLoading(true);
		fetchPlanetariumState(request, { magLimit, rpc })
			.then((next) => {
				if (!gone) setState(next);
			})
			.catch((err: unknown) => {
				if (!gone) setError(err instanceof Error ? err.message : String(err));
			})
			.finally(() => {
				if (!gone) setLoading(false);
			});
		return () => {
			gone = true;
		};
	}, [
		active,
		request.date,
		request.time,
		request.zone,
		request.lat,
		request.lon,
		request.name,
		request.pos,
		request.hsys,
		magLimit,
		rpc,
	]);

	useEffect(() => {
		if (active === false) return undefined;
		let gone = false;
		loadBsc5Catalog()
			.then((catalog) => {
				if (!gone) setStars(catalog);
			})
			.catch((err: unknown) => {
				if (!gone) setStarError(err instanceof Error ? err.message : String(err));
			});
		return () => {
			gone = true;
		};
	}, [active]);

	const jd = state && state.observer ? Number(state.observer.jd) : 0;
	const observer = state ? { lat: state.observer.lat, lon: state.observer.lon, jd } : { lat: 0, lon: 0, jd: 0 };

	const record = useMemo<LayerRecordResult>(() => {
		if (!state || !(jd > 0)) return null;
		const host = createLayerHost({ layers, viewMode: "orbit", belowHorizon: true });
		attachLayerMethods(host, MODULES.Layers);
		try {
			MODULES.Layers.createOverlayLines(host, state.overlays, observer);
			if (state.traditions.su28.length >= 2) {
				MODULES.Layers.createSu28Sectors(host, state.traditions.su28, observer);
			}
			if (state.traditions.beidou.length > 1) {
				MODULES.Layers.createTraditionalLayer(
					host,
					"beidou",
					state.traditions.beidou,
					{ r: 0.52, g: 0.82, b: 1 },
					6.2,
				);
			}
		} catch (err: unknown) {
			return { error: err instanceof Error ? err.message : String(err) };
		}
		return host.record as LayerHostRecord;
	}, [state, jd, layers, observer.lat, observer.lon]);

	const starPoints = useMemo<StarProjectionPoint[]>(() => {
		if (!stars || !(jd > 0) || stars.length === 0) return [];
		const limit = 1500;
		const visible = stars.filter((star) => Number(star.mag) <= magLimit);
		const points: StarProjectionPoint[] = [];
		for (const star of visible) {
			if (points.length >= limit) break;
			const projected = projectedEquatorialItem(
				{ id: star.id, name: star.name, ra: star.ra, decl: star.decl, mag: star.mag, kind: "catalogStar", epoch: "J2000" },
				jd,
				observer,
			);
			if (!projected) continue;
			const alt = Number(projected.altitudeAppa) || 0;
			if (alt <= 0) continue;
			points.push({ id: star.id, alt, az: Number(projected.azimuth) || 0, mag: Number(star.mag) });
		}
		return points;
	}, [stars, jd, magLimit, observer.lat, observer.lon]);

	const counts: Partial<SevenLayerCounts> = useMemo(
		() => ({
			horizon: state ? state.overlays.horizon.points.length : 0,
			equator: state ? state.overlays.equator.points.length : 0,
			ecliptic: state ? state.overlays.ecliptic.points.length : 0,
			zodiacSectors: state ? state.overlays.zodiac.length : 0,
			houses: state ? state.overlays.houses.length : 0,
			su28Sectors: state
				? (state.traditions.su28 as Su28StarEntry[]).filter(
						(star) => star && star.type === "Fixed Star" && Number.isFinite(Number(star.ra)),
					).length
				: 0,
			beidou: state ? state.traditions.beidou.length : 0,
		}),
		[state],
	);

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

	const nodes = useMemo(() => planetariumNodes(state ? state.bodies : []), [state]);
	const nodeStatus = state ? nodes.status : "missing";
	const nodeType = (nodes.north?.nodeType || nodes.south?.nodeType || "") as "" | "true" | "mean";

	const beidou = useMemo(
		() =>
			planetariumBeidou(
				state ? state.traditions.beidou : [],
				Boolean(state && state.sources.beidou.ok),
				state ? state.sources.beidou.error : "",
			),
		[state],
	);

	const recordError = hasRecordError(record) ? record.error : "";
	const lines = record && !hasRecordError(record) ? record.lines : [];
	const texts = record && !hasRecordError(record) ? record.texts : [];
	const layerOn = (key: string) => layers[key] !== false;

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
						观测：{request.date} {request.time} {request.zone} · 纬度 {formatDeg(request.lat, 4)} 经度{" "}
						{formatDeg(request.lon, 4)}
						{state && state.observer.jd > 0 ? ` · JD ${state.observer.jd.toFixed(5)}` : ""}
					</div>
					<div data-ephemeris-source style={{ fontSize: 11, opacity: 0.85 }}>
						{state
							? state.sources.bodies.ok
								? "行星星历：已就绪"
								: "行星星历：暂无数据，请查看图层详情"
							: loading
								? "正在读取星历数据…"
								: "暂无数据"}
					</div>
					{error ? (
						<div style={NOTE_STYLE} data-panel-error>
							{error}
						</div>
					) : null}
				</SharedCard>

				<SharedCard size="sm" className={`${INFO_CARD} planetarium-layer-controls gap-0 text-xs leading-relaxed`}>
					<div className="planetarium-layer-control-heading">
						<strong>图层配置</strong>
						<span>{SEVEN_LAYER_DEFINITIONS.filter((layer) => layerOn(layer.key)).length} / 7 已开启</span>
					</div>
					<div className="planetarium-layer-control-actions">
						<ShadcnButton
							variant="outline"
							size="xs"
							type="button"
							aria-label="全部关闭图层"
							onClick={() => applyLayers(Object.fromEntries(SEVEN_LAYER_DEFINITIONS.map((layer) => [layer.key, false])))}
						>
							全部关闭
						</ShadcnButton>
						<ShadcnButton
							variant="outline"
							size="xs"
							type="button"
							aria-label="恢复默认图层"
							onClick={() =>
								applyLayers(Object.fromEntries(SEVEN_LAYER_DEFINITIONS.map((layer) => [layer.key, layer.defaultOn])))
							}
						>
							恢复默认
						</ShadcnButton>
					</div>
					<div className="planetarium-layer-toggles" data-layer-toggles>
						{SEVEN_LAYER_DEFINITIONS.map((definition) => {
							const status = statuses.find((item) => item.key === definition.key)!;
							return (
								<div key={definition.key} style={{ display: "flex", flexDirection: "column", maxWidth: 168 }}>
									<ShadcnButton
										variant="outline"
										size="xs"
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
											{loading ? "加载中" : status.status === "ready" ? status.count : "暂无数据"}
										</span>
									</ShadcnButton>
									{!loading && status.status === "missing" ? (
										<div style={HINT_STYLE} data-layer-hint={definition.key}>
											{status.hint || definition.missingHint}
										</div>
									) : null}
								</div>
							);
						})}
					</div>
				</SharedCard>
			</div>

			{recordError ? (
				<div className="planetarium-layer-error" style={NOTE_STYLE} data-layer-geometry-error>
					图层几何计算暂未完成：{recordError}
				</div>
			) : null}

			<PlanetariumLayersSkySvg
				paneSize={paneSize}
				paneRadius={paneRadius}
				state={state}
				lines={lines}
				texts={texts}
				starPoints={starPoints}
				layerOn={layerOn}
			/>

			<PlanetariumLayersDetails
				state={state}
				loading={loading}
				statuses={statuses}
				layerOn={layerOn}
				stars={stars}
				starError={starError}
				starPoints={starPoints}
				magLimit={magLimit}
				nodes={nodes}
				nodeStatus={nodeStatus}
				nodeType={nodeType}
				beidou={{ status: beidou.status, stars: beidou.stars as BeidouStarEntry[], reason: beidou.reason }}
			/>
		</section>
	);
}
