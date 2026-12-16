import React from "react";
import { SectionHeader } from "@/components/shared/SectionHeader";
import {
	SEVEN_LAYER_DEFINITIONS,
	nodeTypeLabel,
	type PlanetariumState,
	type SevenLayerKey,
} from "../../platform/planetarium";
import type { Bsc5Star } from "../../planetarium/bsc5Catalog";
import {
	NOTE_STYLE,
	formatDeg,
	type BeidouStarEntry,
	type StarProjectionPoint,
} from "./planetariumLayersTypes";

export interface LayerStatusSummary {
	key: SevenLayerKey;
	status: string;
	count: number;
	hint?: string;
}

export interface NodeSummary {
	status: string;
	gap: number | null;
	reason?: string;
	north?: { lon: number; nodeType?: "true" | "mean"; nodeSource?: string };
	south?: { lon: number; nodeType?: "true" | "mean"; nodeSource?: string };
}

export interface BeidouSummary {
	status: string;
	stars: BeidouStarEntry[];
	reason?: string;
}

export interface PlanetariumLayersDetailsProps {
	state: PlanetariumState | null;
	loading: boolean;
	statuses: ReadonlyArray<LayerStatusSummary>;
	layerOn: (key: string) => boolean;
	stars: Bsc5Star[] | null;
	starError: string;
	starPoints: StarProjectionPoint[];
	magLimit: number;
	nodes: NodeSummary;
	nodeStatus: string;
	nodeType: "" | "true" | "mean";
	beidou: BeidouSummary;
}

export function PlanetariumLayersDetails({
	state,
	loading,
	statuses,
	layerOn,
	stars,
	starError,
	starPoints,
	magLimit,
	nodes,
	nodeStatus,
	nodeType,
	beidou,
}: PlanetariumLayersDetailsProps): React.ReactElement {
	return (
		<details
			className="planetarium-layer-details rounded-xl border border-xy-border bg-xy-surface p-3 text-xs leading-relaxed text-xy-text"
			data-solid-glass="card"
			data-layer-detail
		>
			<summary>图层详情与数据来源</summary>
			{SEVEN_LAYER_DEFINITIONS.map((definition) => {
				const status = statuses.find((item) => item.key === definition.key)!;
				return (
					<div key={definition.key} data-layer-detail-row={definition.key} style={{ marginBottom: 4 }}>
						<b>{definition.cn}</b>
						<span style={{ opacity: 0.75 }}> · {layerOn(definition.key) ? "开" : "关"} · </span>
						{loading ? (
							<span>加载中</span>
						) : status.status === "ready" ? (
							<span data-layer-ready={definition.key}>{`已绘制 ${status.count}`}</span>
						) : (
							<span data-layer-missing={definition.key} style={{ color: "var(--xy-warning)" }}>
								{status.hint}
							</span>
						)}
						<div className="text-[10.5px] opacity-60">来源：{definition.mobileSource}</div>
					</div>
				);
			})}
			<SectionHeader title="来源状态" className="mt-2.5 mb-1" />
			{state ? (
				(Object.keys(state.sources) as Array<keyof typeof state.sources>).map((key) => {
					const source = state.sources[key];
					return (
						<div key={key} data-source={key} data-ok={source.ok ? "1" : "0"}>
							{key}：{source.ok ? "已就绪" : `暂无数据（${source.error || "无响应"}）`}
							<span style={{ opacity: 0.6 }}>{` · ${source.endpoint}`}</span>
						</div>
					);
				})
			) : (
				<div data-source="none" style={NOTE_STYLE}>
					暂无天象图层数据。
				</div>
			)}
			<div style={{ ...NOTE_STYLE, marginTop: 6 }}>
				恒星层：
				{stars
					? `${stars.length} 颗 BSC5 星表（mag ≤ ${magLimit} 绘 ${starPoints.length} 颗）`
					: starError
						? `星表未加载：${starError}`
						: "星表加载中…"}
			</div>
			<div
				style={{ ...NOTE_STYLE, marginTop: 6 }}
				data-node-status={nodeStatus}
				data-node-type={nodeType}
				data-node-gap={nodes.gap === null ? "" : nodes.gap.toFixed(6)}
			>
				{nodeStatus === "ready" ? (
					<>
						南北交点：北交点 {formatDeg(nodes.north!.lon)} · 南交点 {formatDeg(nodes.south!.lon)}
						（互差 {formatDeg(nodes.gap)}）· 口径：{nodeTypeLabel(nodeType || undefined)}
						<span style={{ opacity: 0.65 }}>{` · 来源 ${nodes.north!.nodeSource || "chart3d"}`}</span>
					</>
				) : nodeStatus === "unlabeled" ? (
					<>
						南北交点：已取得星历值（北交点 {formatDeg(nodes.north!.lon)} · 南交点 {formatDeg(nodes.south!.lon)}），
						但当前口径暂未标注 → {nodes.reason}。
					</>
				) : (
					<>南北交点：暂无数据（{state ? nodes.reason : "等待星历数据"}）。</>
				)}
			</div>
			<div
				style={{ ...NOTE_STYLE, marginTop: 6 }}
				data-beidou-status={beidou.status}
				data-beidou-count={beidou.stars.length}
			>
				{beidou.status === "ready" ? (
					<>
						北斗七星（{beidou.stars.length} 颗，当日恒星实际位置）：
						{beidou.stars.map((star) => `${star.nameZh || star.id} ${formatDeg(star.lon)}`).join(" · ")}
						<span style={{ opacity: 0.65 }}>{" · 按北斗七星顺序排列"}</span>
					</>
				) : (
					<>北斗七星：暂无数据（{state ? beidou.reason : "等待星历数据"}）。</>
				)}
			</div>
		</details>
	);
}
