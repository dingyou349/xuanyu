import React from "react";
import type { PlanetariumState } from "../../platform/planetarium";
import {
	layerColor,
	skyToScreen,
	skyVectorToAltAz,
	type LayerRecordLine,
	type LayerRecordText,
	type ScreenPoint,
	type StarProjectionPoint,
} from "./planetariumLayersTypes";

export interface PlanetariumLayersSkySvgProps {
	paneSize: number;
	paneRadius: number;
	state: PlanetariumState | null;
	lines: LayerRecordLine[];
	texts: LayerRecordText[];
	starPoints: StarProjectionPoint[];
	layerOn: (key: string) => boolean;
}

export function PlanetariumLayersSkySvg({
	paneSize,
	paneRadius,
	state,
	lines,
	texts,
	starPoints,
	layerOn,
}: PlanetariumLayersSkySvgProps): React.ReactElement {
	const cx = paneSize / 2;
	const cy = paneSize / 2;
	const toScreen = (alt: number, az: number, radius = paneRadius): ScreenPoint => {
		const point = skyToScreen(alt, az, radius);
		return { x: cx + point.x, y: cy + point.y };
	};

	return (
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
					{layerOn("horizon") ? (
						<circle
							data-layer-draw="horizon"
							cx={cx}
							cy={cy}
							r={paneRadius}
							fill="none"
							stroke="rgba(122,209,245,0.85)"
							strokeWidth={1.4}
						/>
					) : null}
					{lines.map((line, index) => {
						if (!line.enabled) return null;
						const name = String(line.name || "");
						const layerKey = name.startsWith("su28-sector")
							? "su28Sectors"
							: name.startsWith("house")
								? "houses"
								: name === "equator"
									? "equator"
									: name === "ecliptic"
										? "ecliptic"
										: name === "beidou-line"
											? "beidou"
											: name === "meridian"
												? "horizon"
												: "horizon";
						if (!layerOn(layerKey)) return null;
						const path = (line.points || [])
							.map((point) => {
								const altAz = skyVectorToAltAz(point);
								const screen = toScreen(altAz.alt, altAz.az);
								return `${screen.x.toFixed(2)},${screen.y.toFixed(2)}`;
							})
							.join(" ");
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
					{texts.map((text, index) => {
						if (!text.enabled || !text.position) return null;
						const labelKind = text.metadata && text.metadata.labelKind;
						const layerKey = labelKind === "zodiacSector"
							? "zodiacSectors"
							: labelKind === "houseSector"
								? "houses"
								: labelKind === "su28Sector"
									? "su28Sectors"
									: "horizon";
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
					{state
						? state.bodies.map((body) => {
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
									data-node-type={isNode ? body.nodeType || "unlabeled" : undefined}
									opacity={below ? 0.4 : 1}
								>
									<circle
										cx={screen.x}
										cy={screen.y}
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
						})
						: null}
				</g>
			</svg>
		</div>
	);
}
