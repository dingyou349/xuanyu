// Babylon mesh, material, texture, vertex-data, point-cloud, pointer, and animation interfaces.

import type {
	BabylonCamera,
	BabylonColor3,
	BabylonColor4,
	BabylonMatrix,
	BabylonQuaternion,
	BabylonScene,
	BabylonVector3,
} from "./babylonTypes";
import type { CelestialItem, PlanetariumLayerKey } from "./planetariumTypes";

export interface BabylonFresnelParameters {
	bias: number;
	power: number;
	leftColor: BabylonColor3;
	rightColor: BabylonColor3;
	isEnabled: boolean;
}

export interface BabylonTexture {
	hasAlpha: boolean;
	wrapU: number;
	wrapV: number;
	anisotropicFilteringLevel: number;
	updateSamplingMode?(samplingMode: number): void;
	dispose(): void;
}

export interface BabylonTextureConstructor {
	new (
		url: string,
		scene: BabylonScene,
		noMipmap?: boolean,
		invertY?: boolean,
		samplingMode?: number,
	): BabylonTexture;
	TRILINEAR_SAMPLINGMODE: number;
	WRAP_ADDRESSMODE: number;
	CLAMP_ADDRESSMODE: number;
}

export interface BabylonDynamicTexture extends BabylonTexture {
	getContext(): CanvasRenderingContext2D;
	update(invertY?: boolean): void;
}

export interface BabylonDynamicTextureConstructor {
	new (
		name: string,
		options: { width: number; height: number } | number,
		scene: BabylonScene,
		generateMipMaps?: boolean,
	): BabylonDynamicTexture;
}

export interface BabylonStandardMaterial {
	disableLighting: boolean;
	disableDepthWrite: boolean;
	disableDepthTest: boolean;
	backFaceCulling: boolean;
	diffuseTexture: BabylonTexture | null;
	emissiveTexture: BabylonTexture | null;
	opacityTexture: BabylonTexture | null;
	useAlphaFromDiffuseTexture: boolean;
	diffuseColor: BabylonColor3;
	emissiveColor: BabylonColor3;
	specularColor: BabylonColor3;
	alpha: number;
	alphaMode: number;
	emissiveFresnelParameters?: BabylonFresnelParameters;
	diffuseFresnelParameters?: BabylonFresnelParameters;
	dispose?(): void;
}

export interface BabylonMeshMetadata {
	body?: CelestialItem;
	labelKind?: string;
	layerKind?: string;
	layerKey?: PlanetariumLayerKey;
	gridKey?: PlanetariumLayerKey;
	baseAlpha?: number;
	lodFine?: boolean;
	poleId?: string;
	enclosure?: string;
	label?: string;
	bodyMesh?: BabylonMesh;
	groundAnchor?: BabylonMesh;
}

export interface BabylonTransformNode {
	name: string;
	position: BabylonVector3;
	scaling: BabylonVector3;
	billboardMode: number;
	setEnabled(value: boolean): void;
	isEnabled(): boolean;
	getChildMeshes(): BabylonMesh[];
	dispose(doNotRecurse?: boolean, disposeMaterialAndTextures?: boolean): void;
}

export interface BabylonBoundingInfo {
	boundingSphere: { radius: number };
}

export interface BabylonMesh {
	name: string;
	position: BabylonVector3;
	rotation: BabylonVector3;
	rotationQuaternion: BabylonQuaternion | null;
	scaling: BabylonVector3;
	parent: BabylonTransformNode | BabylonMesh | null;
	material: BabylonStandardMaterial | null;
	isVisible: boolean;
	isPickable: boolean;
	alwaysSelectAsActiveMesh: boolean;
	infiniteDistance: boolean;
	renderingGroupId: number;
	alphaIndex: number;
	hasVertexAlpha: boolean;
	billboardMode: number;
	alpha: number;
	color?: BabylonColor3;
	metadata: BabylonMeshMetadata | null;
	setEnabled(value: boolean): void;
	isEnabled(): boolean;
	isDisposed?(): boolean;
	getAbsolutePosition?(): BabylonVector3;
	getWorldMatrix(): BabylonMatrix;
	getBoundingInfo(): BabylonBoundingInfo;
	dispose(doNotRecurse?: boolean, disposeMaterialAndTextures?: boolean): void;
}

export interface BabylonMeshConstructor {
	new (name: string, scene: BabylonScene): BabylonMesh;
	BACKSIDE: number;
	NO_CAP: number;
	BILLBOARDMODE_ALL: number;
}

export interface BabylonVertexData {
	positions: number[];
	indices: number[];
	normals: number[];
	colors: number[];
	uvs: number[];
	applyToMesh(mesh: BabylonMesh, updatable?: boolean): void;
}

export interface BabylonVertexDataConstructor {
	new (): BabylonVertexData;
	ComputeNormals(positions: number[], indices: number[], normals: number[]): void;
}

export interface BabylonMeshBuilder {
	CreateSphere(
		name: string,
		options: { diameter: number; segments?: number; sideOrientation?: number },
		scene: BabylonScene,
	): BabylonMesh;
	CreateTorus(
		name: string,
		options: { diameter: number; thickness: number; tessellation?: number },
		scene: BabylonScene,
	): BabylonMesh;
	CreateGround(
		name: string,
		options: { width: number; height: number; subdivisions?: number },
		scene: BabylonScene,
	): BabylonMesh;
	CreateCylinder(
		name: string,
		options: {
			diameter: number;
			height: number;
			tessellation?: number;
			subdivisions?: number;
			cap?: number;
			sideOrientation?: number;
		},
		scene: BabylonScene,
	): BabylonMesh;
	CreatePlane(
		name: string,
		options: { width: number; height: number },
		scene: BabylonScene,
	): BabylonMesh;
	CreateLines(
		name: string,
		options: { points: BabylonVector3[]; updatable?: boolean; instance?: BabylonMesh },
		scene?: BabylonScene,
	): BabylonMesh;
}

export interface BabylonCloudPoint {
	position: BabylonVector3;
	color: BabylonColor4;
}

export interface BabylonPointsCloudSystem {
	particles: BabylonCloudPoint[];
	addPoints(count: number, pointFunction: (particle: BabylonCloudPoint, index: number) => void): void;
	buildMeshAsync(): Promise<BabylonMesh>;
	setParticles(): void;
}

export interface BabylonPointerInfo {
	type: number;
	pickInfo?: { pickedMesh?: BabylonMesh | null } | null;
}

export interface BabylonAnimationNamespace {
	ANIMATIONLOOPMODE_CONSTANT: number;
	CreateAndStartAnimation(
		name: string,
		target: BabylonMesh | BabylonStandardMaterial,
		targetProperty: string,
		framePerSecond: number,
		totalFrame: number,
		from: BabylonVector3 | number,
		to: BabylonVector3 | number,
		loopMode: number,
		easingFunction?: unknown,
		onAnimationEnd?: () => void,
	): void;
}

export interface BabylonSceneRaySupport {
	createPickingRay(x: number, y: number, world: BabylonMatrix, camera: BabylonCamera): {
		origin: BabylonVector3;
		direction: BabylonVector3;
	};
}
