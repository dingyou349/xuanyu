import type { PcChart } from "./pc/contract";

export type Kind = string;
export type OptionValue = string | number | boolean;
export interface OptionField {
  key: string;
  label: string;
  type:
    | "integer"
    | "castSeed"
    | "number"
    | "text"
    | "date"
    | "time"
    | "zone"
    | "select"
    | "boolean";
  required: boolean;
  /** Configured by the result studio; retained for calculation and persistence. */
  hidden?: boolean;
  default?: OptionValue;
  min?: number;
  max?: number;
  maxLength?: number;
  choices?: { value: OptionValue; label: string }[];
}
export interface ModuleDefinition {
  kind: Kind;
  label: string;
  group: string;
  description: string;
  /**
   * complete-core：固定核心目录项已通过真实核心对照；
   * partial-core：只完成了部分算法/流派/界面；
   * unavailable：端到端尚未移植（禁止以示意盘或夹具冒充结果）。
   */
  coverage: "complete-core" | "partial-core" | "unavailable";
  /** 该技法当前真实边界的说明（严禁把"未移植"写成"已验收"） */
  coverageNote?: string;
  optionFields: OptionField[];
}
export interface User {
  id: string;
  email: string;
  username?: string;
  phone?: string;
  displayName: string;
  role: "USER" | "ADMIN";
  status: "ACTIVE" | "DISABLED";
}
export interface Session {
  accessToken: string;
  refreshToken: string;
  refreshTokenTransport?: "cookie" | "token";
  expiresIn: number;
  user: User;
}
export interface Params {
  date: string;
  time: string;
  zone: string;
  latitude: number;
  longitude: number;
  gender?: string;
  cityName?: string;
  place?: string;
  lon?: number;
  lat?: number;
  hsys?: number;
  zodiacal?: number;
  options?: Record<string, OptionValue>;
}
export type ChartSummary = Omit<Chart, "result">;
export type SavedCalculation = (Chart | PcChart) & ChartMetadata;
export type CalculationSummary = (Omit<Chart, "result"> | Omit<PcChart, "result">) & ChartMetadata;
export type ResultProvenance =
  | { origin: "anonymous" }
  | { origin: "local"; id: string }
  | { origin: "cloud"; userId: string; generation: number; id: string };
export interface AiStatus {
  configured: boolean;
  providerLabel?: string;
  model?: string;
}
export interface AiSource {
  chartId: string;
  kind: Kind;
  label: string;
  coreVersion: string;
  facts: string;
  truncated: boolean;
}
export interface AiPreview {
  sourceSummaries: AiSource[];
  promptVersion: string;
  previewHash: string;
  truncated: boolean;
}
export type AiState =
  | "QUEUED"
  | "RUNNING"
  | "SUCCEEDED"
  | "FAILED"
  | "CANCELLED";
export interface AiJob {
  id: string;
  status: AiState;
  sourceChartIds: string[];
  sourceSummaries: AiSource[];
  question: string;
  template: "general" | "focus";
  parentId?: string;
  providerLabel: string;
  model: string;
  promptVersion: string;
  output?: string;
  errorCode?: string;
  createdAt: string;
  startedAt?: string;
  finishedAt?: string;
}
export interface ChartMetadata {
  id?: string;
  /** Identifies one native direction calculation, even when its inputs are unchanged. */
  calculationId?: string;
  createdAt?: string;
  updatedAt?: string;
  revision?: number;
  recordType?: "chart" | "case";
  notes?: string;
  settings?: Record<string, unknown>;
}
export interface Chart extends ChartMetadata {
  /** The same authoritative calculation supplies drawing, AI and export. */
  techniqueResult?: import('./techniques/protocol').TechniqueResult;
  calculationFormat?: never;
  kind: Kind;
  name: string;
  params: Params;
  /** Effective input coordinates before native minute rounding, for provenance checks. */
  sourceCoordinates?: {lat: string | number; lon: string | number};
  coreVersion: string;
  result: unknown;
  calculatedAt: string;
}
export interface Product {
  id: string;
  name: string;
  description: string;
  amountFen: number;
  durationDays: number;
  enabled: boolean;
}
export interface Order {
  refundStatus?: "REQUESTED" | "PROCESSING" | "ABNORMAL" | "CLOSED" | "SUCCESS";
  id: string;
  productId: string;
  productName: string;
  amountFen: number;
  status: string;
  createdAt: string;
}
