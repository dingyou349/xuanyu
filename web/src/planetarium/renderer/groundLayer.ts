// Ground horizon panorama, nadir cap, horizon mist, and terrain silhouettes.

import { HORIZON_PANORAMA_URL, LINE_RADIUS } from "../planetariumConstants";
import {
	NADIR_FADE_TOP,
	NADIR_PATCH,
	NADIR_SOLID_FROM,
	clamp,
	degToRad,
} from "../planetariumMath";
import { noise2, paintHorizonMistSurface } from "../planetariumTextures";
import {
	requireBabylon,
	type BabylonColor3,
	type BabylonMesh,
	type BabylonStandardMaterial,
	type BabylonTexture,
} from "../babylonTypes";
import { toSkyVector, type RendererHost } from "./rendererContext";

export function setGroundElementsEnabledImpl(host: RendererHost, enabled: boolean): void {
	const groundOn = enabled && Boolean(host.layers && host.layers.ground);
	host.groundOccluder?.setEnabled(false);
	host.horizonPanorama?.setEnabled(groundOn);
	host.horizonMist?.setEnabled(groundOn);
	(host.landscapeMeshes || []).forEach((mesh) => mesh.setEnabled(groundOn));
}

export function refreshGroundLayerImpl(host: RendererHost): void {
	host.setGroundElementsEnabled(host.viewMode === "ground");
	host.applyLabelVisibility();
	host.applyModeBoundVisibility();
}

export function updateGroundScenePositionImpl(host: RendererHost): void {
	if (host.viewMode !== "ground" || !host.camera) {
		return;
	}
	const position = host.cameraPosition(host.camera);
	[host.horizonPanorama, host.horizonMist].forEach((mesh) => {
		if (mesh) {
			mesh.position.x = position.x;
			mesh.position.z = position.z;
		}
	});
}

export function createGroundMaterialImpl(host: RendererHost): BabylonStandardMaterial {
	const B = requireBabylon();
	const mat = new B.StandardMaterial("ground-horizon-occluder-material", host.scene!);
	mat.disableLighting = true;
	mat.diffuseColor = new B.Color3(0.015, 0.014, 0.014);
	mat.emissiveColor = new B.Color3(0.015, 0.014, 0.014);
	mat.specularColor = B.Color3.Black();
	mat.backFaceCulling = false;
	mat.alpha = 0;
	return mat;
}

export function createHorizonPanoramaImpl(host: RendererHost): BabylonMesh {
	const B = requireBabylon();
	const scene = host.scene!;
	const radius = LINE_RADIUS - 18;
	const azSegments = 256;
	const altSegments = 56;
	const topAlt = 42;
	const bottomAlt = -72;
	const positions: number[] = [];
	const indices: number[] = [];
	const uvs: number[] = [];
	for (let y = 0; y <= altSegments; y += 1) {
		const v = y / altSegments;
		const altitudeAppa = topAlt + (bottomAlt - topAlt) * v;
		for (let x = 0; x <= azSegments; x += 1) {
			const u = x / azSegments;
			const position = toSkyVector({ azimuth: u * 360, altitudeAppa }, radius);
			positions.push(position.x, position.y, position.z);
			uvs.push(1 - u, v);
		}
	}
	for (let y = 0; y < altSegments; y += 1) {
		for (let x = 0; x < azSegments; x += 1) {
			const a = y * (azSegments + 1) + x;
			const b = a + 1;
			const c = a + azSegments + 1;
			const d = c + 1;
			indices.push(a, c, b, b, c, d);
		}
	}
	const mesh = new B.Mesh("horizon-panorama-layer", scene);
	const vertexData = new B.VertexData();
	vertexData.positions = positions;
	vertexData.indices = indices;
	vertexData.uvs = uvs;
	const normals: number[] = [];
	B.VertexData.ComputeNormals(positions, indices, normals);
	vertexData.normals = normals;
	vertexData.applyToMesh(mesh, true);
	mesh.isPickable = false;
	mesh.alwaysSelectAsActiveMesh = true;
	mesh.renderingGroupId = 1;

	host._horizonTopAlt = topAlt;
	host._horizonBottomAlt = bottomAlt;
	const mat = new B.StandardMaterial("horizon-panorama-material", scene);
	mat.disableLighting = true;
	mat.useAlphaFromDiffuseTexture = true;
	mat.diffuseColor = new B.Color3(0.52, 0.52, 0.5);
	mat.emissiveColor = new B.Color3(0.52, 0.52, 0.5);
	mat.specularColor = B.Color3.Black();
	mat.backFaceCulling = false;
	mat.disableDepthWrite = true;
	mat.disableDepthTest = true;
	mat.alphaMode = B.Engine.ALPHA_COMBINE;
	mesh.material = mat;
	host.applyHorizonTexture(mat);
	host.nadirCap = host.createNadirCap(mesh, radius);
	return mesh;
}

export function createNadirCapImpl(host: RendererHost, parent: BabylonMesh, radius: number): BabylonMesh {
	const B = requireBabylon();
	const rings = 16;
	const segs = 96;
	const positions: number[] = [];
	const colors: number[] = [];
	const uvs: number[] = [];
	const indices: number[] = [];
	const rim = radius * Math.cos(degToRad(NADIR_FADE_TOP));
	for (let r = 0; r <= rings; r += 1) {
		const alt = NADIR_FADE_TOP + (-90 - NADIR_FADE_TOP) * (r / rings);
		const k = clamp((NADIR_FADE_TOP - alt) / (NADIR_FADE_TOP - NADIR_SOLID_FROM), 0, 1);
		const a = k * k * (3 - 2 * k);
		for (let s = 0; s <= segs; s += 1) {
			const v = toSkyVector({ azimuth: (s / segs) * 360, altitudeAppa: alt }, radius);
			positions.push(v.x, v.y, v.z);
			colors.push(1, 1, 1, a);
			uvs.push(NADIR_PATCH.u + (v.x / rim) * NADIR_PATCH.du, NADIR_PATCH.v + (v.z / rim) * NADIR_PATCH.dv);
		}
	}
	for (let r = 0; r < rings; r += 1) {
		for (let s = 0; s < segs; s += 1) {
			const a = r * (segs + 1) + s;
			const c = a + segs + 1;
			indices.push(a, c, a + 1, a + 1, c, c + 1);
		}
	}
	const mesh = new B.Mesh("horizon-nadir-cap", host.scene!);
	const vertexData = new B.VertexData();
	vertexData.positions = positions;
	vertexData.indices = indices;
	vertexData.colors = colors;
	vertexData.uvs = uvs;
	vertexData.applyToMesh(mesh, true);
	mesh.hasVertexAlpha = true;
	mesh.parent = parent;
	mesh.isPickable = false;
	mesh.alwaysSelectAsActiveMesh = true;
	mesh.renderingGroupId = 2;
	mesh.alphaIndex = 0;
	const mat = new B.StandardMaterial("horizon-nadir-cap-material", host.scene!);
	const pm = parent.material;
	mat.disableLighting = true;
	mat.diffuseColor = pm && pm.diffuseColor ? pm.diffuseColor.clone() : new B.Color3(0.52, 0.52, 0.5);
	mat.emissiveColor = pm && pm.emissiveColor ? pm.emissiveColor.clone() : new B.Color3(0.52, 0.52, 0.5);
	mat.specularColor = B.Color3.Black();
	mat.backFaceCulling = false;
	mat.disableDepthWrite = true;
	mat.disableDepthTest = true;
	mesh.material = mat;
	host.shareNadirTexture(mat, pm && pm.diffuseTexture);
	return mesh;
}

export function shareNadirTextureImpl(
	mat: BabylonStandardMaterial | null | undefined,
	tex: BabylonTexture | null | undefined,
): void {
	if (!mat) return;
	mat.diffuseTexture = tex || null;
	mat.emissiveTexture = tex || null;
}

export function applyHorizonTextureImpl(host: RendererHost, mat?: BabylonStandardMaterial | null): void {
	const targetMat = mat || host.horizonPanorama?.material;
	if (!targetMat) return;
	const B = requireBabylon();
	targetMat.diffuseTexture?.dispose();
	const tex = new B.Texture(HORIZON_PANORAMA_URL, host.scene!, true, false, B.Texture.TRILINEAR_SAMPLINGMODE);
	tex.hasAlpha = true;
	tex.wrapU = B.Texture.WRAP_ADDRESSMODE;
	tex.wrapV = B.Texture.CLAMP_ADDRESSMODE;
	targetMat.diffuseTexture = tex;
	targetMat.emissiveTexture = tex;
	targetMat.opacityTexture = tex;
	if (host.nadirCap) {
		host.shareNadirTexture(host.nadirCap.material, tex);
	}
}

export function createHorizonMistImpl(host: RendererHost): BabylonMesh {
	const B = requireBabylon();
	const scene = host.scene!;
	const mesh = B.MeshBuilder.CreateCylinder(
		"horizon-mist-layer",
		{
			diameter: LINE_RADIUS * 2.62,
			height: 260,
			tessellation: 192,
			subdivisions: 1,
			cap: B.Mesh.NO_CAP,
			sideOrientation: B.Mesh.BACKSIDE,
		},
		scene,
	);
	mesh.position.y = 18;
	mesh.isPickable = false;
	mesh.alwaysSelectAsActiveMesh = true;
	mesh.renderingGroupId = 1;

	const texture = new B.DynamicTexture("horizon-mist-texture", { width: 1024, height: 256 }, scene, true);
	texture.hasAlpha = true;
	host.horizonMistTexture = texture;
	paintHorizonMistSurface(texture.getContext(), 1024, 256, {
		glow: [0.28, 0.38, 0.65],
		clear: [0.008, 0.012, 0.028],
		mistAlpha: 0.14,
	});
	texture.update(false);

	const mat = new B.StandardMaterial("horizon-mist-material", scene);
	mat.disableLighting = true;
	mat.diffuseTexture = texture;
	mat.emissiveTexture = texture;
	mat.opacityTexture = texture;
	mat.useAlphaFromDiffuseTexture = true;
	mat.diffuseColor = B.Color3.White();
	mat.emissiveColor = B.Color3.White();
	mat.specularColor = B.Color3.Black();
	mat.backFaceCulling = false;
	mat.disableDepthWrite = true;
	mat.disableDepthTest = true;
	mat.alpha = 0.82;
	mesh.material = mat;
	return mesh;
}

export function createTerrainBandImpl(
	host: RendererHost,
	name: string,
	radius: number,
	bottomAlt: number,
	topBaseAlt: number,
	amplitude: number,
	color: BabylonColor3,
): BabylonMesh {
	const B = requireBabylon();
	const scene = host.scene!;
	const segments = 192;
	const positions: number[] = [];
	const indices: number[] = [];
	for (let i = 0; i <= segments; i += 1) {
		const azimuth = (i / segments) * 360;
		const wave =
			Math.sin(degToRad(azimuth * 1.15)) * amplitude * 0.42 +
			Math.sin(degToRad(azimuth * 2.4 + 38)) * amplitude * 0.24 +
			Math.sin(degToRad(azimuth * 4.2 + 114)) * amplitude * 0.08;
		const softness = (noise2(Math.floor(i / 4), 21, radius) - 0.5) * amplitude * 0.18;
		const topAlt = clamp(topBaseAlt + wave + softness, topBaseAlt - amplitude * 0.45, topBaseAlt + amplitude * 0.58);
		const top = toSkyVector({ azimuth, altitudeAppa: topAlt }, radius);
		const bottom = toSkyVector({ azimuth, altitudeAppa: bottomAlt }, radius);
		positions.push(top.x, top.y, top.z, bottom.x, bottom.y, bottom.z);
		if (i < segments) {
			const a = i * 2;
			indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
		}
	}
	const mesh = new B.Mesh(name, scene);
	const vertexData = new B.VertexData();
	vertexData.positions = positions;
	vertexData.indices = indices;
	const normals: number[] = [];
	B.VertexData.ComputeNormals(positions, indices, normals);
	vertexData.normals = normals;
	vertexData.applyToMesh(mesh, true);
	mesh.isPickable = false;
	mesh.alwaysSelectAsActiveMesh = true;
	mesh.renderingGroupId = 0;
	const mat = new B.StandardMaterial(`${name}-material`, scene);
	mat.disableLighting = true;
	mat.diffuseColor = color;
	mat.emissiveColor = color;
	mat.specularColor = B.Color3.Black();
	mat.backFaceCulling = false;
	mesh.material = mat;
	return mesh;
}

export function createHorizonLandscapeImpl(host: RendererHost): BabylonMesh[] {
	const B = requireBabylon();
	const ridge = createTerrainBandImpl(host, "distant-ridge-silhouette", LINE_RADIUS - 36, -14, 0.15, 1.25, new B.Color3(0.025, 0.052, 0.046));
	const nearRidge = createTerrainBandImpl(host, "near-field-silhouette", LINE_RADIUS - 62, -16, -0.8, 0.68, new B.Color3(0.018, 0.038, 0.03));
	return [ridge, nearRidge];
}
