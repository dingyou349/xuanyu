import {
  DEFAULT_DIANJI_TYPOGRAPHY,
  type DianjiFontFamily,
  type DianjiFontWeight,
  type DianjiPaperTint,
  type DianjiTypographyPreset,
  type DianjiUiState,
} from "./dianjiState";

export const DIANJI_FONT_STACK: Record<DianjiFontFamily, string> = {
  serif: 'var(--xy-font-serif, "Noto Serif SC Variable", "Noto Serif SC", "Source Han Serif SC", "Songti SC", "STSong", Georgia, "HorosaRareCJK", serif)',
  fangsong: 'var(--xy-font-fangsong, "STFangsong", "FangSong", "FangSong_GB2312", "仿宋", "FZFangSong-Z02", "Noto Serif SC Variable", "HorosaRareCJK", serif)',
  kai: 'var(--xy-font-kai, "LXGW WenKai Screen", "Kaiti SC", "STKaiti", "KaiTi", "KaiTi_GB2312", "楷体", "BiauKai", "DFKai-SB", "Noto Serif SC Variable", "HorosaRareCJK", serif)',
  sans: '"Noto Sans SC Variable", "Noto Sans SC", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "HorosaRareCJK", sans-serif',
};

export const FONT_OPTIONS: ReadonlyArray<{
  value: DianjiFontFamily;
  label: string;
  sub: string;
  sample: string;
}> = [
  { value: "serif", label: "思源宋体", sub: "宋刻书香", sample: "永" },
  { value: "fangsong", label: "仿宋", sub: "清雅线装", sample: "永" },
  { value: "kai", label: "霞鹜文楷", sub: "温润手书", sample: "永" },
  { value: "sans", label: "思源黑体", sub: "现代利落", sample: "永" },
];

export const WEIGHT_OPTIONS: ReadonlyArray<{ value: string; label: string; weight: DianjiFontWeight }> = [
  { value: "350", label: "轻墨", weight: 350 },
  { value: "400", label: "标准", weight: 400 },
  { value: "500", label: "醇厚", weight: 500 },
  { value: "600", label: "浓墨", weight: 600 },
];

export const PAPER_TINT_OPTIONS: ReadonlyArray<{
  value: DianjiPaperTint;
  label: string;
  desc: string;
}> = [
  { value: "theme", label: "随主题", desc: "同全局色调" },
  { value: "warm", label: "澄心暖宣", desc: "温润古宣纸" },
  { value: "bamboo", label: "淡竹护眼", desc: "柔绿久读" },
  { value: "night", label: "松烟夜墨", desc: "暗室夜读" },
];

export interface SliderDraft {
  fontSize: number;
  lineHeight: number;
  letterSpacing: number;
  paragraphGap: number;
  columnWidth: number;
}

export interface SliderSpec {
  key: keyof SliderDraft;
  label: string;
  rangeLabel: string;
  cssProp: string;
  min: number;
  max: number;
  step: number;
  clickStep: number;
  decLabel: string;
  incLabel: string;
  useTextSteppers?: boolean;
  formatCss: (n: number) => string;
  formatValue: (n: number) => string;
  formatAriaValue: (n: number) => string;
  round?: (n: number) => number;
}

export const SLIDER_SPECS: readonly SliderSpec[] = [
  {
    key: "fontSize", label: "字号", rangeLabel: "字号大小", cssProp: "--xy-dj-size",
    min: 14, max: 26, step: 1, clickStep: 1, decLabel: "减小字号", incLabel: "增大字号", useTextSteppers: true,
    formatCss: (n) => `${n}px`, formatValue: (n) => `${n}px`, formatAriaValue: (n) => `${n} 像素`,
  },
  {
    key: "lineHeight", label: "行距", rangeLabel: "行距", cssProp: "--xy-dj-lh",
    min: 1.5, max: 2.5, step: 0.05, clickStep: 0.1, decLabel: "减小行距", incLabel: "增大行距",
    round: (n) => Number(n.toFixed(2)),
    formatCss: (n) => String(n), formatValue: (n) => n.toFixed(2), formatAriaValue: (n) => `${n.toFixed(2)} 倍行高`,
  },
  {
    key: "letterSpacing", label: "字距", rangeLabel: "字距", cssProp: "--xy-dj-ls",
    min: 0, max: 0.14, step: 0.01, clickStep: 0.01, decLabel: "减小字距", incLabel: "增大字距",
    round: (n) => Number(n.toFixed(2)),
    formatCss: (n) => `${n}em`, formatValue: (n) => n.toFixed(2), formatAriaValue: (n) => `${n.toFixed(2)} em`,
  },
  {
    key: "paragraphGap", label: "段距", rangeLabel: "段距", cssProp: "--xy-dj-para-gap",
    min: 6, max: 28, step: 2, clickStep: 2, decLabel: "减小段距", incLabel: "增大段距",
    formatCss: (n) => `${n}px`, formatValue: (n) => `${n}px`, formatAriaValue: (n) => `${n} 像素`,
  },
  {
    key: "columnWidth", label: "版心", rangeLabel: "版心宽度", cssProp: "--xy-dj-col-w",
    min: 560, max: 920, step: 20, clickStep: 20, decLabel: "收窄版心", incLabel: "加宽版心",
    formatCss: (n) => `${n}px`, formatValue: (n) => String(n), formatAriaValue: (n) => `${n} 像素`,
  },
];

export const TOGGLE_PILLS: ReadonlyArray<{
  key: keyof Pick<DianjiUiState, "firstLineIndent" | "focusParagraph" | "showParaNo" | "showPages" | "foldNotes" | "zhupi" | "meipi" | "entities" | "justify" | "noteContrast">;
  label: string;
  defaultOn?: boolean;
}> = [
  { key: "firstLineIndent", label: "首行空两格" },
  { key: "focusParagraph", label: "专注高亮段" },
  { key: "showParaNo", label: "段号", defaultOn: true },
  { key: "showPages", label: "原书叶码", defaultOn: true },
  { key: "foldNotes", label: "夹注折叠" },
  { key: "zhupi", label: "朱批旁显" },
  { key: "meipi", label: "竖排眉批", defaultOn: true },
  { key: "entities", label: "名物标注", defaultOn: true },
  { key: "justify", label: "两端对齐" },
  { key: "noteContrast", label: "夹注加深" },
];

export function applyPreviewPatch(
  patch: Partial<DianjiUiState>,
  onLivePreviewCssVar: (prop: string, value: string) => void,
) {
  if (patch.fontFamily) onLivePreviewCssVar("--xy-dj-font", DIANJI_FONT_STACK[patch.fontFamily]);
  if (patch.fontWeight !== undefined) onLivePreviewCssVar("--xy-dj-weight", String(patch.fontWeight));
  for (const spec of SLIDER_SPECS) {
    const val = patch[spec.key];
    if (val !== undefined) onLivePreviewCssVar(spec.cssProp, spec.formatCss(val));
  }
}

export function isPresetActive(state: DianjiUiState, preset: DianjiTypographyPreset): boolean {
  const p = preset.patch;
  return (
    state.fontFamily === p.fontFamily &&
    state.fontSize === p.fontSize &&
    (p.fontWeight === undefined || state.fontWeight === p.fontWeight) &&
    (p.paperTint === undefined || state.paperTint === p.paperTint) &&
    (p.lineHeight === undefined || Math.abs(state.lineHeight - p.lineHeight) < 0.05) &&
    state.writingMode === p.writingMode &&
    state.showParaNo === p.showParaNo &&
    state.showPages === p.showPages
  );
}

export function isDefaultTypography(state: DianjiUiState): boolean {
  return (
    state.fontFamily === DEFAULT_DIANJI_TYPOGRAPHY.fontFamily &&
    state.fontWeight === DEFAULT_DIANJI_TYPOGRAPHY.fontWeight &&
    state.paperTint === DEFAULT_DIANJI_TYPOGRAPHY.paperTint &&
    state.fontSize === DEFAULT_DIANJI_TYPOGRAPHY.fontSize &&
    Math.abs(state.lineHeight - DEFAULT_DIANJI_TYPOGRAPHY.lineHeight) < 0.01 &&
    Math.abs(state.letterSpacing - DEFAULT_DIANJI_TYPOGRAPHY.letterSpacing) < 0.005 &&
    state.paragraphGap === DEFAULT_DIANJI_TYPOGRAPHY.paragraphGap &&
    state.columnWidth === DEFAULT_DIANJI_TYPOGRAPHY.columnWidth &&
    state.writingMode === DEFAULT_DIANJI_TYPOGRAPHY.writingMode &&
    state.readingFlow === DEFAULT_DIANJI_TYPOGRAPHY.readingFlow &&
    state.pagedColumns === DEFAULT_DIANJI_TYPOGRAPHY.pagedColumns &&
    state.firstLineIndent === DEFAULT_DIANJI_TYPOGRAPHY.firstLineIndent &&
    state.focusParagraph === DEFAULT_DIANJI_TYPOGRAPHY.focusParagraph &&
    state.foldNotes === DEFAULT_DIANJI_TYPOGRAPHY.foldNotes &&
    state.justify === DEFAULT_DIANJI_TYPOGRAPHY.justify &&
    state.noteContrast === DEFAULT_DIANJI_TYPOGRAPHY.noteContrast &&
    state.scriptDisplay === DEFAULT_DIANJI_TYPOGRAPHY.scriptDisplay &&
    state.showParaNo === true &&
    state.showPages === true &&
    state.zhupi === false &&
    state.meipi !== false &&
    state.entities !== false
  );
}

export function sliderPercent(value: number, min: number, max: number): string {
  const ratio = max > min ? (value - min) / (max - min) : 0;
  return `${Math.min(100, Math.max(0, ratio * 100)).toFixed(2)}%`;
}
