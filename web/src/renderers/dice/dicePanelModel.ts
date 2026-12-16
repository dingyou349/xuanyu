export interface DicePanelProps {
  chart?: unknown;
  dateStr?: string;
  timeStr?: string;
  zone?: string;
  lat?: string;
  lon?: string;
  /** 回放旧版随机序列。 */
  random?: () => number;
}

export interface DiceChartInner {
  objects: Record<string, unknown>[];
  houses: Record<string, unknown>[];
  hsys?: unknown;
  aspects?: Record<string, unknown>;
  [key: string]: unknown;
}

export interface DiceChartEnvelope {
  chart?: DiceChartInner;
  aspects?: Record<string, unknown>;
  [key: string]: unknown;
}

export interface DicePredictPayload {
  chart: DiceChartEnvelope;
  diceChart: DiceChartEnvelope;
  planet?: unknown;
  sign?: unknown;
  house?: unknown;
  [key: string]: unknown;
}

export interface DiceCastState {
  planet: string;
  sign: string;
  house: number;
  rollId: string;
}

export interface DiceMeaningTip {
  title?: string;
  tips?: string[];
}

export const DICE_STYLES = {
  section: { padding: 12, borderRadius: 12, border: "1px solid var(--xy-border,rgba(128,128,128,.22))", background: "var(--xy-surface,rgba(80,80,110,.08))", marginBottom: 10 } as const,
  head: { margin: "0 0 6px", fontSize: 14 } as const,
  note: { fontSize: 12, lineHeight: 1.6, color: "var(--xy-text-secondary,rgba(100,100,110,.95))" } as const,
  grid: { display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(150px,1fr))", gap: 8 } as const,
  field: { display: "grid", gap: 4, fontSize: 12.5 } as const,
  line: { fontSize: 12.5, lineHeight: 1.7, margin: "2px 0" } as const,
  cell: { padding: "3px 6px", borderTop: "1px dashed rgba(148,163,184,.28)", fontSize: 11.5 } as const,
  table: { width: "100%", borderCollapse: "collapse" as const, fontSize: 11.5 },
};

export const TRADITION_OPTIONS = [
  { value: 1, label: "掷星不含三王星（传统七政 + 交点 / 虚点）" },
  { value: 0, label: "掷星含三王星（完整星集）" },
];

export const SKY_PROBE = { planet: "Sun", sign: "Aries", house: 0 } as const;

const DATE_RE = /^\d{4}[-/]\d{1,2}[-/]\d{1,2}$/;
const TIME_RE = /^\d{1,2}:\d{2}(:\d{2})?$/;

export function diceText(v: unknown): string {
  return typeof v === "string" && v.length ? v : "暂无数据";
}

export function valueText(v: unknown): string {
  if (typeof v === "string") return v.trim();
  if (typeof v === "number" && Number.isFinite(v)) return String(v);
  return "";
}

export function normalizeDate(v?: string): string | null {
  const s = (v || "").trim();
  return DATE_RE.test(s) ? s.replace(/-/g, "/") : null;
}

export function normalizeTime(v?: string): string | null {
  const s = (v || "").trim();
  if (!TIME_RE.test(s)) return null;
  return s.length === 5 ? `${s}:00` : s;
}

export function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

export function hostParamOf(chart: unknown, key: string): unknown {
  const root = asRecord(chart);
  const params = root ? asRecord(root.params) : null;
  return params ? params[key] : undefined;
}

export function diceSkyChartOf(payload: unknown): { result: DiceChartEnvelope | null; reason: string } {
  const root = asRecord(payload);
  if (!root) return { result: null, reason: "排盘服务未返回结果" };
  const result = asRecord(root.result) || root;
  const chart = result ? asRecord(result.chart) : null;
  if (!chart) return { result: null, reason: "返回结构不含 chart" };
  const objects = Array.isArray(chart.objects) ? chart.objects : null;
  const houses = Array.isArray(chart.houses) ? chart.houses : null;
  if (!objects || !objects.length) return { result: null, reason: "chart.objects 缺失或为空" };
  if (!houses || houses.length !== 12) return { result: null, reason: "chart.houses 不是 12 宫" };
  for (let index = 0; index < houses.length; index += 1) {
    const house = asRecord(houses[index]);
    if (!house || typeof house.id !== "string" || !house.id) return { result: null, reason: `第 ${index + 1} 宫缺 id` };
    if (!Number.isFinite(Number(house.lon))) return { result: null, reason: `第 ${index + 1} 宫缺真实宫始黄经` };
  }
  for (const raw of objects) {
    const object = asRecord(raw);
    if (!object || typeof object.id !== "string" || !object.id) return { result: null, reason: "星体缺 id" };
    if (object.type !== "Planet") continue;
    if (typeof object.house !== "string" || !/^House\d+$/.test(object.house)) {
      return { result: null, reason: `${object.id} 缺宫位（house）` };
    }
    if (!Number.isFinite(Number(object.signlon))) return { result: null, reason: `${object.id} 缺宫内度（signlon）` };
    if (typeof object.sign !== "string" || !object.sign) return { result: null, reason: `${object.id} 缺星座（sign）` };
  }
  return { result: result as DiceChartEnvelope, reason: "" };
}

export function diceResponseOf(
  payload: unknown,
  cast?: { planet: string; sign: string; house: number } | null,
): { result: DicePredictPayload | null; reason: string } {
  const root = asRecord(payload);
  if (!root) return { result: null, reason: "骰子盘暂未返回结果" };
  const diceChart = root.diceChart;
  if (!asRecord(diceChart)) return { result: null, reason: "返回结构不含 diceChart" };
  const checkedDice = diceSkyChartOf(diceChart);
  if (!checkedDice.result) return { result: null, reason: `diceChart 不可用：${checkedDice.reason}` };
  const checkedSky = diceSkyChartOf(root.chart);
  if (!checkedSky.result) return { result: null, reason: `chart 不可用：${checkedSky.reason}` };
  if (cast) {
    if (root.planet !== cast.planet || root.sign !== cast.sign || Number(root.house) !== cast.house) {
      return { result: null, reason: "返回的掷出三元组与本地投掷不一致" };
    }
  }
  return { result: root as DicePredictPayload, reason: "" };
}

export function withChartAspects<T>(result: T): T {
  const root = asRecord(result);
  const chart = root ? asRecord(root.chart) : null;
  if (!root || !chart) return result;
  if (chart.aspects) return result;
  const aspects = asRecord(root.aspects);
  if (!aspects) return result;
  return { ...root, chart: { ...chart, aspects } } as T;
}
