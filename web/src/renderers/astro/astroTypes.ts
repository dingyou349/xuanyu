import type { AstroSettings } from "./AstroSettingsSidebar";
import type { AspectDisplaySelection } from "./astroWheelMath";
import type { HoraryOverlayConfig } from "./AstroWheelSvgOverlays";

export type AstroRecord = Record<string, unknown>;

export function asRecord(value: unknown): AstroRecord {
  if (value && typeof value === "object" && !Array.isArray(value)) {
    return value as AstroRecord;
  }
  return {};
}

export function asNullableRecord(value: unknown): AstroRecord | null {
  if (value && typeof value === "object" && !Array.isArray(value)) {
    return value as AstroRecord;
  }
  return null;
}

export function asArray<T = unknown>(value: unknown): T[] {
  return Array.isArray(value) ? (value as T[]) : [];
}

export function asString(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value : fallback;
}

export function asFiniteNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

export function asBoolean(value: unknown): boolean | null {
  return typeof value === "boolean" ? value : null;
}

export function asHouseSystemInput(value: unknown): string | number | undefined {
  return typeof value === "string" || typeof value === "number" ? value : undefined;
}

export interface AstroHouseLike {
  id?: string;
  lon: number;
  sign?: string;
  signlon?: number;
  house?: number | string | null;
  num?: number;
  size?: number;
  ra?: number;
  [key: string]: unknown;
}

export interface AstroRawObjectLike {
  id?: string;
  name?: string;
  lon?: number;
  poslon?: number;
  sign?: string;
  signlon?: number;
  house?: number | string | null;
  movedir?: string;
  lonspeed?: number;
  ra?: number;
  su28?: string;
  rulership?: unknown;
  dignities?: unknown;
  [key: string]: unknown;
}

export type AstroMotionState = "retrograde" | "direct" | "stationary" | "unknown";

export interface AstroWheelPlanet extends AstroRawObjectLike {
  id: string;
  lon: number;
  poslon: number;
  zh: string;
  glyph: string;
  glyphIsLabel: boolean;
  sign: string;
  signZh: string;
  signGlyph: string;
  signSym: string;
  signColor: string;
  deg: number;
  min: number;
  isRetrograde: boolean;
  motionState: AstroMotionState;
  house: number | null;
}

export interface AstroAspectBucketEntry {
  id?: string;
  target?: string;
  p2?: string;
  asp?: number | string;
  deg?: number | string;
  aspectDeg?: number | string;
  delta?: number;
  orb?: number;
  phase?: string;
  [key: string]: unknown;
}

export interface AstroNormalAspBuckets {
  Exact?: AstroAspectBucketEntry[];
  Applicative?: AstroAspectBucketEntry[];
  Separative?: AstroAspectBucketEntry[];
  Obvious?: AstroAspectBucketEntry[];
  None?: AstroAspectBucketEntry[];
  [key: string]: unknown;
}

export interface AstroFixedStarEntry {
  name?: string;
  ra?: number;
  lon?: number;
  [key: string]: unknown;
}

export interface AstroWheelAngleInfo {
  lon: number;
  deg: number;
  min: number;
  sign: {
    id: string;
    zh: string;
    glyph: string;
    sym: string;
    color: string;
    element: string;
  };
}

export interface AstroWheelSettings extends Partial<AstroSettings> {
  referencePalette?: boolean;
  referenceAspects?: AspectDisplaySelection;
  aspectSelection?: AspectDisplaySelection;
  showBounds?: boolean;
  showCuspDegrees?: boolean;
  referenceAngleLines?: boolean;
  boundsColorWithSign?: boolean;
  referencePointStyle?: { colorWithSign: boolean; textForward: boolean };
  zodiacBand?: boolean;
  zodiacHighlightSign?: string | null;
  horaryOverlay?: HoraryOverlayConfig | null;
  showSu28Text?: boolean;
  showSu27?: boolean;
  showAngularTriad?: boolean;
  showCenterHours?: boolean;
  showCenterRamc?: boolean;
  outerDegreeTicks?: boolean;
  innerDegreeTicks?: boolean;
  zodiacBandRulers?: boolean;
  zodiacBandTriplicity?: boolean;
  showDegrees?: boolean;
  showAngles?: boolean;
  includeAxisObjects?: boolean;
  keyPlanets?: string[];
  colorWithSign?: boolean;
  visibleStars?: string[];
  visibleLots?: string[];
}

export function extractAstroEnvelope(chartData: unknown): {
  envelope: AstroRecord;
  result: AstroRecord;
  chart: AstroRecord;
  params: AstroRecord;
} {
  const envelope = asRecord(chartData);
  const result = asRecord(envelope.result);
  const chart = asRecord(result.chart);
  const params = asNullableRecord(envelope.params) ?? asRecord(result.params);
  return { envelope, result, chart, params };
}

export function extractRawObjects(result: AstroRecord, chart: AstroRecord): AstroRawObjectLike[] {
  if (Array.isArray(chart.objects)) {
    return chart.objects.filter((item): item is AstroRawObjectLike => Boolean(item && typeof item === "object"));
  }
  const planetsMap = asNullableRecord(result.planets);
  if (planetsMap) {
    return Object.values(planetsMap).filter(
      (item): item is AstroRawObjectLike => Boolean(item && typeof item === "object"),
    );
  }
  return [];
}

export function extractRawHouses(result: AstroRecord, chart: AstroRecord): AstroHouseLike[] {
  const raw =
    Array.isArray(chart.houses) && chart.houses.length > 0
      ? chart.houses
      : Array.isArray(result.houses) && result.houses.length > 0
        ? result.houses
        : [];
  return raw.filter((item): item is AstroHouseLike => Boolean(item && typeof item === "object"));
}
