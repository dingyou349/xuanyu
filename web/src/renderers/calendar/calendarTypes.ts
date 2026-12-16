import type { CalendarDayRow } from "../../platform/calendar/monthCalendar";
import type { TongshuSettings } from "../../platform/calendar/tongshuSettings";

export interface CalendarMonthData {
  prevDays: CalendarDayRow[];
  days: CalendarDayRow[];
  nextDays: CalendarDayRow[];
}

export type AlmanacView = "nongli" | "huangli" | "tongshu" | "year" | "rizi";

export interface CalendarChartParams {
  date?: string;
  time?: string;
  hour?: number | string | null;
  ad?: number | string;
  zone?: string;
  lon?: number | string;
  longitude?: number | string;
  options?: {
    ad?: number | string;
  };
}

export interface CalendarChartInput {
  kind?: string;
  name?: string;
  params?: CalendarChartParams;
  result?: unknown;
}

export interface AlmanacHourEntry {
  ganzhi: string;
  range: string;
  tianshen?: string;
  luck?: string;
  yi?: string[];
  ji?: string[];
  chong?: string;
  sha?: string;
}

export interface AlmanacDay {
  input: { y: number; m: number; d: number; hour?: number };
  solar: { ymd: string; week: string; festivals?: string[] };
  lunar: {
    text: string;
    yearGZ: string;
    monthGZ: string;
    dayGZ: string;
    shengxiao: string;
    jieqi?: string;
    jieqiTime?: string;
  };
  jianchu: { name: string; jx?: string; desc?: string };
  huanghei: { dao: string; shen: string; jx?: string };
  tianshen?: { name?: string; type?: string; luck?: string };
  xiu: { name: string; xiang?: string; luck?: string };
  chong?: { desc?: string; sha?: string };
  yi?: string[];
  ji?: string[];
  jishen?: string[];
  xiongsha?: string[];
  pengzu?: { gan?: string; zhi?: string };
  tai?: string;
  positions?: {
    xi?: string;
    fu?: string;
    cai?: string;
    yangGui?: string;
    yinGui?: string;
  };
  nayin?: string;
  lu?: string;
  nineStar?: { name?: string };
  hou?: string;
  liuyao?: string;
  yuexiang?: string;
  shujiu?: string | null;
  fu?: string | null;
  times?: AlmanacHourEntry[];
  yearGods?: {
    yearGanZhi?: string;
    taisui?: { dir?: string };
    suipo?: { zhi?: string; dir?: string };
    sansha?: { ju?: string };
  };
}

export interface TongshuSchoolNeeds {
  event?: boolean;
  liexiuUse?: boolean;
  mingYear?: boolean;
}

export interface TongshuSchoolMeta {
  key?: string;
  label?: string;
  note?: string;
  needs?: TongshuSchoolNeeds;
}

export interface TongshuTermItem {
  name: string;
}

export interface EventCategoryOption {
  key: string;
  label: string;
  sensitive?: boolean;
}

export interface DonggongVerdict {
  level?: "yi" | "ji" | "conflict" | "neutral" | string;
  hits?: string[];
}

export interface DonggongDayResult {
  dayGZ?: string;
  jianchu?: string;
  zhi?: string;
  verdict?: { level?: string; text?: string };
  jinshen?: { hit?: boolean; full?: string };
  sanxing?: string;
  sansha?: { dir?: string; zhi?: string[] };
  text?: string;
  notes?: string[];
}

export interface DonggongMonthRow {
  d: number;
  ymd: string;
  r: DonggongDayResult;
  yv: DonggongVerdict;
}

export interface QimenHourRow {
  hourZhi: string;
  range?: string;
  sum?: number | string;
  jx?: string;
  shi?: string;
  jie?: string;
  note?: string;
}

export interface QimenDayResult {
  dayGZ?: string;
  bestHours?: string[];
  rows?: QimenHourRow[];
}

export interface LiexiuHitStar {
  name: string;
  hitInfo?: string;
}

export interface LiexiuStar {
  name: string;
  desc?: string;
  建宅?: string;
  修造?: string;
  安葬?: string;
  造命?: string;
  [key: string]: string | undefined;
}

export interface LiexiuDayResult {
  hitStars?: LiexiuHitStar[];
  stars?: LiexiuStar[];
}

export interface LiexiuPoint {
  ymd: string;
  name?: string;
  info?: string;
}

export interface LiexiuNearestPoint extends LiexiuPoint {
  diff: number;
}

export interface LiexiuContext {
  points: LiexiuPoint[];
  nearest: LiexiuNearestPoint | null;
}

export interface WutuDayResult {
  star?: string;
  jx?: string;
  isSun?: boolean;
  isMoon?: boolean;
}

export interface WutuMonthRow extends WutuDayResult {
  ymd: string;
  dayInMonth?: number | string;
  dayGZ?: string;
}

export interface WutuMonthResult {
  shuoGZ?: string;
  sunDays?: Array<{ dayGZ?: string }>;
  moonDays?: Array<{ dayGZ?: string }>;
  rows?: WutuMonthRow[];
}

export interface WutuValue {
  day?: WutuDayResult;
  month?: WutuMonthResult;
}

export interface XuanKongLevel {
  jx?: string;
  name?: string;
}

export interface XuanKongRow {
  hourZhi: string;
  timeGZ?: string;
  timeGua?: number | string;
  level?: XuanKongLevel;
}

export interface XuanKongHourDetail {
  pillars?: { time?: { gz?: string } };
  geju?: { name?: string };
  level?: XuanKongLevel;
  dayVsMingRel?: string;
}

export interface XuanKongDayResult {
  year?: { gz?: string };
  month?: { gz?: string };
  day?: { gz?: string };
  ming?: { gz?: string };
  bestHours?: string[];
  rows?: XuanKongRow[];
}

export interface XuanKongValue {
  day?: XuanKongDayResult;
  hours?: Array<{ hourZhi: string; result?: XuanKongHourDetail }>;
}

export type TongshuValue =
  | DonggongDayResult
  | QimenDayResult
  | LiexiuDayResult
  | WutuValue
  | XuanKongValue;

export interface TongshuComputed {
  kind: string;
  school: TongshuSchoolMeta;
  needs: TongshuSchoolNeeds;
  value?: TongshuValue;
  error?: string;
}

export interface HuangliMonthDayRow extends CalendarDayRow {
  hd: AlmanacDay | null;
  wt: WutuDayResult | null;
}

export interface HuangliMonthData {
  days: HuangliMonthDayRow[];
  prevDays: CalendarDayRow[];
  nextDays: CalendarDayRow[];
}

export interface YearAuspiciousReason {
  t: string;
  text: string;
}

export interface YearAuspiciousRow {
  ymd: string;
  week: string;
  lunar: string;
  ganzhi: string;
  jianchu: string;
  xiu: string;
  huangdao: string;
  score: number;
  reasons?: YearAuspiciousReason[];
}

export interface YearAuspiciousCategoryResult {
  list?: YearAuspiciousRow[];
}

export type YearAuspiciousBoard =
  | { ok: true; value: Record<string, YearAuspiciousCategoryResult | undefined> }
  | { ok: false; error: string };

export interface RiziReason {
  t: string;
  text: string;
}

export interface RiziPerPersonScore {
  role: string;
  name?: string;
  shengxiao?: string;
  score: number;
  reasons?: RiziReason[];
}

export interface RiziCandidateRow {
  ymd: string;
  week: string;
  lunar: string;
  ganzhi: string;
  jianchu: string;
  huangdao: string;
  tongshuScore: number;
  score: number;
  tongshuReasons?: RiziReason[];
  perPerson?: RiziPerPersonScore[];
}

export interface RiziPersonalizedResult {
  label?: string;
  list?: RiziCandidateRow[];
}

export interface RiziSkillPerson {
  id: string;
  bazi?: unknown;
}

export interface TongshuBoardSelection {
  settings: TongshuSettings;
  ymd: string;
}

export const RIZI_ROLE_LABEL: Record<string, string> = {
  self: "本人",
  spouse: "配偶",
  family: "家人",
};
