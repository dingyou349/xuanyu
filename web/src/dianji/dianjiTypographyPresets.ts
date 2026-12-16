import type { CiteFormatKey } from "./dianjiText";
import type {
  DianjiInspectorTab,
  DianjiLayer,
  DianjiShelfSort,
  DianjiShelfSortDir,
} from "./dianjiTypes";

export type DianjiViewMode = "shelf" | "cloud" | "reader" | "search" | "notebook";
export type DianjiListMode = "spines" | "table";
export type DianjiFontFamily = "serif" | "fangsong" | "kai" | "sans";
export type DianjiFontWeight = 350 | 400 | 500 | 600;
export type DianjiPaperTint = "theme" | "warm" | "bamboo" | "night";
export type DianjiWritingMode = "horizontal" | "vertical";
export type DianjiScriptDisplay = "original" | "hans" | "hant";
export type DianjiReadingFlow = "scroll" | "paged";
export type DianjiPagedColumns = 1 | 2;

export const DIANJI_FONT_WEIGHTS: readonly DianjiFontWeight[] = [350, 400, 500, 600];
export const DIANJI_PAPER_TINTS: readonly DianjiPaperTint[] = ["theme", "warm", "bamboo", "night"];

export interface DianjiTypographyState {
  fontFamily: DianjiFontFamily;
  fontWeight: DianjiFontWeight;
  paperTint: DianjiPaperTint;
  fontSize: number;
  lineHeight: number;
  letterSpacing: number;
  paragraphGap: number;
  columnWidth: number;
  writingMode: DianjiWritingMode;
  readingFlow: DianjiReadingFlow;
  pagedColumns: DianjiPagedColumns;
  firstLineIndent: boolean;
  focusParagraph: boolean;
  foldNotes: boolean;
  justify: boolean;
  noteContrast: boolean;
  scriptDisplay: DianjiScriptDisplay;
}

export interface DianjiUiState extends DianjiTypographyState {
  view: DianjiViewMode;
  category: string;
  listMode: DianjiListMode;
  bookId: string;
  chapter: number;
  layer: DianjiLayer;
  query: string;
  filterCompleteness: string;
  filterEra: string;
  filterProvider: string;
  shelfSort?: DianjiShelfSort;
  shelfSortDir?: DianjiShelfSortDir;
  showParaNo: boolean;
  showPages: boolean;
  zhupi: boolean;
  meipi?: boolean;
  entities?: boolean;
  citeFormat: CiteFormatKey;
  tocOpen: boolean;
  toolsOpen: boolean;
  inspectorTab?: DianjiInspectorTab;
  readerRev?: number;
}

export type NormalizedDianjiUiState = Required<DianjiUiState>;

export interface DianjiTypographyPreset {
  id: "codex" | "comfort" | "vertical" | "collation";
  label: string;
  desc: string;
  specimen: string;
  paperTint: DianjiPaperTint;
  fontFamily: DianjiFontFamily;
  patch: Partial<DianjiUiState>;
}

export const DEFAULT_DIANJI_TYPOGRAPHY: DianjiTypographyState = {
  fontFamily: "serif",
  fontWeight: 400,
  paperTint: "theme",
  fontSize: 17,
  lineHeight: 1.9,
  letterSpacing: 0.04,
  paragraphGap: 14,
  columnWidth: 720,
  writingMode: "horizontal",
  readingFlow: "scroll",
  pagedColumns: 2,
  firstLineIndent: false,
  focusParagraph: false,
  foldNotes: false,
  justify: false,
  noteContrast: false,
  scriptDisplay: "hans",
};

export const DIANJI_TYPOGRAPHY_PRESETS: readonly DianjiTypographyPreset[] = [
  {
    id: "codex",
    label: "宋刻精读",
    desc: "思源宋体 · 澄心暖宣",
    specimen: "宋",
    paperTint: "warm",
    fontFamily: "serif",
    patch: {
      fontFamily: "serif",
      fontWeight: 400,
      paperTint: "warm",
      fontSize: 17,
      lineHeight: 1.9,
      letterSpacing: 0.04,
      paragraphGap: 14,
      columnWidth: 720,
      writingMode: "horizontal",
      firstLineIndent: false,
      focusParagraph: false,
      showParaNo: true,
      showPages: true,
    },
  },
  {
    id: "comfort",
    label: "大字舒目",
    desc: "文楷宽行 · 淡竹护眼",
    specimen: "舒",
    paperTint: "bamboo",
    fontFamily: "kai",
    patch: {
      fontFamily: "kai",
      fontWeight: 400,
      paperTint: "bamboo",
      fontSize: 20,
      lineHeight: 2.05,
      letterSpacing: 0.05,
      paragraphGap: 18,
      columnWidth: 760,
      writingMode: "horizontal",
      firstLineIndent: true,
      focusParagraph: false,
      showParaNo: false,
      showPages: false,
    },
  },
  {
    id: "vertical",
    label: "竖排线装",
    desc: "仿宋直排 · 古籍右起",
    specimen: "直",
    paperTint: "warm",
    fontFamily: "fangsong",
    patch: {
      fontFamily: "fangsong",
      fontWeight: 400,
      paperTint: "warm",
      fontSize: 19,
      lineHeight: 2.1,
      letterSpacing: 0.08,
      paragraphGap: 16,
      writingMode: "vertical",
      readingFlow: "scroll",
      firstLineIndent: false,
      focusParagraph: false,
      showParaNo: false,
      showPages: true,
    },
  },
  {
    id: "collation",
    label: "考据校勘",
    desc: "思源宋体 · 随主题全显",
    specimen: "校",
    paperTint: "theme",
    fontFamily: "serif",
    patch: {
      fontFamily: "serif",
      fontWeight: 500,
      paperTint: "theme",
      fontSize: 15,
      lineHeight: 1.75,
      letterSpacing: 0.02,
      paragraphGap: 10,
      columnWidth: 820,
      writingMode: "horizontal",
      firstLineIndent: false,
      focusParagraph: true,
      showParaNo: true,
      showPages: true,
      noteContrast: true,
      zhupi: true,
    },
  },
];
