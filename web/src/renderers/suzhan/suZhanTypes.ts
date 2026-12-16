import type { ReactNode } from "react";
import type { AstroCivilStep } from "../shared/civilTime";
import {
  su28MansionFacts,
  type SuZhanBirth,
  type SuZhanChartBundle,
  type SuZhanChartOptions,
  type SuZhanOptions,
} from "../../platform/suzhan/adapters";
import { SU28_MODE_GROUPS } from "../../platform/suzhan/guolaoData.js";
import {
  chartShapeName,
  chartTypeName,
  houseStartModeName,
} from "../../platform/suzhan/suzhanCore.js";

export type SuZhanMansionFact = ReturnType<typeof su28MansionFacts>[number];

export interface SuZhanGuolaoGodsRow {
  goodGods?: string[];
  neutralGods?: string[];
  badGods?: string[];
}

export interface SuZhanGuolaoGods {
  ziGods?: Record<string, SuZhanGuolaoGodsRow>;
}

export interface SuZhanBoardChart {
  houses?: unknown[];
  objects?: unknown[];
  fixedStarSu28?: unknown[];
  nongli?: Record<string, unknown> | null;
  [key: string]: unknown;
}

export interface SuZhanWorkbenchModel {
  ready: boolean;
  loading: boolean;
  failed: boolean;
  boardOk: boolean;
  statusText: string;
  boardNote: string;
  mansionFacts: SuZhanMansionFact[];
  houseSuLines: string[];
  snapshotText: string;
  options: SuZhanChartOptions;
  updateOptions: (patch: Partial<SuZhanOptions>) => void;
  selectedChart: SuZhanBoardChart | null;
  currentBirth: SuZhanBirth | null | undefined;
  infoRows: Array<[string, string]>;
  guolaoGods?: SuZhanGuolaoGods | null;
  zoomed: boolean;
  setZoomed: (next: boolean) => void;
}

export interface SuZhanWorkbenchSlots extends SuZhanWorkbenchModel {
  stage: ReactNode;
  inspector: ReactNode;
}

export interface SuZhanPanelProps {
  /** 真实起盘输入（出生时刻或宿主技法给出的真实时刻） */
  birth?: SuZhanBirth | null;
  initialOptions?: Partial<SuZhanChartOptions>;
  /** 独立宿盘可编辑时地；分至等嵌入盘由宿主提供时间，保持只读。 */
  standalone?: boolean;
  /** 嵌入式布局模式："workbench" 渲染单行选项条 + 满幅居中盘面，并通过回调同步状态给宿主右栏。 */
  embeddedLayout?: "legacy" | "workbench";
  /** 可选：将宿盘实算状态与交互句柄同步给宿主右栏/抽屉（保持宿主工作台不重挂载）。 */
  onWorkbenchModelChange?: (model: SuZhanWorkbenchModel | null) => void;
  /** 可选：在嵌入舞台盘面下方渲染附加区域（例如移动端盘下摘要条）。 */
  renderStageFooter?: (model: SuZhanWorkbenchModel) => ReactNode;
  /** 可选：以槽位方式接入宿主工作台（如需要完整包裹布局时使用）。 */
  renderWorkbench?: (slots: SuZhanWorkbenchSlots) => ReactNode;
  onRecalculate?: (params: Record<string, unknown>) => void;
  onWorkspaceOptionsChange?: (options: Record<string, string | number | boolean>) => void;
  onEmbeddedSnapshotChange?: (snapshot: string | null) => void;
  initialInfoTab?: string;
  initialStep?: string;
  /** 盘面星曜过滤（原版 planetDisplay；空/null = 按原版传统星曜集） */
  planetDisplay?: string[] | null;
  /** 原版 chartDisplay 数值数组 */
  chartDisplay?: number[];
  /** 果老神煞表（宿主已有真实来源时传入；缺省由面板显式提示，绝不补造） */
  guolaoGods?: SuZhanGuolaoGods | null;
  /** 盘面边长（布局 px，窄屏自动缩放展示） */
  size?: number;
  className?: string;
}

export const SU28_GROUPS = SU28_MODE_GROUPS as {
  header: string;
  options: { value: number; label: string }[];
}[];

export const ZI_BRANCHES = "子丑寅卯辰巳午未申酉戌亥".split("");
export const INFO_TABS = ["overview", "houses", "snapshot"] as const;
export type InfoTab = (typeof INFO_TABS)[number];
export const EMBEDDED_PRO_TABS = ["overview", "mansions", "houses", "snapshot"] as const;
export type EmbeddedProTab = (typeof EMBEDDED_PRO_TABS)[number];
export const STEPS: AstroCivilStep[] = ["1m", "4m", "5m", "10m", "30m", "1h", "1d", "1mo", "1y"];

export const readInfoTab = (value?: string): InfoTab =>
  INFO_TABS.includes(value as InfoTab) ? (value as InfoTab) : "overview";

export const readStep = (value?: string): AstroCivilStep =>
  STEPS.includes(value as AstroCivilStep) ? (value as AstroCivilStep) : "4m";

export const displayCoordinate = (value: unknown): string => {
  const text = String(value ?? "").trim();
  if (!/^[+-]?\d+(?:\.\d+)?$/.test(text)) return text;
  const number = Number(text);
  return Number.isFinite(number) ? number.toFixed(4) : text;
};

export function labelOfSu28Mode(mode: number): string {
  for (const group of SU28_GROUPS) {
    const hit = group.options.find((option) => Number(option.value) === mode);
    if (hit) return hit.label;
  }
  return `未声明宿制 ${mode}`;
}

export function buildSuZhanInfoRows(
  currentBirth: SuZhanBirth | null | undefined,
  options: SuZhanChartOptions,
  ready: boolean,
  bundle: SuZhanChartBundle | null,
): Array<[string, string]> {
  const currentNongli = ready ? bundle?.drawingNongli : null;
  return [
    ["起盘时间", currentBirth ? `${currentBirth.date} ${currentBirth.time}` : "暂无数据"],
    ["时区", currentBirth ? currentBirth.zone : "暂无数据"],
    ["地点", currentBirth ? `${currentBirth.lon} ${currentBirth.lat}` : "暂无数据"],
    ["外盘", chartTypeName(Number(options.szchart))],
    ["盘型", chartShapeName(Number(options.szshape))],
    ["宿法", labelOfSu28Mode(Number(options.doubingSu28))],
    ["人事十二宫", houseStartModeName(Number(options.houseStartMode))],
    ["宫位数", ready && bundle ? `${bundle.boardChart?.houses?.length ?? 0}` : "暂无数据"],
    ["星曜数", ready && bundle ? `${bundle.boardChart?.objects?.length ?? 0}` : "暂无数据"],
    ["二十八宿", ready && bundle ? `${bundle.boardChart?.fixedStarSu28?.length ?? 0}` : "暂无数据"],
    [
      "农历",
      currentNongli
        ? `${currentNongli.year}年${currentNongli.leap ? "闰" : ""}${currentNongli.month}${currentNongli.day}`
        : "暂无数据",
    ],
    [
      "四柱",
      currentNongli
        ? `${currentNongli.bazi.year.ganzi} ${currentNongli.bazi.month.ganzi} ${currentNongli.bazi.day.ganzi} ${currentNongli.bazi.time.ganzi}`
        : "暂无数据",
    ],
    ["真太阳时", currentNongli ? `${currentNongli.solarTime || currentNongli.birth || "暂无数据"}` : "暂无数据"],
  ];
}
