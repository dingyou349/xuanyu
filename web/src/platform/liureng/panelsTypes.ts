/**
 * 大六壬右栏八面板与引擎上下文完整类型定义（零 explicit any）。
 */

export type LiurenRecord = Record<string, unknown>;

export interface LiurenEngineInput {
  dayGanZi: string;
  timeGanZi: string;
  monthGanZi: string;
  yearGanZi: string;
  sign: string;
  isDiurnal: boolean;
  guirengType: number;
  tuWangShuai?: "siji" | "huotu";
  yearShenShaSort?: "sanyuan" | "suigui";
  zhanCategory?: string;
  zhangshengElem?: string;
  runyear?: unknown;
  benMingBranch?: string;
  prebuilt?: { chartLite?: { objects?: unknown[]; [key: string]: unknown }; [key: string]: unknown } | null;
}

export interface LiurenEngineLayout {
  yue?: string;
  timezi?: string;
  guizi?: string;
  downZi: string[];
  upZi: string[];
  houseTianJiang: string[];
  [key: string]: unknown;
}

export interface LiurenEngineKe {
  raw?: string[][];
  lines?: string[];
  [key: string]: unknown;
}

export interface LiurenEngineSanChuan {
  name?: string;
  cuang?: string[];
  tianJiang?: string[];
  liuQin?: string[];
  dunGan?: string[];
  [key: string]: unknown;
}

export interface LiurenContext {
  dayGan?: string;
  dayZhi?: string;
  dayGanZi?: string;
  dayGanWuXing?: string;
  yearBranch?: string;
  monthBranch?: string;
  timeBranch?: string;
  yueGeneralBranch?: string;
  guizi?: string;
  dayGuiBranch?: string;
  nightGuiBranch?: string;
  dayNight?: string;
  xunHeadGanZi?: string;
  xunHeadBranch?: string;
  xunTailBranch?: string;
  xunKongBranches?: string[];
  yiMaBranches?: string[];
  dingHorseBranches?: string[];
  horseBranches?: string[];
  ke1Up?: string;
  ke3Up?: string;
  runYearBranch?: string;
  benMingBranch?: string;
  courseName?: string;
  courseBranches?: string[];
  sanChuanBranches?: string[];
  sanChuanGans?: string[];
  sanChuanText?: string;
  sanChuanGodText?: string;
  season?: Record<string, string>;
  seasonMap?: Record<string, string>;
  guChenBranch?: string;
  guaSuBranch?: string;
  panStyle?: { name?: string; [key: string]: unknown } | null;
  jieqi?: string;
  branchGodMap?: Record<string, string>;
  layout?: LiurenEngineLayout;
  keData?: LiurenEngineKe;
  sanChuan?: LiurenEngineSanChuan;
  [key: string]: unknown;
}

export interface LiurenReferenceItem {
  key: string;
  name: string;
  evidence?: string[];
  [key: string]: unknown;
}

export interface LiurenOverviewItem extends LiurenReferenceItem {
  group?: string;
}

export interface LiurenBiFaItem {
  no: number;
  name: string;
  verse?: string;
  explain: string;
  tier?: string;
  evidence?: string[];
  [key: string]: unknown;
}

export interface LiurenWangShuaiItem {
  pos: string;
  zhi: string;
  wx: string;
  ws: string;
}

export interface LiurenKongZhenJiaItem {
  zhi: string;
  wx: string;
  kind: string;
  ws: string;
  basis: string;
  inSanChuan?: boolean;
}

export interface LiurenKongLocHit {
  pos: string;
  branch: string;
  note: string;
}

export interface LiurenXianKongItem {
  god: string;
  seat: string;
}

export interface LiurenKongLoc {
  hits: LiurenKongLocHit[];
  xianKong: LiurenXianKongItem[];
  allSanChuanKong?: boolean;
}

export interface LiurenDunItem {
  pos: string;
  branch: string;
  gan?: string;
  liuqin?: string;
  flags: string[];
  note: string;
}

export interface LiurenNianMingItem {
  label: string;
  branch: string;
  isKong?: boolean;
  note: string;
}

export interface LiurenGuiSpecialItem {
  type: string;
  note: string;
}

export interface LiurenShenShaBadgeItem {
  name: string;
  branch: string;
  brief: string;
  color?: string;
  luck?: string;
  inCourse?: boolean;
}

export interface LiurenJianChuanItem {
  name: string;
  kind: string;
  wuxing?: string;
  dir?: string;
  text: string;
}

export interface LiurenShenShaData {
  list: LiurenShenShaBadgeItem[];
  yearList: LiurenShenShaBadgeItem[];
  monthList: LiurenShenShaBadgeItem[];
  guiSpecials: LiurenGuiSpecialItem[];
  jianchuan: LiurenJianChuanItem | null;
  wangShuai: LiurenWangShuaiItem[];
  kongZhenJia: LiurenKongZhenJiaItem[];
  kongLoc: LiurenKongLoc;
  dun: LiurenDunItem[];
  nianMing: LiurenNianMingItem[];
}

export interface LiurenZhanCategory {
  key: string;
  name: string;
  [key: string]: unknown;
}

export interface LiurenZhanDuanEntry {
  key: string;
  name: string;
  mainYong: string[];
  yongLuo: string[];
  keyJiangPresent: string[];
  keyJiangAbsent: string[];
  favor: string[];
  avoid: string[];
  sanChuanTip: string;
  relBifa: LiurenBiFaItem[];
}

export interface LiurenYingQiItem {
  method: string;
  dirs: string[];
  note: string;
}

export interface LiurenXiangRelationNote {
  type: string;
  note: string;
}

export interface LiurenXiangWuxing {
  keyword: string;
  person: string;
  body: string;
  affair: string;
}

export interface LiurenXiangDetail {
  branch: string;
  shenName?: string;
  wuxing?: string;
  wuxingXiang?: LiurenXiangWuxing | null;
  direction?: string;
  liuqin?: string;
  zhangsheng?: string;
  zhangshengElem?: string;
  yima?: string;
  symbol?: string;
  relations?: string[];
  relationNotes?: LiurenXiangRelationNote[];
}

export interface LiurenXiangRow {
  branch: string;
  xiang: LiurenXiangDetail;
}

export interface LiurenQiZhengItem {
  key: string;
  name: string;
  branch?: string;
  wx?: string;
  deg?: number | null;
  retro?: boolean;
  isYue?: boolean;
}

export interface LiurenSanChuanRelationNode {
  pos: string;
  branch: string;
  wuxing: string;
  tags: string[];
}

export interface LiurenSanChuanRelationLink {
  from: string;
  to: string;
  rel: string;
}

export interface LiurenSanChuanRelationFacts {
  nodes: LiurenSanChuanRelationNode[];
  links: LiurenSanChuanRelationLink[];
  [key: string]: unknown;
}

export interface LiurenInfoProjection {
  fourColumns: Record<string, string>;
  dayGanZi: unknown;
  dayGan: unknown;
  dayZhi: unknown;
  yearBranch: unknown;
  monthBranch: unknown;
  timeBranch: unknown;
  yueGeneralBranch: unknown;
  guizi: unknown;
  dayGuiBranch: unknown;
  nightGuiBranch: unknown;
  dayNight: unknown;
  xunHeadGanZi: unknown;
  xunHeadBranch: unknown;
  xunTailBranch: unknown;
  xunKongBranches: string[];
  yiMaBranches: string[];
  dingHorseBranches: string[];
  horseBranches: string[];
  ke1Up: unknown;
  ke3Up: unknown;
  runYearBranch: unknown;
  courseName: unknown;
  sanChuanText: unknown;
  sanChuanGodText: unknown;
  season: unknown;
  seasonMap: Record<string, string> | undefined;
  guChenBranch: unknown;
  guaSuBranch: unknown;
  panStyleName: string;
  jieqi: unknown;
  zhangshengElem: string;
}

export interface LiurenInfoGroup {
  title: string;
  rows: Array<{ key: string; value: string }>;
}

export interface LiurenPanels {
  ok: boolean;
  error?: string;
  context: LiurenContext;
  engine: {
    chartObj: LiurenRecord;
    liureng: LiurenRecord;
    layout: LiurenEngineLayout;
    ke: LiurenEngineKe;
    sanChuan: LiurenEngineSanChuan;
  };
  input: LiurenEngineInput;
  zhangshengElem: string;
  bifa: LiurenBiFaItem[];
  bifaAll: LiurenBiFaItem[];
  bifaMatchers: Set<number>;
  shensha: LiurenShenShaData;
  dage: LiurenReferenceItem[];
  xiaoju: LiurenReferenceItem[];
  xiaojuMain: LiurenReferenceItem[];
  xiaojuReferences: LiurenReferenceItem[];
  overview: LiurenOverviewItem[];
  dageText: (item: unknown) => string;
  xiaojuText: (item: unknown) => string;
  overviewText: (item: unknown) => string;
  zhanduan: {
    categories: LiurenZhanCategory[];
    byCategory: Record<string, LiurenZhanDuanEntry | null>;
    key: string;
    current: LiurenZhanDuanEntry | null;
  };
  yingqi: LiurenYingQiItem[];
  xiang: LiurenXiangRow[];
  sanChuanRelation: { facts: LiurenSanChuanRelationFacts | null; lines: string[] };
  qizheng: LiurenQiZhengItem[];
  qizhengMissing: string[];
  info: { projection: LiurenInfoProjection; groups: LiurenInfoGroup[] };
}
