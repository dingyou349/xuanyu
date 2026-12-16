import React from "react";
import { Button as ShadcnButton } from "@/components/ui/button";
import { resolveCollisionFreeLabels } from "../../components/observatory/resolveCollisionFreeLabels";
import type { CelestialItem, PlanetariumTelemetry, ProjectedBodyTelemetry } from "../planetariumTypes";
import { TELEMETRY_DEFAULT } from "./babylonConstants";

export interface PlanetariumAntiCollisionLabelsProps {
	telemetry: PlanetariumTelemetry | null | undefined;
	selected: CelestialItem | null;
	onSelectBody: (body: CelestialItem) => void;
	onFlyToBody: (body: CelestialItem) => void;
}

export function PlanetariumAntiCollisionLabels({
	telemetry,
	selected,
	onSelectBody,
	onFlyToBody,
}: PlanetariumAntiCollisionLabelsProps): React.ReactElement | null {
	const tel = telemetry || TELEMETRY_DEFAULT;
	const projected = tel.projectedBodies || [];
	if (!projected.length || !tel.width || !tel.height) {
		return null;
	}
	const bodyById = new Map<string, ProjectedBodyTelemetry>();
	const inputs = projected.map((item) => {
		bodyById.set(item.id, item);
		return {
			id: item.id,
			x: item.x,
			y: item.y,
			width: Math.max(46, item.label.length * 14 + 16),
			height: 24,
			priority: item.priority || 50,
		};
	});
	const resolved = resolveCollisionFreeLabels(inputs, { width: tel.width, height: tel.height, padding: 14 });
	const selectedId = selected && (selected.id || selected.name);
	return (
		<div className="xy-obs-label-layer" aria-label="天体标注">
			<svg className="xy-obs-leader-svg" viewBox={`0 0 ${tel.width} ${tel.height}`} aria-hidden="true">
				{resolved.map((r) => {
					if (!r.displaced) return null;
					const isSel = selectedId === r.id;
					return (
						<line
							key={`lead-${r.id}`}
							className="xy-obs-leader-line"
							data-selected={isSel ? "true" : undefined}
							x1={r.anchorX}
							y1={r.anchorY}
							x2={r.labelX}
							y2={r.labelY}
						/>
					);
				})}
			</svg>
			{resolved.map((r) => {
				const entry = bodyById.get(r.id);
				if (!entry) return null;
				const isSel = selectedId === r.id;
				return (
					<ShadcnButton
						variant="ghost"
						size="xs"
						key={`lbl-${r.id}`}
						type="button"
						className="xy-obs-body-label"
						data-displaced={r.displaced ? "true" : undefined}
						data-selected={isSel ? "true" : undefined}
						style={{ left: `${r.labelX}px`, top: `${r.labelY}px` }}
						onClick={() => onSelectBody(entry.body)}
						onDoubleClick={() => onFlyToBody(entry.body)}
					>
						{entry.label}
					</ShadcnButton>
				);
			})}
		</div>
	);
}
