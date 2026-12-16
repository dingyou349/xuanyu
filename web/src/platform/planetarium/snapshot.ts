/**
 * 天文馆 AI 快照（id: planetarium.sky）。
 *
 * 契约（同 ai/snapshotRegistry）：只在**已取得真实原生结果**时注册并产出文本；
 * 未取数的来源显式写「未取数」，不填示例值/估算值。
 */
import { registerAiSnapshot, type AiSnapshot } from "../../ai/snapshotRegistry";
import { sevenLayerStatuses, type SevenLayerCounts } from "./sevenLayers";
import { nodeTypeLabel, planetariumBeidou, planetariumNodes, type PlanetariumState } from "./planetariumState";

const PLANETARIUM_SNAPSHOT_ID = "planetarium.sky";
const PLANETARIUM_SNAPSHOT_TITLE = "天文馆天象";

export interface PlanetariumSnapshotInput {
	state: PlanetariumState;
	layers: Record<string, boolean>;
	counts: Partial<SevenLayerCounts>;
}

function deg(value: unknown, digits = 2): string {
	const n = Number(value);
	return Number.isFinite(n) ? n.toFixed(digits) : "--";
}

/** 由真实状态构造快照文本；无任何真实天体结果时返回 null（不产伪造文案）。 */
export function buildPlanetariumSnapshot(input: PlanetariumSnapshotInput): AiSnapshot | null {
	const { state } = input;
	if (!state || !state.bodies || state.bodies.length === 0) return null;
	const lines: string[] = [];
	lines.push(`观测：${state.observer.date} ${state.observer.time} ${state.observer.zone} · 纬度 ${deg(state.observer.lat, 4)} 经度 ${deg(state.observer.lon, 4)} · JD ${deg(state.observer.jd, 5)}`);
	lines.push(`行星星历：${state.sources.bodies.ok ? `真实星历（${state.meta.ephemerisSources.join("、")}）` : "未取数"}`);
	for (const body of state.bodies) {
		// 距离语义：星历标 distDefined:false → 本量无定义（不写 0）；交点带 distNote
		// （该处月球轨道半径），照实说明，不把它当实体天体的地心距。
		const distance = body.distDefined === false
			? "地心距 无定义"
			: `地心距 ${deg(body.dist, 5)} AU${body.distNote ? `（${body.distNote}）` : ""}`;
		lines.push(`${body.name}：黄经 ${deg(body.lon)}° 黄纬 ${deg(body.lat)}° ${distance} · 地平高度 ${deg(body.altitudeAppa)}° 方位 ${deg(body.azimuth)}°（${body.horizonState}）`);
	}
	const nodes = planetariumNodes(state.bodies);
	lines.push(`南北交点：${nodes.status === "missing"
		? `未取数（${nodes.reason}）`
		: `北交点 ${deg(nodes.north!.lon)}° / 南交点 ${deg(nodes.south!.lon)}°（互差 ${deg(nodes.gap)}°）· ${nodeTypeLabel(nodes.north!.nodeType)}${nodes.status === "unlabeled" ? `（${nodes.reason}）` : ""}`}`);
	lines.push(`天象：太阳视高度 ${state.sky.sunAltitude === null ? "--" : deg(state.sky.sunAltitude)}°（${state.sky.mode}）`);
	lines.push(`二十八宿：${state.sources.su28.ok ? `${state.traditions.su28.length} 真实距星（${state.traditions.su28.slice(0, 3).map((star) => star.name).join("、")}…）` : "未取数"}`);
	lines.push(`宫位：${state.sources.houses.ok ? `${state.overlays.houses.length} 宫真实宫头` : "未取数"}`);
	// 北斗：真实值来自 chart3d beidou 段（Swiss fixstar_ut，原版 LIST_BEIDOU 七星）；
	// 缺段/星数不足 → 显式未取数并写出真实原因（不再写「Rust 无生产者」这类过期表述）。
	const beidou = planetariumBeidou(state.traditions.beidou, state.sources.beidou.ok, state.sources.beidou.error);
	lines.push(`北斗：${beidou.status === "ready"
		? `${beidou.stars.length} 星真实恒星位置（Swiss swe_fixstar_ut，LIST_BEIDOU 序：${beidou.stars.slice(0, 3).map((star) => (star as { nameZh?: string; id?: string }).nameZh || star.id).join("、")}…）`
		: `未取数（getBeiDou 口径；${beidou.reason}）`}`);
	const statuses = sevenLayerStatuses(input.layers, input.counts);
	lines.push(`七图层：${statuses.map((layer) => `${layer.key}${layer.on ? "开" : "关"}/${layer.status === "ready" ? layer.count : "未取数"}`).join(" · ")}`);
	return {
		id: PLANETARIUM_SNAPSHOT_ID,
		title: PLANETARIUM_SNAPSHOT_TITLE,
		text: lines.join("\n"),
	};
}

/** 注册快照构造器；返回注销函数（组件卸载时调用）。 */
export function registerPlanetariumSnapshot(builder: () => AiSnapshot | null): () => void {
	return registerAiSnapshot(PLANETARIUM_SNAPSHOT_ID, builder);
}
