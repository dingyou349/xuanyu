import {
  AstroMsg as RAW_ASTRO_MSG,
  AstroMsgCN as RAW_ASTRO_MSG_CN,
  AstroTxtMsg as RAW_ASTRO_TXT_MSG,
} from "../astroClassical/astroText.js";
import {
  EGYPTIAN_TERMS as RAW_EGYPTIAN_TERMS,
  LIST_SU as RAW_LIST_SU,
  LIST_SU_RELATION as RAW_LIST_SU_RELATION,
  SU27 as RAW_SU27,
  SignsProp as RAW_SIGNS_PROP,
  TERMS_TABLES_BY_VARIANT as RAW_TERMS_TABLES_BY_VARIANT,
} from "../astroClassical/astroConst.js";
import { AstroColor as RAW_DARK_REFERENCE_COLORS } from "../astroClassical/astroColor8.js";
import {
  appendAstroMeaningTips as rawAppendAstroMeaningTips,
  buildAspectMeaningTip as rawBuildAspectMeaningTip,
  buildMeaningTipByCategory as rawBuildMeaningTipByCategory,
  buildSignMeaningTip as rawBuildSignMeaningTip,
} from "../astroClassical/astroMeaningData.js";
import { termsTableForVariant as rawTermsTableForVariant } from "../astroClassical/hellenisticData.js";
import { faceAt as rawFaceAt } from "../astroClassical/dignities.js";

export type AstroTermsSegment = readonly [string, number, number];
export type AstroTermsTable = Record<string, readonly AstroTermsSegment[]>;

export interface AstroSignPropEntry {
  Ruler: string;
  Exalt: string | null;
  Exile: string;
  Fall: string | null;
  Trip: readonly [string, string, string];
  FallDeg: number | null;
  ExaltDeg: number | null;
}

export interface AstroSu27Term {
  lon: number;
  size: number;
}

export interface AstroClassicalMeaningTip {
  title?: string;
  tips?: string[];
}

export interface AstroFaceResult {
  faceIndex: number;
  ruler: string | null;
}

export const AstroMsg: Record<string, string> = RAW_ASTRO_MSG;
export const AstroMsgCN: Record<string, string> = RAW_ASTRO_MSG_CN;
export const AstroTxtMsg: Record<string, string> = RAW_ASTRO_TXT_MSG;
export const SignsProp: Record<string, AstroSignPropEntry> = RAW_SIGNS_PROP;
export const EGYPTIAN_TERMS: AstroTermsTable = RAW_EGYPTIAN_TERMS;
export const TERMS_TABLES_BY_VARIANT: readonly AstroTermsTable[] = RAW_TERMS_TABLES_BY_VARIANT;
export const LIST_SU: readonly string[] = RAW_LIST_SU;
export const LIST_SU_RELATION: readonly string[] = RAW_LIST_SU_RELATION;
export const SU27: Record<string, AstroSu27Term> = RAW_SU27;
export const DARK_REFERENCE_COLORS: Record<string, string> = RAW_DARK_REFERENCE_COLORS;

export function buildMeaningTipByCategory(
  category: string,
  key: string,
): AstroClassicalMeaningTip | null {
  return rawBuildMeaningTipByCategory(category, key) ?? null;
}

export function appendAstroMeaningTips(
  baseTip: AstroClassicalMeaningTip,
  category: string,
  key: string,
): AstroClassicalMeaningTip {
  return rawAppendAstroMeaningTips(baseTip, category, key);
}

export function buildSignMeaningTip(signKey: string): AstroClassicalMeaningTip | null {
  return rawBuildSignMeaningTip(signKey) ?? null;
}

export function buildAspectMeaningTip(
  aspDeg: number,
  objA: { id: string },
  objB: { id: string },
): AstroClassicalMeaningTip | null {
  return rawBuildAspectMeaningTip(aspDeg, objA, objB) ?? null;
}

export function termsTableForVariant(
  variant: unknown,
  isDiurnal: boolean,
  baseTables: readonly AstroTermsTable[],
  egyptianFallback: AstroTermsTable,
  opts?: Record<string, unknown>,
): AstroTermsTable {
  return rawTermsTableForVariant(variant, isDiurnal, baseTables, egyptianFallback, opts);
}

export function faceAt(lon: number): AstroFaceResult {
  return rawFaceAt(lon);
}
