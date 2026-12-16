// Solar system bodies, procedural surface materials, halos, Saturn ring,
// Moon phase disc, Earth anchor, BSC5 star point cloud, bright stars, and mag filtering.

import { buildStarIndex } from "../planetariumStarSearch";
import {
	ALWAYS_LABELED_BODY_IDS,
	BODY_RADIUS,
	BODY_VISUALS,
	STAR_MAG_LIMIT_MAX,
	STAR_MAG_LIMIT_MIN,
	STAR_RADIUS,
	TEXTURED_BODY_IDS,
} from "../planetariumConstants";
import { clamp, starTemperatureColor } from "../planetariumMath";
import { bodyName } from "../planetariumFormatters";
import {
	paintMoonPhase,
	paintPlanetSurface,
	paintSaturnRingTexture,
	planetTextureQuality,
	planetTextureSize,
} from "../planetariumTextures";
import {
	requireBabylon,
	type BabylonDynamicTexture,
	type BabylonMesh,
	type BabylonStandardMaterial,
	type BabylonTransformNode,
} from "../babylonTypes";
import type { CelestialItem, MoonPhaseInfo } from "../planetariumTypes";
import { getBodyColor, toSkyVector, type RendererHost } from "./rendererContext";

const BODY_DIAMETERS: Record<string, number> = {
	Sun: 28,
	Moon: 20,
	Mercury: 13,
	Venus: 16,
	Mars: 15,
	Jupiter: 19,
	Saturn: 18,
	Uranus: 15,
	Neptune: 15,
	Pluto: 12,
};

export function createSurfaceTextureImpl(
	host: RendererHost,
	id: string,
	phase: MoonPhaseInfo | null,
): BabylonDynamicTexture {
	const B = requireBabylon();
	const size = planetTextureSize(id, planetTextureQuality());
	const texture = new B.DynamicTexture(`surface-${id}-${Math.random()}`, size, host.scene!, true);
	texture.hasAlpha = id === "Moon";
	const ctx = texture.getContext();
	if (id === "Moon") {
		paintMoonPhase(ctx, phase || host.currentMoonPhase, size.width);
	} else {
		paintPlanetSurface(ctx, id, size.width, size.height);
	}
	texture.update(true);
	host.configureSurfaceSampling(texture, id === "Moon");
	return texture;
}

export function configureSurfaceSamplingImpl(
	texture: BabylonDynamicTexture,
	wrapV: boolean,
): BabylonDynamicTexture {
	const B = requireBabylon();
	texture.anisotropicFilteringLevel = 8;
	if (B.Texture) {
		texture.updateSamplingMode?.(B.Texture.TRILINEAR_SAMPLINGMODE);
		if (texture.wrapU !== undefined) {
			texture.wrapU = B.Texture.WRAP_ADDRESSMODE;
		}
		if (texture.wrapV !== undefined) {
			texture.wrapV = wrapV ? B.Texture.CLAMP_ADDRESSMODE : B.Texture.WRAP_ADDRESSMODE;
		}
	}
	return texture;
}

export function createBodyMaterialImpl(host: RendererHost, body: CelestialItem): BabylonStandardMaterial {
	const B = requireBabylon();
	const id = body.id || "";
	const color = getBodyColor(id) || new B.Color3(0.9, 0.9, 1);
	if (!TEXTURED_BODY_IDS.has(id)) {
		return host.material(`body-mat-${id}`, color, 1);
	}
	const visualsMap = BODY_VISUALS as Record<string, { emissive: number; haloScale?: number; haloAlpha?: number }>;
	const visual = visualsMap[id] || { emissive: 0.42 };
	const mat = new B.StandardMaterial(`body-surface-mat-${id}-${Math.random()}`, host.scene!);
	const texture = host.createSurfaceTexture(id, id === "Moon" ? host.currentMoonPhase : null);
	mat.diffuseTexture = texture;
	mat.emissiveTexture = texture;
	mat.diffuseColor = color.scale(id === "Sun" ? 1.18 : 1.08);
	mat.specularColor = id === "Sun" ? new B.Color3(1, 0.62, 0.24) : color.scale(0.22);
	mat.emissiveColor = id === "Sun" ? new B.Color3(1, 0.56, 0.16) : color.scale(visual.emissive);
	if (id === "Sun" && B.FresnelParameters) {
		const FresnelCtor = B.FresnelParameters;
		const makeLimbFresnel = () => {
			const fresnel = new FresnelCtor();
			fresnel.bias = 0.06;
			fresnel.power = 1.6;
			fresnel.leftColor = B.Color3.White();
			fresnel.rightColor = new B.Color3(0.38, 0.13, 0.045);
			fresnel.isEnabled = true;
			return fresnel;
		};
		if (mat.emissiveFresnelParameters !== undefined) {
			mat.emissiveFresnelParameters = makeLimbFresnel();
		}
		if (mat.diffuseFresnelParameters !== undefined) {
			mat.diffuseFresnelParameters = makeLimbFresnel();
		}
	}
	mat.disableLighting = true;
	mat.useAlphaFromDiffuseTexture = id === "Moon";
	return mat;
}

export function createBodyHaloImpl(
	host: RendererHost,
	mesh: BabylonMesh,
	body: CelestialItem,
	group: BabylonTransformNode,
): void {
	const B = requireBabylon();
	const id = body.id || "";
	const visualsMap = BODY_VISUALS as Record<string, { emissive: number; haloScale?: number; haloAlpha?: number }>;
	const visual = visualsMap[id];
	if (!visual) return;
	const color = getBodyColor(id) || new B.Color3(1, 1, 1);
	const scale = visual.haloScale || 1.55;
	const halo = B.MeshBuilder.CreateSphere(
		`body-halo-${id}`,
		{ diameter: mesh.getBoundingInfo().boundingSphere.radius * 2 * scale, segments: 24 },
		host.scene!,
	);
	halo.position.copyFrom(mesh.position);
	const haloMat = host.material(`body-halo-mat-${id}`, color, visual.haloAlpha || 0.08);
	haloMat.alphaMode = B.Engine.ALPHA_ADD;
	halo.material = haloMat;
	halo.renderingGroupId = 1;
	halo.parent = group;
	halo.isPickable = false;
	host.registerFollowerMesh(halo, id, () => B.Vector3.Zero());
}

export function createSaturnRingImpl(host: RendererHost, mesh: BabylonMesh, group: BabylonTransformNode): void {
	const B = requireBabylon();
	const scene = host.scene!;
	const ring = B.MeshBuilder.CreateTorus("saturn-ring", { diameter: 28, thickness: 2.2, tessellation: 96 }, scene);
	ring.position.copyFrom(mesh.position);
	ring.rotation.x = Math.PI * 0.58;
	ring.rotation.z = Math.PI * 0.12;
	ring.scaling.y = 0.38;
	const ringMaterial = host.material("saturn-ring-mat", new B.Color3(0.95, 0.82, 0.55), 0.72);
	const ringTexture = new B.DynamicTexture(`saturn-ring-texture-${Math.random()}`, { width: 8, height: 512 }, scene, true);
	paintSaturnRingTexture(ringTexture.getContext(), 8, 512);
	ringTexture.update(true);
	host.configureSurfaceSampling(ringTexture, true);
	ringMaterial.diffuseTexture = ringTexture;
	ringMaterial.emissiveTexture = ringTexture;
	ring.material = ringMaterial;
	ring.parent = group;
	ring.isPickable = false;
	host.registerFollowerMesh(ring, "Saturn", () => B.Vector3.Zero());
}

export function createMoonPhaseDiscImpl(
	host: RendererHost,
	body: CelestialItem,
	mesh: BabylonMesh,
	group: BabylonTransformNode,
): void {
	const B = requireBabylon();
	const scene = host.scene!;
	const texture = host.createSurfaceTexture("Moon", host.currentMoonPhase);
	const mat = new B.StandardMaterial(`moon-phase-disc-mat-${Math.random()}`, scene);
	mat.diffuseTexture = texture;
	mat.emissiveTexture = texture;
	mat.opacityTexture = texture;
	mat.disableLighting = true;
	mat.useAlphaFromDiffuseTexture = true;
	const disc = B.MeshBuilder.CreatePlane("moon-phase-disc", { width: 22, height: 22 }, scene);
	disc.position = mesh.position.add(mesh.position.clone().normalize().scale(2.5));
	disc.billboardMode = B.Mesh.BILLBOARDMODE_ALL;
	disc.material = mat;
	disc.parent = group;
	disc.metadata = { body: { ...body, displayName: bodyName(body), layer: "body" } };
	host.pickMeshes.push(disc);
	host.registerFollowerMesh(disc, "Moon", (target) => target.position.clone().normalize().scale(2.5));
}

export function createEarthAnchorImpl(host: RendererHost, group: BabylonTransformNode): void {
	const B = requireBabylon();
	const body: CelestialItem = {
		id: "Earth",
		name: "Earth",
		displayName: "地球",
		layer: "body",
		type: "地球/观测点",
		altitudeAppa: -90,
		azimuth: 0,
		visible: false,
		horizonState: "脚下地球",
	};
	const mesh = B.MeshBuilder.CreateSphere("body-Earth", { diameter: 34, segments: 32 }, host.scene!);
	mesh.position = new B.Vector3(0, -BODY_RADIUS + 74, 0);
	mesh.material = host.createBodyMaterial(body);
	mesh.parent = group;
	mesh.metadata = { body };
	host.pickMeshes.push(mesh);
	host.bodyMeshes.Earth = mesh;
	host.bodyMeshes["地球"] = mesh;
	const label = host.createTextPlane("地球", 40, "#d8ecff", "rgba(0,0,0,0)");
	label.position = mesh.position.add(new B.Vector3(0, 26, 0));
	label.parent = group;
	label.billboardMode = B.Mesh.BILLBOARDMODE_ALL;
	label.metadata = { labelKind: "body" };
}

export function createBodiesImpl(host: RendererHost, bodies: CelestialItem[]): void {
	const B = requireBabylon();
	const group = host.makeGroup("body-layer");
	bodies.forEach((body) => {
		const id = body.id || "";
		const diameter = BODY_DIAMETERS[id] || 12;
		const mesh = B.MeshBuilder.CreateSphere(`body-${id}`, { diameter, segments: TEXTURED_BODY_IDS.has(id) ? 32 : 18 }, host.scene!);
		mesh.position = toSkyVector(body, BODY_RADIUS);
		mesh.material = host.createBodyMaterial(body);
		mesh.parent = group;
		mesh.metadata = { body: { ...body, displayName: bodyName(body), layer: "body" } };
		host.pickMeshes.push(mesh);
		if (id) host.bodyMeshes[id] = mesh;
		host.bodyMeshes[bodyName(body)] = mesh;
		host.registerProjectableMesh(mesh, body, BODY_RADIUS);
		host.createBodyHalo(mesh, body, group);
		if (id === "Moon") {
			host.createMoonPhaseDisc(body, mesh, group);
		}
		if (id === "Saturn") {
			host.createSaturnRing(mesh, group);
		}

		if (ALWAYS_LABELED_BODY_IDS.has(id)) {
			const labelSize = id === "Sun" || id === "Moon" ? 58 : 50;
			const labelOffset = id === "Sun" ? 38 : id === "Moon" ? 34 : 29;
			const labelColor = id === "Sun" ? "#ffe5a8" : id === "Moon" ? "#e9f4ff" : "#f4f7ff";
			const label = host.createTextPlane(bodyName(body), labelSize, labelColor, "rgba(0,0,0,0)");
			label.position = mesh.position.add(new B.Vector3(0, labelOffset, 0));
			label.parent = group;
			label.billboardMode = B.Mesh.BILLBOARDMODE_ALL;
			label.metadata = { labelKind: 'body', bodyMesh: mesh };
			host.registerFollowerMesh(label, id, () => new B.Vector3(0, labelOffset, 0));
		}
	});
}

export function setMagLimitImpl(host: RendererHost, magLimit: number | string): void {
	const B = requireBabylon();
	const next = Number(magLimit);
	host.magLimit = Number.isFinite(next) ? clamp(next, STAR_MAG_LIMIT_MIN, STAR_MAG_LIMIT_MAX) : STAR_MAG_LIMIT_MAX;
	if (host.starFullCatalog && host.magLimit > (host.starBuiltMagLimit || 0) + 1e-6 && !host.starBuildPending) {
		host.updateStars(host.starFullCatalog);
		return;
	}
	if (host.starPcs?.particles && host.starCatalog && host.starCatalog.length === host.starPcs.particles.length) {
		host.starCatalog.forEach((star, idx) => {
			const particle = host.starPcs!.particles[idx];
			if (!particle) return;
			const mag = Number(star.mag || 5);
			const b = Math.max(0.18, Math.min(1.0, 1.18 - mag / 6.5));
			const c = starTemperatureColor(star, b);
			const alpha = host.magVisible(mag) ? 1 : 0;
			particle.color = new B.Color4(c.r, c.g, c.b, alpha);
		});
		host.starPcs.setParticles?.();
	}
	if (host.starCatalog && host.starCatalog.length) {
		host.updateBrightStars(host.starCatalog);
	}
}

export function updateStarsImpl(host: RendererHost, starsInput: CelestialItem[]): void {
	if (!starsInput || !starsInput.length) return;
	const B = requireBabylon();
	host.starFullCatalog = starsInput;
	host.starIndex = buildStarIndex(starsInput);
	const stars =
		host.magLimit >= STAR_MAG_LIMIT_MAX
			? starsInput
			: starsInput.filter((s) => Number(s.mag || 5) <= host.magLimit + 1e-6);
	host.starCatalog = stars;
	host.starBuiltMagLimit = host.magLimit;

	if (host.starPcs?.particles && host.starPcs.particles.length === stars.length && host.starPcs.setParticles) {
		stars.forEach((star, idx) => {
			const particle = host.starPcs!.particles[idx];
			if (!particle) return;
			const mag = Number(star.mag || 5);
			particle.position = toSkyVector(star, STAR_RADIUS);
			const b = Math.max(0.18, Math.min(1.0, 1.18 - mag / 6.5));
			const c = starTemperatureColor(star, b);
			const alpha = host.magVisible(mag) ? 1 : 0;
			particle.color = new B.Color4(c.r, c.g, c.b, alpha);
		});
		host.starPcs.setParticles();
		host.updateBrightStars(stars);
		host.reprojectStarsToDisplayTime();
		return;
	}
	if (host.starBuildPending) return;

	const oldGroup = host.groups.find((group) => group.name.indexOf("stars-layer") === 0);
	if (oldGroup) {
		oldGroup.dispose(false, true);
		host.groups = host.groups.filter((group) => group !== oldGroup);
	}
	const group = host.makeGroup("stars-layer");
	const pcs = new B.PointsCloudSystem("star-point-cloud", 1.22, host.scene!);
	host.starBuildPending = true;
	pcs.addPoints(stars.length, (particle, idx) => {
		const star = stars[idx];
		const mag = Number(star.mag || 5);
		particle.position = toSkyVector(star, STAR_RADIUS);
		const b = Math.max(0.18, Math.min(1.0, 1.18 - mag / 6.5));
		const c = starTemperatureColor(star, b);
		const alpha = host.magVisible(mag) ? 1 : 0;
		particle.color = new B.Color4(c.r, c.g, c.b, alpha);
	});
	pcs
		.buildMeshAsync()
		.then((mesh) => {
			if (host.disposed || !host.scene) return;
			mesh.parent = group;
			mesh.isPickable = false;
			mesh.hasVertexAlpha = true;
			host.starPcs = pcs;
			host.starMesh = mesh;
			host.starCount = stars.length;
			host.starBuildPending = false;
			host.applyLayerVisibility();
			host.updateBrightStars(stars);
			host.reprojectStarsToDisplayTime();
		})
		.catch(() => {
			host.starBuildPending = false;
		});
}

export function reprojectStarsToDisplayTimeImpl(host: RendererHost): void {
	if (!host._lastProjectedTime || host.disposed || !host.scene) return;
	try {
		host.updateProjectedTime(host._lastProjectedTime, host._lastProjectedFields);
	} catch {
		// Projection errors do not block point-cloud construction.
	}
}

export function updateBrightStarsImpl(host: RendererHost, stars: CelestialItem[]): void {
	const B = requireBabylon();
	const oldGroup = host.groups.find((group) => group.name.indexOf("bright-stars-layer") === 0);
	if (oldGroup) {
		oldGroup.dispose(false, true);
		host.groups = host.groups.filter((group) => group !== oldGroup);
	}
	const group = host.makeGroup("bright-stars-layer");
	(stars || [])
		.filter((star) => Number(star.mag) <= 1.5 && host.magVisible(Number(star.mag)))
		.slice(0, 80)
		.forEach((star) => {
			const b = Math.max(0.35, Math.min(1.0, 1.18 - Number(star.mag || 0) / 6.5));
			const c = starTemperatureColor(star, b);
			const id = star.id || "";
			const mesh = B.MeshBuilder.CreateSphere(`bright-star-${id}`, { diameter: 2.4 + b * 4.4, segments: 8 }, host.scene!);
			mesh.position = toSkyVector(star, STAR_RADIUS + 2);
			mesh.material = host.material(`bright-star-mat-${id}`, new B.Color3(c.r, c.g, c.b), 0.88);
			mesh.parent = group;
			mesh.metadata = { body: { ...star, displayName: star.name || id, layer: "stars" } };
			host.pickMeshes.push(mesh);
			host.registerProjectableMesh(mesh, star, STAR_RADIUS + 2);
			if (star.name) host.bodyMeshes[star.name] = mesh;
			if (id) host.bodyMeshes[id] = mesh;
			if (Number(star.mag) <= 1.1 && id) {
				const halo = B.MeshBuilder.CreateSphere(`bright-star-halo-${id}`, { diameter: 8 + b * 12, segments: 12 }, host.scene!);
				halo.position.copyFrom(mesh.position);
				const haloMat = host.material(`bright-star-halo-mat-${id}`, new B.Color3(c.r, c.g, c.b), 0.1 + b * 0.08);
				haloMat.alphaMode = B.Engine.ALPHA_ADD;
				halo.material = haloMat;
				halo.parent = group;
				halo.isPickable = false;
				halo.renderingGroupId = 1;
				host.registerFollowerMesh(halo, id, () => B.Vector3.Zero());
			}
		});
	group.setEnabled(Boolean(host.layers && host.layers.stars));
}
