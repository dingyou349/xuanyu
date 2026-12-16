import { isRecord } from "./qimenTypes";

export interface FaDangerItem {
  palaceName?: string;
  type?: string;
  oneChar?: string;
  symbol?: string;
  severity?: string | number;
  note?: string;
}

export interface FaWuHePair {
  ganA?: string;
  ganB?: string;
  nameA?: string;
  palaceA?: string | number;
  nameB?: string;
  palaceB?: string | number;
  sameP?: boolean;
}

export interface FaWuHeData {
  pairs?: FaWuHePair[];
  tianDiHe?: unknown[];
}

export interface FaPanTypeInfo {
  type?: string;
  text?: string;
}

export interface FaGuGuaItem {
  name?: string;
  zhi?: string;
  jie?: string;
}

export interface FaDocItem {
  gan: string;
  text?: string;
}

export interface FaPlacementItem {
  where?: string;
  text?: string;
}

export interface FaJieHuaItem {
  palaceName?: string;
  worstSeverity?: string | number;
  tianGan?: string;
  duiZhi?: string;
  mie?: string[];
  placements?: FaPlacementItem[];
  notes?: string[];
}

export interface FaProtectItem {
  label?: string;
  gan?: string;
  palaceName?: string;
  palaceNum?: number;
  advice?: string;
}

export interface FaPositionRef {
  symbol?: string;
  palaceName?: string;
}

export interface FaYongShenData {
  yongShenText?: string;
  dayGan?: FaPositionRef;
  timeGan?: FaPositionRef;
}

export interface FaWealthItem {
  name?: string;
  note?: string;
  symbol?: string;
  palaceName?: string;
  hazards?: string[];
}

export interface FaGanCaiItem {
  src?: string;
  symbol?: string;
  palaceName?: string;
}

export interface FaWealthData {
  month?: { zhi?: string; relation?: string };
  industryHint?: string;
  items?: FaWealthItem[];
  ganCai?: FaGanCaiItem[];
}

export interface FaCareerItem {
  name?: string;
  note?: string;
  palaceName?: string;
}

export interface FaCareerRelItem {
  rel?: string;
  symbol?: string;
  palaceName?: string;
}

export interface FaCareerData {
  industryHint?: string;
  items?: FaCareerItem[];
  fuShi?: FaCareerRelItem[];
  zhuGan?: FaCareerRelItem[];
}

export interface FaRomanceItem {
  name?: string;
  symbol?: string;
  palaceName?: string;
}

export interface FaRomanceData {
  zhengYuan?: FaRomanceItem[];
  taoHua?: { muYu?: { zhi?: string; palaceName?: string } };
  trouble?: string[];
  zhanTaoHua?: string;
}

export interface FaSourceAnalysis {
  dangers: FaDangerItem[];
  wuHe?: FaWuHeData;
  panType?: FaPanTypeInfo;
  guGua?: FaGuGuaItem[];
  doc?: FaDocItem[];
  jieHua: FaJieHuaItem[];
  protect: FaProtectItem[];
  yongShen?: FaYongShenData;
  wealth?: FaWealthData;
  career?: FaCareerData;
  romance?: FaRomanceData;
}

export interface FaRpcReply {
  ResultCode: number;
  Result: unknown;
  fullQimenModuleAvailable: false;
}

export interface RawFaPan {
  cells: unknown[];
  ganzhi?: Record<string, unknown>;
}

export function isRawFaPan(v: unknown): v is RawFaPan {
  return isRecord(v) && Array.isArray(v.cells);
}

export function isValidFaSourceAnalysis(data: unknown): data is FaSourceAnalysis {
  return isRecord(data) && Array.isArray(data.dangers) && Array.isArray(data.jieHua) && Array.isArray(data.protect);
}
