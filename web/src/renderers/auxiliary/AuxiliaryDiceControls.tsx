import { FieldRow } from "@/components/shared/FieldLayout";
import { FieldSelect, PlanetIcon, ZodiacIcon, resolveZodiacSign } from "../../components/shared";
import { Input } from "../../components/ui/input";
import { useId, type ReactNode } from "react";
import type { PredictDiceParams } from "../../platform/dice/index";
import type { StudioProColumn } from "../../components/workbench/StudioProTable";
import { auxPlanetCn, auxSignCn } from "./auxPlainInsights";
import { AUX_TIMEZONES } from "./MidpointTimeControls";

export type Coordinate = { direction: string; degree: string; minute: string };

export interface DiceSkyObject {
  id: string;
  sign?: string;
  lon?: number;
  signlon?: number;
  house?: number | string;
}

export interface DiceChartNode {
  chart?: {
    objects?: Array<Record<string, unknown>>;
    [key: string]: unknown;
  };
  [key: string]: unknown;
}

export interface DiceResponseData {
  planet: string;
  sign: string;
  house: number;
  chart?: DiceChartNode;
  diceChart?: DiceChartNode;
  [key: string]: unknown;
}

export type DiceResult = { request: PredictDiceParams; response: DiceResponseData; text: string };

export const zoneOptions = AUX_TIMEZONES.map(([value, label]) => ({ value, label }));
const minuteOptions = Array.from({ length: 60 }, (_, minute) => ({ value: String(minute), label: String(minute).padStart(2, "0") }));
const latitudeOptions = [{ value: "n", label: "北纬" }, { value: "s", label: "南纬" }];
const longitudeOptions = [{ value: "e", label: "东经" }, { value: "w", label: "西经" }];
export const dicePoolOptions = [{ value: 0, label: "掷星含三王星" }, { value: 1, label: "掷星不含三王星" }];

export function coordinate(raw: unknown, latitude: boolean): Coordinate {
  const text = String(raw ?? "").trim();
  const direction = latitude ? "n" : "e";
  if (!text) return { direction, degree: "", minute: "0" };
  const match = /^(\d{1,3})([nsew])(\d{1,2})(?::(\d{1,2}(?:\.\d+)?))?$/i.exec(text);
  if (match && (latitude ? /[ns]/i : /[ew]/i).test(match[2])) {
    const degree = Number(match[1]);
    const minute = Number(match[3]);
    if (minute < 60 && Number(match[4] || 0) < 60 && degree + minute / 60 + Number(match[4] || 0) / 3600 <= (latitude ? 90 : 180)) {
      return { direction: match[2].toLowerCase(), degree: String(degree), minute: String(minute) };
    }
  }
  const value = Number(text);
  if (!Number.isFinite(value) || Math.abs(value) > (latitude ? 90 : 180)) return { direction, degree: "", minute: "0" };
  const totalMinutes = Math.floor(Math.abs(value) * 60 + 1e-8);
  return {
    direction: value < 0 || Object.is(value, -0) ? (latitude ? "s" : "w") : direction,
    degree: String(Math.floor(totalMinutes / 60)),
    minute: String(totalMinutes % 60),
  };
}

export function coordinateValue(value: Coordinate, latitude: boolean): { text: string; number: number } | null {
  if (!/^\d{1,3}$/.test(value.degree) || !/^\d{1,2}$/.test(value.minute)) return null;
  const degree = Number(value.degree);
  const minute = Number(value.minute);
  const limit = latitude ? 90 : 180;
  if (minute >= 60 || degree + minute / 60 > limit) return null;
  return {
    text: `${degree}${value.direction}${String(minute).padStart(2, "0")}`,
    number: (degree + minute / 60) * (value.direction === "s" || value.direction === "w" ? -1 : 1),
  };
}

export function formatDiceError(raw: string): string {
  const text = String(raw || "").trim();
  if (!text) return "骰子起盘暂未完成，请稍后重试。";
  if (/未支持的参数|JSON 对象|缺少\s*(?:objects|houses|Asc|Sun|MC|planet|sign|house)|不包含\s|没有宫位包含|缺少昼夜判定/i.test(text)) {
    return "当前排盘设置暂不兼容，请调整后重试。";
  }
  return text.replace(/^dice:\s*/i, "");
}

export function CoordinateInput({ label, value, onChange }: {
  label: "纬度" | "经度";
  value: Coordinate;
  onChange: (next: Coordinate) => void;
}) {
  const latitude = label === "纬度";
  return (
    <div className="aux-dice-coord-group">
      <div className="aux-dice-coord-head">
        <span className="aux-dice-coord-label">{label}</span>
        <FieldSelect ariaLabel={`${label}方向`} value={value.direction} onChange={(direction) => onChange({ ...value, direction })} options={latitude ? latitudeOptions : longitudeOptions} selectClassName="aux-dice-select" />
      </div>
      <div className="aux-dice-coordinate">
        <Input aria-label={`${label}度数`} type="number" min="0" max={latitude ? 90 : 180} step="1" value={value.degree} onChange={(e) => onChange({ ...value, degree: e.target.value })} />
        <span className="aux-dice-unit">度</span>
        <FieldSelect ariaLabel={`${label}分`} value={value.minute} onChange={(minute) => onChange({ ...value, minute })} options={minuteOptions} selectClassName="aux-dice-select" />
        <span className="aux-dice-unit">分</span>
      </div>
    </div>
  );
}

export function DiceQuestionField({ value, onChange, action }: { value: string; onChange: (value: string) => void; action?: ReactNode }) {
  const inputId = useId();
  return (
    <FieldRow label="所问之事（可选）" htmlFor={inputId} density="compact" className="aux-dice-question-field">
      <div className="aux-dice-cast-controls">
        <Input id={inputId} placeholder="用一句话写下问题" value={value} onChange={(event) => onChange(event.target.value)} />
        {action}
      </div>
    </FieldRow>
  );
}

export const DICE_SKY_COLUMNS: StudioProColumn<DiceSkyObject>[] = [
  {
    key: "id",
    header: "星体",
    nowrap: true,
    sortable: true,
    sortValue: (row) => auxPlanetCn(row.id),
    searchValue: (row) => `${row.id} ${auxPlanetCn(row.id)} ${auxSignCn(row.sign)}`,
    render: (row) => (
      <span className="inline-flex items-center gap-1 whitespace-nowrap">
        <PlanetIcon planet={row.id} size="1.05em" fallback={null} />
        <span>{auxPlanetCn(row.id)}</span>
      </span>
    ),
  },
  {
    key: "sign",
    header: "落座与度数",
    nowrap: true,
    sortable: true,
    sortValue: (row) => row.lon ?? null,
    render: (row) => (
      <span className="aux-lab-degree-inline">
        {resolveZodiacSign(row.sign) ? <ZodiacIcon sign={row.sign} size="1em" /> : null}
        <span>{auxSignCn(row.sign)}</span>
        <span className="aux-lab-degree-num">
          {typeof row.signlon === "number" ? `${row.signlon.toFixed(2)}°` : "—"}
        </span>
      </span>
    ),
  },
  {
    key: "house",
    header: "宫位",
    numeric: true,
    sortable: true,
    sortValue: (row) => Number(String(row.house ?? "").replace(/\D/g, "")) || 99,
    render: (row) => (row.house ? `${String(row.house).replace(/\D/g, "")}宫` : "—"),
  },
];
