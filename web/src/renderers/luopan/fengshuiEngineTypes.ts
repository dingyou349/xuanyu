/**
 * 风水画布引擎实例与视图模型类型定义，以及纳气判定前置条件计算。
 */

export interface MarkerTypeOption {
  id: string;
  label: string;
  category?: string;
}

export interface BaguaMarkerTypeOption {
  id: string;
  label: string;
  kind: "member" | "feature" | string;
  color?: string;
}

export interface DiskSkinOption {
  key: string;
  label: string;
}

export interface NaqiSectorInfo {
  name: string;
}

export interface NaqiHarmItem {
  label?: string;
  affect?: string;
}

export interface NaqiMarkerEval {
  id: string;
  label: string;
  type: string;
  color?: string;
  category?: string;
  sector?: NaqiSectorInfo | null;
  actual?: string;
  center?: boolean;
  kitchen?: boolean;
  ok?: boolean;
  harm?: NaqiHarmItem | null;
  facingAngle?: number | null;
}

export interface NaqiProbeItem {
  label: string;
  sectorName: string;
  windOrWater?: string;
}

export interface NaqiRemedyGroup {
  items: string[];
}

export interface NaqiEvaluation {
  score: number;
  grade: string;
  markers?: NaqiMarkerEval[];
  dragonTiger?: { pattern: string; text: string } | null;
  dragonTigerHint?: string | null;
  houseHarms?: NaqiHarmItem[];
  probe?: { centerLabel: string; items: NaqiProbeItem[] } | null;
  remedies?: NaqiRemedyGroup[];
}

export interface BaguaMemberText {
  xiang?: string;
  marriage?: string;
  career?: string;
  health?: string;
  advice?: string;
  footer?: string;
}

export interface BaguaMemberEval {
  id: string;
  role: string;
  benmingGua: string;
  roomGua?: string;
  roomDir?: string;
  hex?: { name: string } | null;
  meta?: { tag?: string } | null;
  text?: BaguaMemberText | null;
  timing?: { window?: string } | null;
  rankShift?: { dir?: string; years?: number | string } | null;
  shenxing?: { same?: boolean } | null;
}

export interface BaguaFeatureEval {
  id: string;
  label: string;
  color?: string;
  gua?: string;
  roomDir?: string;
  family?: string;
  judge?: { text?: string } | null;
}

export interface BaguaEvaluation {
  members?: BaguaMemberEval[];
  features?: BaguaFeatureEval[];
}

export interface FengshuiEngineVm {
  techMode?: "naqi" | "bagua" | string;
  imgLoaded?: boolean;
  rectActive?: boolean;
  rectRotation?: number;
  unitAzimuth?: string | number | null;
  doorImageAngle?: string | number | null;
  doorAngle?: string | number | null;
  unitAngleText?: string;
  doorAngleText?: string;
  diskRotationText?: string;
  diskSkin?: string;
  markerType?: string;
  globalAlpha?: number;
  diskScale?: number;
  diskCenterMode?: string;
  periodMode?: string;
  baguaOrient?: string | number | null;
  canUndo?: boolean;
  canRedo?: boolean;
  panMode?: boolean;
  snapEnabled?: boolean;
  zoomPct?: number;
  status?: string;
  summary?: string;
  currentFilter?: string;
  selectedMarkerId?: string | null;
  naqi?: NaqiEvaluation | null;
  bagua?: BaguaEvaluation | null;
}

export interface FengshuiEngineImageLike {
  naturalWidth?: number;
  width?: number;
  naturalHeight?: number;
  height?: number;
  src?: string;
}

export interface FengshuiEngineInstance {
  img?: FengshuiEngineImageLike | null;
  panMode?: boolean;
  selectedMarkerId?: string | null;
  setTechMode(mode: string): void;
  setDiskSkin(skin: string): void;
  resize(): void;
  destroy(): void;
  handleKey(event: KeyboardEvent | { key: string }): void;
  buildAiSnapshotText(): string;
  buildNeijuGeoInput(): unknown;
  loadImageFile(file: File): void;
  togglePan(): void;
  toggleSnap(): void;
  zoomIn(): void;
  zoomOut(): void;
  resetView(): void;
  startDrawRect(): void;
  resetRect(): void;
  setRectRotation(value: string): void;
  startDrawDoor(): void;
  startBaguaNorth(): void;
  startPlaceMarker(): void;
  addMarkerAt(point: { x: number; y: number }): void;
  startStoveFacing(markerId: string | null | undefined): void;
  setStatus(status: string): void;
  emit(): void;
  undo(): void;
  redo(): void;
  exportPng(): void;
  exportReportPng(): void;
  exportReportPdf(): void;
  setUnitAngle(value: string): void;
  setDoorAngle(value: string): void;
  setMarkerType(markerType: string): void;
  clearMarkers(): void;
  setOpacity(value: string): void;
  setDiskScale(value: string): void;
  setDiskCenterMode(mode: string): void;
  setPeriodMode(mode: string): void;
  setBaguaOrient(value: string): void;
  setFilter(filter: string): void;
  selectMarker(markerId: string): void;
  deleteMarker(markerId: string): void;
  _onMouseDown(event: { clientX: number; clientY: number; button: number; shiftKey: boolean }): void;
}

/** 角度是否已设置（0° 是合法值，不能按 truthy 判断）。 */
export function hasAngleValue(v: unknown): boolean {
  if (v === null || v === undefined || v === "") return false;
  const n = Number(v);
  return Number.isFinite(n);
}

export interface NaqiPrerequisite {
  na: NaqiEvaluation | null;
  rectDone: boolean;
  markerCount: number;
  unitSet: boolean;
  doorSet: boolean;
  missing: string[];
  /** 真实评分/评级的前置：纳气盘（房屋框）+ 标记 + 门向（单元门/入户门两角）。 */
  ready: boolean;
}

/**
 * 纳气判定输入门槛（严禁以空盘默认 100 分/「吉」冒充真实结果）。
 * 原版 scoreNaqi 在零标记时恒为 100 分，因此必须由 UI 先确认输入齐全。
 */
export function naqiPrerequisite(vm: FengshuiEngineVm | null): NaqiPrerequisite {
  const na = vm?.naqi || null;
  const rectDone = Boolean(vm?.rectActive);
  const markerCount = Array.isArray(na?.markers) ? na.markers.length : 0;
  const unitSet = hasAngleValue(vm?.unitAzimuth);
  const doorSet = hasAngleValue(vm?.doorImageAngle);
  const missing: string[] = [];
  if (!rectDone) missing.push("框选房屋（完成纳气盘）");
  if (markerCount === 0) missing.push("放置至少一个门窗灶水标记");
  if (!unitSet) missing.push("单元门真北角度");
  if (!doorSet) missing.push("入户门方向");
  return {
    na,
    rectDone,
    markerCount,
    unitSet,
    doorSet,
    missing,
    ready: rectDone && markerCount > 0 && unitSet && doorSet,
  };
}
