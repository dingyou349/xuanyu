// Strict structural types for the runtime-loaded global BABYLON namespace.

import type {
	BabylonAnimationNamespace,
	BabylonDynamicTextureConstructor,
	BabylonFresnelParameters,
	BabylonMesh,
	BabylonMeshBuilder,
	BabylonMeshConstructor,
	BabylonPointerInfo,
	BabylonPointsCloudSystem,
	BabylonStandardMaterial,
	BabylonTextureConstructor,
	BabylonTransformNode,
	BabylonVertexDataConstructor,
} from "./babylonMeshTypes";

export type {
	BabylonAnimationNamespace,
	BabylonBoundingInfo,
	BabylonCloudPoint,
	BabylonDynamicTexture,
	BabylonDynamicTextureConstructor,
	BabylonFresnelParameters,
	BabylonMesh,
	BabylonMeshBuilder,
	BabylonMeshConstructor,
	BabylonMeshMetadata,
	BabylonPointerInfo,
	BabylonPointsCloudSystem,
	BabylonStandardMaterial,
	BabylonTexture,
	BabylonTextureConstructor,
	BabylonTransformNode,
	BabylonVertexData,
	BabylonVertexDataConstructor,
} from "./babylonMeshTypes";

export interface BabylonVector3 {
	x: number;
	y: number;
	z: number;
	set(x: number, y: number, z: number): BabylonVector3;
	clone(): BabylonVector3;
	copyFrom(source: BabylonVector3): BabylonVector3;
	normalize(): BabylonVector3;
	length(): number;
	scale(factor: number): BabylonVector3;
	add(other: BabylonVector3): BabylonVector3;
	subtract(other: BabylonVector3): BabylonVector3;
}

export interface BabylonVector3Constructor {
	new (x?: number, y?: number, z?: number): BabylonVector3;
	Zero(): BabylonVector3;
	Lerp(start: BabylonVector3, end: BabylonVector3, amount: number): BabylonVector3;
	Cross(left: BabylonVector3, right: BabylonVector3): BabylonVector3;
	Dot(left: BabylonVector3, right: BabylonVector3): number;
	TransformCoordinates(vector: BabylonVector3, transformation: BabylonMatrix): BabylonVector3;
	Project(
		vector: BabylonVector3,
		world: BabylonMatrix,
		transform: BabylonMatrix,
		viewport: BabylonViewport,
	): BabylonVector3;
}

export interface BabylonColor3 {
	r: number;
	g: number;
	b: number;
	clone(): BabylonColor3;
	scale(factor: number): BabylonColor3;
	toHexString(): string;
}

export interface BabylonColor3Constructor {
	new (r?: number, g?: number, b?: number): BabylonColor3;
	White(): BabylonColor3;
	Black(): BabylonColor3;
}

export interface BabylonColor4 {
	r: number;
	g: number;
	b: number;
	a: number;
}

export interface BabylonColor4Constructor {
	new (r?: number, g?: number, b?: number, a?: number): BabylonColor4;
}

export interface BabylonMatrix {
	readonly m?: Float32Array | number[];
}

export interface BabylonMatrixConstructor {
	Identity(): BabylonMatrix;
	FromXYZAxes(xaxis: BabylonVector3, yaxis: BabylonVector3, zaxis: BabylonVector3): BabylonMatrix;
}

export interface BabylonQuaternion {
	x: number;
	y: number;
	z: number;
	w: number;
}

export interface BabylonQuaternionConstructor {
	new (x?: number, y?: number, z?: number, w?: number): BabylonQuaternion;
	FromRotationMatrixToRef(matrix: BabylonMatrix, result: BabylonQuaternion): BabylonQuaternion;
}

export interface BabylonViewport {
	toGlobal(renderWidth: number, renderHeight: number): BabylonViewport;
}

export interface BabylonRay {
	origin: BabylonVector3;
	direction: BabylonVector3;
}

export interface BabylonCameraInputs {
	removeByType?(typeName: string): void;
	clear?(): void;
}

export interface BabylonCamera {
	minZ: number;
	maxZ: number;
	fov: number;
	position: BabylonVector3;
	globalPosition?: BabylonVector3;
	rotation: BabylonVector3;
	target?: BabylonVector3;
	lockedTarget: BabylonMesh | BabylonTransformNode | null;
	viewport?: BabylonViewport;
	inputs?: BabylonCameraInputs;
	alpha?: number;
	beta?: number;
	radius?: number;
	setTarget?(target: BabylonVector3): void;
	getForwardRay?(length?: number): BabylonRay;
	attachControl?(element: HTMLCanvasElement, noPreventDefault?: boolean): void;
	detachControl?(element?: HTMLCanvasElement): void;
}

export interface BabylonFreeCamera extends BabylonCamera {
	inertia: number;
	angularSensibility: number;
	speed: number;
	setTarget(target: BabylonVector3): void;
}

export interface BabylonArcRotateCamera extends BabylonCamera {
	alpha: number;
	beta: number;
	radius: number;
	lowerRadiusLimit: number;
	upperRadiusLimit: number;
	wheelPrecision: number;
	panningSensibility: number;
	target: BabylonVector3;
}

export interface BabylonSceneInputManager {
	_updatePointerPosition?(evt: PointerEvent): void;
	_pointerX: number;
	_pointerY: number;
	_unTranslatedPointerX: number;
	_unTranslatedPointerY: number;
}

export interface BabylonScene {
	clearColor: BabylonColor4;
	ambientColor: BabylonColor3;
	activeCamera: BabylonCamera | null;
	meshes: BabylonMesh[];
	pointerX: number;
	pointerY: number;
	animatables?: unknown[];
	_inputManager?: BabylonSceneInputManager;
	onPointerObservable: {
		add(callback: (pointerInfo: BabylonPointerInfo) => void): void;
	};
	createPickingRay(x: number, y: number, world: BabylonMatrix, camera: BabylonCamera): BabylonRay;
	getTransformMatrix(): BabylonMatrix;
	render(): void;
	dispose(): void;
}

export interface BabylonEngineOptions {
	preserveDrawingBuffer?: boolean;
	stencil?: boolean;
	antialias?: boolean;
	powerPreference?: string;
	adaptToDeviceRatio?: boolean;
}

export interface BabylonEngine {
	setHardwareScalingLevel(level: number): void;
	resize(): void;
	runRenderLoop(renderFunction: () => void): void;
	stopRenderLoop(renderFunction?: () => void): void;
	getFps(): number;
	getRenderWidth(): number;
	getRenderHeight(): number;
	dispose(): void;
}

export interface BabylonEngineConstructor {
	new (canvas: HTMLCanvasElement, antialias?: boolean, options?: BabylonEngineOptions): BabylonEngine;
	ALPHA_COMBINE: number;
	ALPHA_ADD: number;
}

export interface BabylonNamespace {
	Engine: BabylonEngineConstructor;
	Scene: new (engine: BabylonEngine) => BabylonScene;
	Vector3: BabylonVector3Constructor;
	Color3: BabylonColor3Constructor;
	Color4: BabylonColor4Constructor;
	Matrix: BabylonMatrixConstructor;
	Quaternion: BabylonQuaternionConstructor;
	UniversalCamera?: new (name: string, position: BabylonVector3, scene: BabylonScene) => BabylonFreeCamera;
	FreeCamera: new (name: string, position: BabylonVector3, scene: BabylonScene) => BabylonFreeCamera;
	ArcRotateCamera: new (
		name: string,
		alpha: number,
		beta: number,
		radius: number,
		target: BabylonVector3,
		scene: BabylonScene,
	) => BabylonArcRotateCamera;
	HemisphericLight: new (
		name: string,
		direction: BabylonVector3,
		scene: BabylonScene,
	) => { intensity: number; dispose?(): void };
	TransformNode: new (name: string, scene: BabylonScene) => BabylonTransformNode;
	Mesh: BabylonMeshConstructor;
	VertexData: BabylonVertexDataConstructor;
	MeshBuilder: BabylonMeshBuilder;
	StandardMaterial: new (name: string, scene: BabylonScene) => BabylonStandardMaterial;
	FresnelParameters?: new () => BabylonFresnelParameters;
	Texture: BabylonTextureConstructor;
	DynamicTexture: BabylonDynamicTextureConstructor;
	PointsCloudSystem: new (name: string, pointSize: number, scene: BabylonScene) => BabylonPointsCloudSystem;
	PointerEventTypes: { POINTERPICK: number; POINTERTAP: number };
	Animation: BabylonAnimationNamespace;
}

export interface BabylonWindow extends Window {
	BABYLON?: BabylonNamespace;
	__horosaPlanetariumPerf?: Array<Record<string, unknown>>;
}

export function getBabylon(): BabylonNamespace | null {
	if (typeof window === "undefined") return null;
	return (window as BabylonWindow).BABYLON ?? null;
}

export function requireBabylon(): BabylonNamespace {
	const babylon = getBabylon();
	if (!babylon) {
		throw new Error("BABYLON runtime is not loaded");
	}
	return babylon;
}
