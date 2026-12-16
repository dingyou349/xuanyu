export type ObservationDimensionId =
  | "personality"
  | "fortune"
  | "career"
  | "love"
  | "almanac";

export type ObservationDestination =
  | { view: "birth" }
  | { view: "fortune" | "almanac"; date: string; zone: string };

export interface ObservationTraceTarget {
  kind: string;
  menuId: string;
  subtabId?: string;
  destination?: ObservationDestination;
  /** 来源技法名称，如「八字 · 格局用神」「紫微 · 官禄宫」 */
  sourceLabel: string;
  /** 命盘锚点摘要，如「乙木日主 · 食神格」 */
  anchorNote: string;
  dimensionId: ObservationDimensionId;
  dimensionTitle: string;
}

export interface ObservationReturnState {
  trace: ObservationTraceTarget;
  pickedDate?: string;
  openDimension?: ObservationDimensionId | null;
  savedAt: number;
}

const OBSERVATION_RETURN_KEY = "xuanyu.observation.return.v1";

const VALID_DIMENSIONS = new Set<ObservationDimensionId>([
  "personality",
  "fortune",
  "career",
  "love",
  "almanac",
]);

function isValidReturnState(value: unknown): value is ObservationReturnState {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Partial<ObservationReturnState>;
  const trace = candidate.trace;
  if (!trace || typeof trace !== "object") return false;
  if (typeof trace.kind !== "string" || typeof trace.menuId !== "string") return false;
  if (typeof trace.sourceLabel !== "string" || !VALID_DIMENSIONS.has(trace.dimensionId)) return false;
  return true;
}

function saveObservationReturnState(state: ObservationReturnState): void {
  try {
    sessionStorage.setItem(OBSERVATION_RETURN_KEY, JSON.stringify(state));
  } catch {
    // 会话存储不可用时静默跳过，不影响正常导航
  }
}

function peekObservationReturnState(): ObservationReturnState | null {
  try {
    const raw = sessionStorage.getItem(OBSERVATION_RETURN_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    return isValidReturnState(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

function consumeObservationReturnState(): ObservationReturnState | null {
  const state = peekObservationReturnState();
  clearObservationReturnState();
  return state;
}

export function clearObservationReturnState(): void {
  try {
    sessionStorage.removeItem(OBSERVATION_RETURN_KEY);
  } catch {
    // 忽略存储清理异常
  }
}
