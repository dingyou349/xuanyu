// Shared color palettes, vector helpers, and mesh primitives used by PlanetariumRenderer subsystems.

import { BODY_COLOR_RGB, LINE_RADIUS } from "../planetariumConstants";
import { clamp, degToRad, normalizeAzimuth } from "../planetariumMath";
import {
	getBabylon,
	requireBabylon,
	type BabylonColor3,
	type BabylonMesh,
	type BabylonTransformNode,
	type BabylonVector3,
} from "../babylonTypes";
import type { SkyCoordPoint } from "../planetariumTypes";
import type { RendererHost } from "./rendererHostTypes";

export type {
	CameraFlyOptions,
	CircleScaleConfig,
	CoordinateGridConfig,
	FlyAnimationHandle,
	FollowStarTarget,
	GridLabelsConfig,
	MeasureFirstPoint,
	PointerDragState,
	PoleConfig,
	RendererHost,
	RendererMetrics,
	SelectedTargetState,
	ViewTransitionHandle,
} from "./rendererHostTypes";

const SU28_PALACE_RGB: ReadonlyArray<[number, number, number]> = [
	[0.34, 0.78, 0.92],
	[0.44, 0.82, 0.58],
	[0.94, 0.74, 0.38],
	[0.78, 0.58, 0.96],
];

const ASTERISM_GROUP_RGB: Record<string, [number, number, number]> = {
	紫微垣: [0.86, 0.62, 0.98],
	太微垣: [0.7, 0.7, 0.98],
	天市垣: [0.62, 0.86, 0.96],
};

const ASTERISM_SYMBOL_RGB: Record<string, [number, number, number]> = {
	青龙: [0.34, 0.82, 0.86],
	玄武: [0.56, 0.5, 0.86],
	白虎: [0.86, 0.88, 0.92],
	朱雀: [0.96, 0.46, 0.42],
	三垣: [0.82, 0.7, 0.96],
	近南极: [0.62, 0.78, 0.7],
};

const ASTERISM_DEFAULT_RGB: [number, number, number] = [0.72, 0.78, 0.86];

export const SKY_REGION_LABEL_KINDS = new Set([
	"zodiacSector",
	"su28Sector",
	"su28GridName",
	"xingguan",
	"houseSector",
	"starName",
	"enclosure",
	"pole",
]);

export function getBodyColor(id: string | undefined): BabylonColor3 | undefined {
	const B = getBabylon();
	if (!id || !B) return undefined;
	const rgb = (BODY_COLOR_RGB as Record<string, number[]>)[id];
	if (!rgb) return undefined;
	return new B.Color3(rgb[0], rgb[1], rgb[2]);
}

const paletteColors = new Map<readonly [number, number, number], BabylonColor3>();

export function paletteColor(rgb: readonly [number, number, number]): BabylonColor3 {
	let color = paletteColors.get(rgb);
	if (!color) {
		const { Color3 } = requireBabylon();
		color = new Color3(rgb[0], rgb[1], rgb[2]);
		paletteColors.set(rgb, color);
	}
	return color;
}

export function su28PalaceColor(order: number): BabylonColor3 {
	return paletteColor(SU28_PALACE_RGB[Math.floor(order / 7) % SU28_PALACE_RGB.length]);
}

export function asterismColor(item?: { group?: string; symbol?: string } | null): BabylonColor3 {
	const rgb =
		(item?.group ? ASTERISM_GROUP_RGB[item.group] : undefined) ||
		(item?.symbol ? ASTERISM_SYMBOL_RGB[item.symbol] : undefined) ||
		ASTERISM_DEFAULT_RGB;
	return paletteColor(rgb);
}

export function bodyBelowHorizon(bodyMesh: BabylonMesh | null | undefined): boolean {
	if (!bodyMesh || (bodyMesh.isDisposed && bodyMesh.isDisposed())) {
		return false;
	}
	const p = bodyMesh.getAbsolutePosition ? bodyMesh.getAbsolutePosition() : bodyMesh.position;
	return Boolean(p && p.y < 0);
}

export function toSkyVector(item: SkyCoordPoint, radius: number): BabylonVector3 {
	const B = requireBabylon();
	const alt = Number(item.altitudeAppa !== undefined && item.altitudeAppa !== null ? item.altitudeAppa : item.altitudeTrue) || 0;
	const az = normalizeAzimuth(item.azimuth);
	const altRad = degToRad(alt);
	const azRad = degToRad(az);
	const r = radius * Math.cos(altRad);
	return new B.Vector3(r * Math.sin(azRad), radius * Math.sin(altRad), r * Math.cos(azRad));
}

export function toSkyVectorInto(item: SkyCoordPoint, radius: number, target: BabylonVector3): BabylonVector3 {
	const alt = Number(item.altitudeAppa !== undefined && item.altitudeAppa !== null ? item.altitudeAppa : item.altitudeTrue) || 0;
	const az = normalizeAzimuth(item.azimuth);
	const altRad = degToRad(alt);
	const azRad = degToRad(az);
	const r = radius * Math.cos(altRad);
	target.set(r * Math.sin(azRad), radius * Math.sin(altRad), r * Math.cos(azRad));
	return target;
}

export function createTextPlaneMesh(
	host: RendererHost,
	text: string,
	size?: number,
	color?: string,
	bg?: string,
): BabylonMesh {
	const B = requireBabylon();
	const scene = host.scene!;
	const fontPx = size || 48;
	const dpr = typeof window !== "undefined" && window.devicePixelRatio ? window.devicePixelRatio : 1;
	const factor = clamp(Math.ceil(dpr * 2), 2, 4);
	const texW = 256 * factor;
	const texH = 128 * factor;
	const texture = new B.DynamicTexture(`label-${text}-${Math.random()}`, { width: texW, height: texH }, scene, true);
	texture.hasAlpha = true;
	const ctx = texture.getContext();
	ctx.clearRect(0, 0, texW, texH);
	if (bg && bg !== "rgba(0,0,0,0)" && bg !== "transparent") {
		ctx.fillStyle = bg;
		ctx.fillRect(0, 0, texW, texH);
	}
	const fpx = Math.round(fontPx * factor);
	ctx.font = `600 ${fpx}px sans-serif`;
	ctx.textAlign = "left";
	ctx.textBaseline = "alphabetic";
	const tw = ctx.measureText(text).width;
	const tx = Math.max(0, (texW - tw) / 2);
	const ty = Math.round(78 * factor);
	ctx.lineJoin = "round";
	ctx.miterLimit = 2;
	ctx.lineWidth = clamp(Math.round(fpx * 0.13), 3, 9);
	ctx.strokeStyle = "rgba(3,6,14,0.92)";
	ctx.strokeText(text, tx, ty);
	ctx.fillStyle = color || "#fff";
	ctx.fillText(text, tx, ty);
	texture.update(true);
	texture.updateSamplingMode?.(B.Texture.TRILINEAR_SAMPLINGMODE);
	texture.anisotropicFilteringLevel = 8;
	const mat = new B.StandardMaterial(`label-mat-${text}-${Math.random()}`, scene);
	mat.diffuseTexture = texture;
	mat.emissiveTexture = texture;
	mat.opacityTexture = texture;
	mat.disableLighting = true;
	mat.useAlphaFromDiffuseTexture = true;
	mat.disableDepthWrite = true;
	mat.disableDepthTest = true;
	const scale = Math.max(0.9, fontPx / 48);
	const plane = B.MeshBuilder.CreatePlane(`label-${text}`, { width: 58 * scale, height: 29 * scale }, scene);
	plane.material = mat;
	plane.isPickable = false;
	plane.renderingGroupId = 2;
	return plane;
}

export function createLineMesh(
	host: RendererHost,
	name: string,
	points: SkyCoordPoint[] | undefined,
	color: BabylonColor3,
	alpha: number,
	parent: BabylonTransformNode,
	radius?: number,
	projectable = false,
): BabylonMesh | null {
	if (!points || points.length < 2) {
		return null;
	}
	const B = requireBabylon();
	const r = radius || LINE_RADIUS;
	const vectors = points.map((p) => toSkyVector(p, r));
	const line = B.MeshBuilder.CreateLines(name, { points: vectors, updatable: true }, host.scene!);
	line.color = color;
	line.alpha = alpha === undefined ? 1 : alpha;
	line.parent = parent;
	line.isPickable = false;
	if (projectable) {
		host.registerProjectableLine(line, points, r);
	}
	return line;
}

export function createShortRadialLineMesh(
	host: RendererHost,
	name: string,
	item: SkyCoordPoint | null | undefined,
	color: BabylonColor3,
	alpha: number,
	parent: BabylonTransformNode,
	outerRadius: number,
	innerRadius: number,
	projectable = false,
): BabylonMesh | null {
	if (!item) {
		return null;
	}
	const B = requireBabylon();
	const p1 = toSkyVector(item, outerRadius);
	const p2 = toSkyVector(item, innerRadius);
	const line = B.MeshBuilder.CreateLines(name, { points: [p1, p2], updatable: true }, host.scene!);
	line.color = color;
	line.alpha = alpha;
	line.parent = parent;
	line.isPickable = false;
	if (projectable) {
		host.registerProjectableLine(line, [item], outerRadius, innerRadius);
	}
	return line;
}
