// Sky dome day/twilight/night palettes, Milky Way dome orientation, cardinals,
// and re-exports of ground horizon layer primitives.

import { galacticToEquatorial, projectedEquatorialItem } from "../planetariumProjection";
import { LINE_RADIUS } from "../planetariumConstants";
import { paintHorizonMistSurface, paintSkySurface } from "../planetariumTextures";
import { requireBabylon } from "../babylonTypes";
import type { PlanetariumSceneData, SkyPaletteConfig } from "../planetariumTypes";
import { toSkyVector, type RendererHost } from "./rendererContext";

export {
	applyHorizonTextureImpl,
	createGroundMaterialImpl,
	createHorizonLandscapeImpl,
	createHorizonMistImpl,
	createHorizonPanoramaImpl,
	createNadirCapImpl,
	createTerrainBandImpl,
	refreshGroundLayerImpl,
	setGroundElementsEnabledImpl,
	shareNadirTextureImpl,
	updateGroundScenePositionImpl,
} from "./groundLayer";

export function updateSkyTextureImpl(host: RendererHost, p: SkyPaletteConfig): void {
	if (!host.skyTexture) return;
	paintSkySurface(host.skyTexture.getContext(), 1024, 512, p);
	host.skyTexture.update(false);
}

export function skyModeFromSunAltImpl(alt: number | null | undefined): string | null {
	if (alt == null) return null;
	if (alt > 0) return "day";
	if (alt > -6) return "civilTwilight";
	if (alt > -12) return "nauticalTwilight";
	if (alt > -18) return "astronomicalTwilight";
	return "night";
}

export function updateMilkyWayOrientationImpl(
	host: RendererHost,
	jd: number,
	observer: { lat: number; lon: number },
	applyRefraction: boolean,
): void {
	if (!host.milkyWayDome || host.disposed) return;
	const B = requireBabylon();
	try {
		const eq0 = galacticToEquatorial(0, 0);
		const eq90 = galacticToEquatorial(90, 0);
		const eqPole = galacticToEquatorial(0, 90);
		if (!eq0 || !eq90 || !eqPole) return;
		const p0 = projectedEquatorialItem({ ra: eq0.ra, decl: eq0.decl, epoch: "J2000" }, jd, observer, applyRefraction);
		const p90 = projectedEquatorialItem({ ra: eq90.ra, decl: eq90.decl, epoch: "J2000" }, jd, observer, applyRefraction);
		const pPole = projectedEquatorialItem({ ra: eqPole.ra, decl: eqPole.decl, epoch: "J2000" }, jd, observer, applyRefraction);
		const xAxis = toSkyVector(p0, 1).normalize();
		const yAxis = toSkyVector(pPole, 1).normalize();
		let zAxis = B.Vector3.Cross(xAxis, yAxis).normalize();
		const g90 = toSkyVector(p90, 1).normalize();
		if (B.Vector3.Dot(zAxis, g90) < 0) {
			zAxis = zAxis.scale(-1);
		}
		const mat = B.Matrix.FromXYZAxes(xAxis, yAxis, zAxis);
		if (!host.milkyWayDome.rotationQuaternion) {
			host.milkyWayDome.rotationQuaternion = new B.Quaternion();
		}
		B.Quaternion.FromRotationMatrixToRef(mat, host.milkyWayDome.rotationQuaternion);
	} catch {
		// Galactic orientation matrix failure does not affect the main scene.
	}
}

export function updateMilkyWayGlowStateImpl(host: RendererHost): void {
	if (!host.milkyWayDome || !host.milkyWayDomeMat) return;
	const enabled = Boolean(host.layers && host.layers.milkyWayGlow !== false);
	host.milkyWayDome.setEnabled(enabled);
	if (!enabled) return;
	if (host.viewMode === "orbit") {
		host.milkyWayDomeMat.alpha = host.isPaperTheme() ? 0.1 : 0.42;
		return;
	}
	if (!(host.layers && host.layers.atmosphere)) {
		host.milkyWayDomeMat.alpha = 0.48;
		return;
	}
	const mode = host._lastSyncedSkyMode || "night";
	const alphaByMode: Record<string, number> = {
		day: 0.0,
		civilTwilight: 0.06,
		nauticalTwilight: 0.22,
		astronomicalTwilight: 0.38,
		night: 0.48,
	};
	host.milkyWayDomeMat.alpha = alphaByMode[mode] !== undefined ? alphaByMode[mode] : 0.44;
}

const SKY_PALETTES: Record<string, Required<Omit<SkyPaletteConfig, "paperArmillary">> & { paperArmillary?: boolean }> = {
	day: { clear: [0.24, 0.42, 0.68], zenith: [0.1, 0.26, 0.56], sky: [0.22, 0.42, 0.74], horizon: [0.42, 0.59, 0.8], glow: [0.58, 0.74, 0.92], glowAlpha: 0.28, skyGlowAlpha: 0.26, mistAlpha: 0.18, ground: [0.64, 0.61, 0.54], panorama: [0.7, 0.69, 0.65], land: [0.13, 0.115, 0.095] },
	civilTwilight: { clear: [0.1, 0.15, 0.32], zenith: [0.024, 0.04, 0.125], sky: [0.115, 0.145, 0.355], horizon: [0.38, 0.23, 0.19], glow: [0.88, 0.48, 0.24], glowAlpha: 0.25, skyGlowAlpha: 0.25, mistAlpha: 0.22, ground: [0.42, 0.37, 0.31], panorama: [0.58, 0.52, 0.46], land: [0.08, 0.068, 0.054] },
	nauticalTwilight: { clear: [0.032, 0.052, 0.128], zenith: [0.009, 0.017, 0.055], sky: [0.032, 0.052, 0.155], horizon: [0.085, 0.105, 0.23], glow: [0.36, 0.45, 0.74], glowAlpha: 0.19, skyGlowAlpha: 0.19, mistAlpha: 0.16, ground: [0.28, 0.27, 0.23], panorama: [0.42, 0.42, 0.39], land: [0.052, 0.05, 0.042] },
	astronomicalTwilight: { clear: [0.011, 0.019, 0.052], zenith: [0.004, 0.008, 0.026], sky: [0.01, 0.017, 0.05], horizon: [0.028, 0.04, 0.092], glow: [0.14, 0.24, 0.48], glowAlpha: 0.13, skyGlowAlpha: 0.13, mistAlpha: 0.11, ground: [0.2, 0.19, 0.16], panorama: [0.32, 0.32, 0.3], land: [0.036, 0.034, 0.03] },
	night: { clear: [0.006, 0.009, 0.018], zenith: [0.002, 0.005, 0.016], sky: [0.008, 0.014, 0.034], horizon: [0.018, 0.028, 0.058], glow: [0.06, 0.12, 0.24], glowAlpha: 0.08, skyGlowAlpha: 0.08, mistAlpha: 0.07, ground: [0.15, 0.145, 0.125], panorama: [0.24, 0.24, 0.23], land: [0.026, 0.024, 0.022] },
	orbitPaper: { clear: [0.953, 0.937, 0.902], zenith: [0.91, 0.886, 0.827], sky: [0.958, 0.944, 0.91], horizon: [0.98, 0.972, 0.948], glow: [0.88, 0.85, 0.78], glowAlpha: 0.12, skyGlowAlpha: 0.09, mistAlpha: 0, ground: [0.9, 0.88, 0.84], panorama: [0.9, 0.88, 0.84], land: [0.8, 0.78, 0.74], paperArmillary: true },
};

export function updateSkyImpl(host: RendererHost, data: PlanetariumSceneData): void {
	const B = requireBabylon();
	const sky = data && data.sky ? data.sky : {};
	const paperArmillary = host.viewMode === "orbit" && host.isPaperTheme();
	const mode = paperArmillary ? "orbitPaper" : host.viewMode === "orbit" ? "night" : sky.mode || "night";
	host._lastSyncedSkyMode = mode;
	const skySig = `${mode}|${host.layers && host.layers.atmosphere ? "1" : "0"}|${host.viewMode}|${host.isPaperTheme() ? "paper" : "ink"}`;
	if (host._skyPaintSig === skySig) return;
	host._skyPaintSig = skySig;

	const base = SKY_PALETTES[mode] || SKY_PALETTES.night;
	const atmosphereOn = paperArmillary || Boolean(host.layers && host.layers.atmosphere);
	const p = atmosphereOn
		? base
		: {
				...base,
				clear: [0, 0, 0] as [number, number, number],
				zenith: [0, 0, 0] as [number, number, number],
				sky: [0, 0, 0] as [number, number, number],
				horizon: [0, 0, 0] as [number, number, number],
				glow: [0, 0, 0] as [number, number, number],
				glowAlpha: 0,
				skyGlowAlpha: 0,
				mistAlpha: 0,
			};
	if (host.scene) {
		host.scene.clearColor = new B.Color4(p.clear[0], p.clear[1], p.clear[2], 1);
	}
	if (host.skyMat) {
		host.skyMat.emissiveColor = B.Color3.White();
	}
	host.updateSkyTexture(p);
	host.updateMilkyWayGlowState();
	if (host.horizonGlow?.material) {
		host.horizonGlow.material.emissiveColor = new B.Color3(p.glow[0], p.glow[1], p.glow[2]);
		host.horizonGlow.material.alpha = p.glowAlpha;
	}
	if (host.groundMat) {
		host.groundMat.diffuseColor = new B.Color3(p.ground[0], p.ground[1], p.ground[2]);
		host.groundMat.emissiveColor = new B.Color3(p.ground[0], p.ground[1], p.ground[2]);
	}
	if (host.horizonPanorama?.material) {
		host.horizonPanorama.material.diffuseColor = new B.Color3(p.panorama[0], p.panorama[1], p.panorama[2]);
		host.horizonPanorama.material.emissiveColor = new B.Color3(p.panorama[0], p.panorama[1], p.panorama[2]);
	}
	if (host.nadirCap?.material) {
		host.nadirCap.material.diffuseColor = new B.Color3(p.panorama[0], p.panorama[1], p.panorama[2]);
		host.nadirCap.material.emissiveColor = new B.Color3(p.panorama[0], p.panorama[1], p.panorama[2]);
	}
	if (host.horizonMistTexture) {
		paintHorizonMistSurface(host.horizonMistTexture.getContext(), 1024, 256, p);
		host.horizonMistTexture.update(false);
	}
	if (host.horizonMist?.material) {
		host.horizonMist.material.alpha = atmosphereOn ? (mode === "day" ? 0.62 : 0.86) : 0;
	}
	(host.landscapeMeshes || []).forEach((mesh, idx) => {
		const mat = mesh?.material;
		if (mat) {
			const scale = idx === 0 ? 1 : idx === 1 ? 0.72 : 0.86;
			mat.diffuseColor = new B.Color3(p.land[0] * scale, p.land[1] * scale, p.land[2] * scale);
			mat.emissiveColor = new B.Color3(p.land[0] * scale, p.land[1] * scale, p.land[2] * scale);
		}
	});
}

export function createCardinalsImpl(host: RendererHost): void {
	const B = requireBabylon();
	const group = host.makeGroup("cardinals");
	[
		{ label: "南", azimuth: 0 },
		{ label: "西", azimuth: 90 },
		{ label: "北", azimuth: 180 },
		{ label: "东", azimuth: 270 },
	].forEach((item) => {
		const plane = host.createTextPlane(item.label, 84, "#d7e9ff", "rgba(8,16,34,0.1)");
		plane.position = toSkyVector({ ...item, altitudeAppa: 2 }, LINE_RADIUS);
		plane.parent = group;
		plane.billboardMode = B.Mesh.BILLBOARDMODE_ALL;
		plane.metadata = { labelKind: "cardinal" };
	});
}
