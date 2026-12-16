import { Table as SharedTable } from "@/components/ui/table";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
/**
 * 合盘（relativechart）未尽诸法面板 · 共用展示件与取数契约（本仓风格，非原版代码）。
 *
 * 四块面板（影响盘/比较工具、时空中点盘、马克斯盘、关系量化）共用的：
 *   · props 契约（宿主优先传 chart.params 与已算 result；两盘数据缺失一律显式未取数）；
 *   · 星体中文名 / 相位字形 / 数值格式化；
 *   · 双盘页签（对齐原版 AstroCompare/AstroMarks 的「星盘A / 星盘B」两页）。
 */
import type { ReactNode } from "react";
import type { RelativePair } from "../../platform/relative/relativeMobile";
import type { AstroInfoDeckTab } from "../deck/astroDeckConstants";
import type { EgyptPanelState } from "../astroEgypt/AstroEgyptDecanPanel";
import { partnersFromChartParams } from "../../platform/relative/relativeMobile";

export type RelativePartnerBirth = RelativePair["a"];

export type RelativeInspectorProps = {
  initialTab?: AstroInfoDeckTab;
  onTabChange?: (tab: AstroInfoDeckTab) => void;
  initialEgyptState?: EgyptPanelState;
  onEgyptStateChange?: (state: EgyptPanelState) => void;
};
export type RelativeSideProps = {
  side?: "A" | "B";
  onSideChange?: (side: "A" | "B") => void;
  showTabs?: boolean;
};

export interface RelativeStudioRenderSlots {
  /** Primary left-stage content (full-height wheel or Precision Observatory Gauge). */
  stage: ReactNode;
  /** Right-hand reading/analysis deck (Plain StudioReadingDeck or Pro original deck). */
  deck: ReactNode;
  /** Compact 2-3 line summary strip shown immediately below the board on mobile (<=767px). */
  mobileSummary?: ReactNode;
  /** Optional bidirectional switcher bar rendered at top of stage (Compare / Influence / Marks). */
  directionBar?: ReactNode;
  /** Whether real result data is currently loaded (drives mobile details CTA availability). */
  hasResult: boolean;
  /** Context-rich default AI prompt for the current mode and live computed result. */
  aiPrompt?: string;
}

export interface RelativeStudioProps {
  /** When provided by SynastryBoard, renders through the unified StudioWorkspaceShell. */
  renderStudio?: (slots: RelativeStudioRenderSlots) => ReactNode;
  /** Active dual-persona mode ("plain" = 简明合盘, "pro" = 专业合盘). */
  viewMode?: "plain" | "pro";
  /** Switch from Plain mode to Pro mode. */
  onSwitchPro?: () => void;
  /** Launch AI Oracle with a context-rich relationship prompt. */
  onAskPrompt?: (prompt: string) => void;
  /** Open the mobile details drawer directly from the inline summary strip. */
  onOpenMobileDetails?: () => void;
}

export interface RelativePanelProps {
  /** 图表宿主数据：params 供解析两张真实出生盘；result 为宿主已算好的本法结果（有则直用，不再取数）。 */
  chart?: { name?: string; params?: Record<string, unknown>; result?: unknown } | null;
  /** 显式传入的两张盘出生资料（缺省从 chart.params 解析）。 */
  partners?: RelativePair | null;
  /** 宿主预取的本法结果（等价于 chart.result；两者取先有者）。 */
  result?: unknown;
}

/** 解析两张盘：显式 partners 优先，其次 chart.params；缺任一 → null（面板显式未取数）。 */
export function resolveRelativePartners(props: RelativePanelProps): RelativePair | null {
  const pair = props.partners || partnersFromChartParams(props.chart?.params);
  if (!pair) return null;
  const name = pair.a.name?.trim() || props.chart?.name?.trim();
  return name === pair.a.name ? pair : { ...pair, a: { ...pair.a, name } };
}

/** 宿主已算结果：props.result 优先，其次 chart.result。 */
export function resolveRelativeResult(props: RelativePanelProps): unknown {
  if (props.result !== undefined && props.result !== null) return props.result;
  const fromChart = props.chart?.result;
  return fromChart !== undefined && fromChart !== null ? fromChart : null;
}

const POINT_LABELS: Record<string, string> = {
  Sun: "太阳", Moon: "月亮", Mercury: "水星", Venus: "金星", Mars: "火星",
  Jupiter: "木星", Saturn: "土星", Uranus: "天王星", Neptune: "海王星", Pluto: "冥王星",
  Asc: "上升", Desc: "下降", MC: "中天", IC: "天底",
  "North Node": "北交点", "South Node": "南交点", Chiron: "凯龙",
  Syzygy: "朔望点", "Pars Fortuna": "福点", "Dark Moon": "暗月", "Purple Clouds": "紫气",
  Pholus: "福洛斯", Ceres: "谷神星", Pallas: "智神星", Juno: "婚神星", Vesta: "灶神星",
  Intp_Apog: "月远地点", Intp_Perg: "月近地点",
  MoonSun: "日月点", SaturnMars: "土火点", JupiterVenus: "木金点",
  Cupido: "丘比特", Hades: "哈得斯", Zeus: "宙斯", Kronos: "克洛诺斯",
  Apollon: "阿波罗", Admetos: "阿德墨托斯", Vulcanus: "武尔坎努斯", Poseidon: "波塞冬",
};

export const pointLabel = (id: unknown): string => {
  const key = `${id ?? ""}`;
  return POINT_LABELS[key] || key || "暂无数据";
};

const ASPECT_GLYPH: Record<number, string> = { 0: "☌ 合", 60: "⚹ 六合", 90: "□ 刑", 120: "△ 拱", 180: "☍ 冲" };
export const aspectLabel = (aspect: unknown): string => {
  const n = Number(aspect);
  return ASPECT_GLYPH[n] !== undefined ? ASPECT_GLYPH[n] : `${Number.isFinite(n) ? n : "?"}°`;
};

export const fmtDeg = (value: unknown, digits = 6): string => {
  const n = Number(value);
  return Number.isFinite(n) ? n.toFixed(digits) : "暂无数据";
};

export function sanitizeText(value: unknown): string {
  const text = `${value ?? ""}`.replace(/\s+/g, " ").trim();
  return text === "" ? "暂无数据" : text;
}

/** 面板外壳（本仓结果面板风格：无 antd，卡片 + 标题 + role 状态行）。 */
export function PanelShell({ title, subtitle, children, hideHeader = false }: { title: string; subtitle?: string; children: ReactNode; hideHeader?: boolean }) {
  return (
    <section aria-label={title} style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      {!hideHeader && <header>
        <div style={{ fontSize: 16, fontWeight: 700 }}>{title}</div>
        {subtitle ? <div style={{ fontSize: 12, color: "var(--xy-text-secondary)" }}>{subtitle}</div> : null}
      </header>}
      {children}
    </section>
  );
}

export function InfoGrid({ rows }: { rows: Array<[string, string]> }) {
  return (
    <SharedTable density="compact" style={{width: "100%"}} aria-label="合盘起盘信息">
      <tbody>
        {rows.map(([k, v]) => (
          <tr key={k} >
            <th scope="row" style={{textAlign: "left", fontWeight: 600, whiteSpace: "nowrap"}}>{k}</th>
            <td >{v}</td>
          </tr>
        ))}
      </tbody>
    </SharedTable>
  );
}

/** Select the person whose chart is currently displayed, exposing one choice to assistive technology and enabling arrow-key navigation. */
export function DualTabs({
  labels,
  active,
  onChange,
  reference = false,
}: {
  labels: [string, string];
  active: "A" | "B";
  onChange: (next: "A" | "B") => void;
  reference?: boolean;
}) {
  return (
    <RadioGroup<"A" | "B"> liquidTabs value={active} onValueChange={onChange} aria-label="双盘切换"
      className={reference ? "relative-compare-person-tabs" : undefined} style={reference ? undefined : { display: "flex", gap: 8 }}>
      {(["A", "B"] as const).map((side, index) => (
        <RadioGroupItem variant="segment" nativeButton className="focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring" render={<button type="button" />}
          key={side}
          value={side}
          style={reference ? undefined : {
            background: active === side ? "var(--xy-accent)" : "transparent",
            color: active === side ? "#090d16" : "var(--xy-text-secondary)",
            border: "1px solid var(--xy-border, rgba(51,65,85,0.6))",
            borderRadius: 4,
            padding: "4px 12px",
            fontSize: 12,
            cursor: "pointer",
          }}
        >
          {labels[index]}
        </RadioGroupItem>
      ))}
    </RadioGroup>
  );
}

export const sectionTitle = (text: string) => (
  <div style={{ fontSize: 13, fontWeight: 700, margin: "10px 0 4px" }}>{text}</div>
);

export const NO_PARTNERS_TEXT = "暂无数据：请先补充两张完整出生档案（日期、时间、时区与经纬度）。";
const NO_NATIVE_TEXT = "暂无数据：当前环境暂未就绪星历计算。";
