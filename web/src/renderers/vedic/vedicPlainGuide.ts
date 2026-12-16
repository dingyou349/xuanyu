import {
  INDIA_PLANET_CN_NAMES,
  INDIA_PLANET_COLORS,
  INDIA_PLANET_LABELS,
  INDIA_PLANET_SHORT_CN,
  NAKSHATRAS,
  SIGN_NAMES,
  type VedicPlanetNotation,
} from './vedicConstants';
import {
  calculateVimshottariDasha,
  formatDuration,
  normalizeDegree,
} from './vedicDashaHelper';
import { formatIndiaDegree } from './vedicChartDisplay';
import { parseDateTimeMs } from '../../platform/calendar/dateTimeParse';
import {
  studioPinnedSidebarStorageKey,
  studioPreferenceStorageKey,
  studioViewModeStorageKey,
  type StudioViewMode,
} from '../../hooks/useStudioPreferences';
import { readStringStorage, writeStringStorage } from '../shared/rendererStorage';
import {
  PLANET_DISPLAY_ORDER,
  VEDIC_DIGNITY_META,
  VEDIC_GRAHA_GUIDE,
  VEDIC_NAKSHATRA_TRAITS,
  VEDIC_SIGN_RULERS,
  dashaKeyToPlanetId,
  findNativeDashaBlock,
  findObjectById,
  readDashaLordKey,
  readDashaLordLabel,
  resolveSignNumberFromObject,
  resolveVedicHouse,
  vedicChartContext,
} from './vedicPlainGuideData';
import { asRecord, asRecordArray, asString, type VedicNakshatraInfo } from './vedicTypes';

export {
  VEDIC_GLOSSARY_ITEMS,
  type VedicGrahaGuideEntry,
  type VedicHouseGuideEntry,
} from './vedicPlainGuideData';
export {
  buildVedicInspectorData,
  type VedicHouseInspectorData,
  type VedicInspectorData,
  type VedicPlanetInspectorData,
  type VedicSelectedTarget,
} from './vedicInspectorBuilder';

export type VedicViewMode = StudioViewMode;

export const VEDIC_VIEW_MODE_STORAGE_KEY = studioViewModeStorageKey('vedic');
export const VEDIC_NOTATION_STORAGE_KEY = studioPreferenceStorageKey('vedic', 'notation');
export const VEDIC_PINNED_SIDEBAR_STORAGE_KEY = studioPinnedSidebarStorageKey('vedic');
const LEGACY_VEDIC_NOTATION_KEY = 'xuanyu.vedic.notation';

export function readVedicNotation(): VedicPlanetNotation | null {
  const raw = readStringStorage(VEDIC_NOTATION_STORAGE_KEY);
  if (raw === 'cn' || raw === 'abbr' || raw === 'glyph') return raw;
  const legacy = readStringStorage(LEGACY_VEDIC_NOTATION_KEY);
  if (legacy === 'cn' || legacy === 'abbr' || legacy === 'glyph') {
    writeStringStorage(VEDIC_NOTATION_STORAGE_KEY, legacy);
    return legacy;
  }
  return null;
}

export const writeVedicNotation = (mode: VedicPlanetNotation): void => {
  writeStringStorage(VEDIC_NOTATION_STORAGE_KEY, mode);
};

export interface VedicBigFourSummary {
  lagna: {
    signNumber: number;
    signName: string;
    degree: string;
    nakshatra: string;
    lordId: string;
    lordCn: string;
    lordHouse: number | null;
  } | null;
  moon: {
    signNumber: number;
    signName: string;
    degree: string;
    house: number | null;
  } | null;
  nakshatra: {
    name: string;
    zhName: string;
    pada: number | null;
    lordCn: string;
    trait: string;
  } | null;
  atmakaraka: {
    planetId: string;
    planetCn: string;
    signName: string;
    degree: string;
    keyword: string;
  } | null;
  currentDasha: {
    system: string;
    mahaLordId: string;
    mahaLabel: string;
    mahaRange: string;
    antarLordId: string | null;
    antarLabel: string | null;
    antarRange: string | null;
    progressPct: number | null;
  } | null;
}

export interface VedicPlanetRowSummary {
  id: string;
  cnName: string;
  shortCn: string;
  abbr: string;
  color: string;
  signNumber: number | null;
  signName: string;
  degree: string;
  house: number | null;
  nakshatra: string;
  pada: number | null;
  dignityKey: string | null;
  dignityLabel: string | null;
  dignityTone: 'strong' | 'good' | 'neutral' | 'weak' | null;
  retrograde: boolean;
  combust: boolean;
  vargottama: boolean;
  karakaLabel: string | null;
  shadbalaTotal: number | null;
}

export function extractVedicBigFour(
  chartObj: unknown,
  ascSignNumber: number,
  birthDate?: string,
  birthTime?: string,
  _zone?: unknown,
): VedicBigFourSummary {
  const { objects, jyotish, stateById, nakshatras } = vedicChartContext(chartObj);

  // 1. Lagna (Ascendant)
  const ascObj = findObjectById(objects, 'Asc');
  const lagnaSign = resolveSignNumberFromObject(ascObj) ?? (ascSignNumber >= 1 && ascSignNumber <= 12 ? ascSignNumber : null);
  const lagnaLordId = lagnaSign ? VEDIC_SIGN_RULERS[lagnaSign] : '';
  const lagnaLordObj = lagnaLordId ? findObjectById(objects, lagnaLordId) : null;
  const lagnaLordSign = resolveSignNumberFromObject(lagnaLordObj);
  const lagnaLordHouse = resolveVedicHouse(stateById[lagnaLordId], lagnaLordSign, lagnaSign);
  const ascNak = (asRecord(nakshatras.Asc) || asRecord(nakshatras.Ascendant) || asRecord(stateById.Asc?.nakshatra)) as VedicNakshatraInfo | null;
  const ascNakName = asString(ascNak?.name);
  const lagna = lagnaSign
    ? {
        signNumber: lagnaSign,
        signName: SIGN_NAMES[lagnaSign] || `第 ${lagnaSign} 座`,
        degree: ascObj ? formatIndiaDegree(ascObj.signlon ?? ascObj.lon, 'full') : '',
        nakshatra: ascNakName ? `${VEDIC_NAKSHATRA_TRAITS[ascNakName]?.zh || ascNakName}${ascNak?.pada ? ` · 第${ascNak.pada}步` : ''}` : '',
        lordId: lagnaLordId,
        lordCn: INDIA_PLANET_CN_NAMES[lagnaLordId] || lagnaLordId,
        lordHouse: lagnaLordHouse,
      }
    : null;

  // 2. Moon Sign (Rasi) & 3. Janma Nakshatra
  const moonObj = findObjectById(objects, 'Moon');
  const moonSign = resolveSignNumberFromObject(moonObj);
  const moonHouse = resolveVedicHouse(stateById.Moon, moonSign, lagnaSign);
  const moon = moonSign
    ? {
        signNumber: moonSign,
        signName: SIGN_NAMES[moonSign] || '',
        degree: moonObj ? formatIndiaDegree(moonObj.signlon ?? moonObj.lon, 'full') : '',
        house: moonHouse,
      }
    : null;

  const moonNak = (asRecord(nakshatras.Moon) || asRecord(stateById.Moon?.nakshatra)) as VedicNakshatraInfo | null;
  const moonNakName = asString(moonNak?.name);
  let nakshatra: VedicBigFourSummary['nakshatra'] = null;
  if (moonNakName) {
    const info = VEDIC_NAKSHATRA_TRAITS[moonNakName];
    const nakDef = NAKSHATRAS.find((n) => n.name === moonNakName);
    const moonNakLord = asString(moonNak?.lord);
    nakshatra = {
      name: moonNakName,
      zhName: info?.zh || asString(moonNak?.label) || moonNakName,
      pada: typeof moonNak?.pada === 'number' ? moonNak.pada : null,
      lordCn: nakDef?.lordCn || (moonNakLord ? (INDIA_PLANET_CN_NAMES[moonNakLord] || moonNakLord) : ''),
      trait: info?.trait || '本命月亮落宿，反映核心心性气质与大运开端。',
    };
  } else if (moonObj && Number.isFinite(Number(moonObj.lon))) {
    const lon = normalizeDegree(Number(moonObj.lon));
    const idx = Math.floor(lon / (360 / 27)) % 27;
    const def = NAKSHATRAS[idx];
    const pada = Math.floor((lon % (360 / 27)) / (360 / 108)) + 1;
    const info = def ? VEDIC_NAKSHATRA_TRAITS[def.name] : null;
    if (def) {
      nakshatra = {
        name: def.name,
        zhName: info?.zh || def.name,
        pada,
        lordCn: def.lordCn,
        trait: info?.trait || '本命月亮落宿，反映核心心性气质与大运开端。',
      };
    }
  }

  // 4. Atmakaraka (strictly from native jaimini.charaKarakas)
  const jaimini = asRecord(jyotish.jaimini);
  const charaList = asRecordArray(jaimini?.charaKarakas);
  const akRow = charaList.find(
    (row) =>
      row.karaka === 'AK' ||
      String(row.karaka || '').toUpperCase() === 'ATMAKARAKA' ||
      String(row.karakaLabel || '').includes('灵魂'),
  );
  let atmakaraka: VedicBigFourSummary['atmakaraka'] = null;
  if (akRow?.planet) {
    const akId = String(akRow.planet);
    const akObj = findObjectById(objects, akId);
    const akSign = resolveSignNumberFromObject(akObj);
    const guide = VEDIC_GRAHA_GUIDE[akId];
    atmakaraka = {
      planetId: akId,
      planetCn: INDIA_PLANET_CN_NAMES[akId] || akId,
      signName: akSign ? SIGN_NAMES[akSign] : (stateById[akId]?.signLabel || ''),
      degree: akObj ? formatIndiaDegree(akObj.signlon ?? akObj.lon, 'full') : '',
      keyword: guide?.keyword || '今生灵魂核心修炼课题',
    };
  }

  // 5. Current Dasha (Mahadasha + Antardasha strictly from real native dasha or valid Moon calculation)
  let currentDasha: VedicBigFourSummary['currentDasha'] = null;
  try {
    const native = findNativeDashaBlock(jyotish.dasha);
    const mahas = asRecordArray(native?.mahadashas);
    if (native && mahas.length > 0) {
      const now = Date.now();
      const activeMaha =
        mahas.find((m) => {
          const s = parseDateTimeMs(asString(m.startIso) || asString(m.start));
          const e = parseDateTimeMs(asString(m.endIso) || asString(m.end));
          return s !== null && e !== null && now >= s && now < e;
        }) || mahas.find((m) => Boolean(m.active));
      if (activeMaha) {
        const mKey = readDashaLordKey(activeMaha.lord);
        const mPid = dashaKeyToPlanetId(mKey);
        const mStart = parseDateTimeMs(asString(activeMaha.startIso) || asString(activeMaha.start));
        const mEnd = parseDateTimeMs(asString(activeMaha.endIso) || asString(activeMaha.end));
        const pct =
          mStart !== null && mEnd !== null && mEnd > mStart
            ? Math.max(0, Math.min(100, Math.round(((now - mStart) / (mEnd - mStart)) * 100)))
            : null;
        const subs = asRecordArray(activeMaha.antardashas);
        const activeAntar =
          subs.find((sub) => {
            const s = parseDateTimeMs(asString(sub.startIso) || asString(sub.start));
            const e = parseDateTimeMs(asString(sub.endIso) || asString(sub.end));
            return s !== null && e !== null && now >= s && now < e;
          }) || subs.find((sub) => Boolean(sub.active));
        const aKey = activeAntar?.lord ? readDashaLordKey(activeAntar.lord) : null;
        currentDasha = {
          system: asString(native.system) || 'Vimshottari',
          mahaLordId: mPid,
          mahaLabel: asString(activeMaha.lordLabel) || readDashaLordLabel(activeMaha.lord, mKey),
          mahaRange:
            activeMaha.start && activeMaha.end
              ? `${String(activeMaha.start).slice(0, 10)} ~ ${String(activeMaha.end).slice(0, 10)}`
              : formatDuration(Number(activeMaha.years || 0)),
          antarLordId: aKey ? dashaKeyToPlanetId(aKey) : null,
          antarLabel: aKey ? (asString(activeAntar?.lordLabel) || readDashaLordLabel(activeAntar?.lord, aKey)) : null,
          antarRange:
            activeAntar?.start && activeAntar?.end
              ? `${String(activeAntar.start).slice(0, 10)} ~ ${String(activeAntar.end).slice(0, 10)}`
              : null,
          progressPct: pct,
        };
      }
    } else if (birthDate && birthTime && moonObj && Number.isFinite(Number(moonObj.lon))) {
      const calc = calculateVimshottariDasha(chartObj, `${birthDate} ${birthTime}`, 365.25);
      const activeMaha = calc?.items?.find((it) => it.active);
      if (activeMaha) {
        const mPid = dashaKeyToPlanetId(activeMaha.lord.key);
        const now = Date.now();
        const mStart = activeMaha.startDate instanceof Date ? activeMaha.startDate.getTime() : parseDateTimeMs(activeMaha.startStr);
        const mEnd = activeMaha.endDate instanceof Date ? activeMaha.endDate.getTime() : parseDateTimeMs(activeMaha.endStr);
        const pct =
          mStart !== null && mEnd !== null && mEnd > mStart
            ? Math.max(0, Math.min(100, Math.round(((now - mStart) / (mEnd - mStart)) * 100)))
            : null;
        const activeAntar = activeMaha.antardashas?.find((sub) => sub.active);
        currentDasha = {
          system: 'Vimshottari',
          mahaLordId: mPid,
          mahaLabel: activeMaha.lord.label,
          mahaRange: `${activeMaha.startStr} ~ ${activeMaha.endStr}`,
          antarLordId: activeAntar ? dashaKeyToPlanetId(activeAntar.lord.key) : null,
          antarLabel: activeAntar ? activeAntar.lord.label : null,
          antarRange: activeAntar ? `${activeAntar.startStr} ~ ${activeAntar.endStr}` : null,
          progressPct: pct,
        };
      }
    }
  } catch {
    currentDasha = null;
  }

  return { lagna, moon, nakshatra, atmakaraka, currentDasha };
}

export function buildVedicPlanetSummaryList(chartObj: unknown, ascSignNumber: number): VedicPlanetRowSummary[] {
  const { objects, stateById, karakaById, nakshatras, shadbala } = vedicChartContext(chartObj);

  const rows: VedicPlanetRowSummary[] = [];
  for (const id of PLANET_DISPLAY_ORDER) {
    const obj = findObjectById(objects, id);
    const state = stateById[id] || (id === 'Asc' ? stateById.Ascendant : undefined);
    if (!obj && !state) continue;

    const signNumber = resolveSignNumberFromObject(obj) ?? resolveSignNumberFromObject(state);
    const house = resolveVedicHouse(state, signNumber, ascSignNumber);
    const nak = (asRecord(nakshatras[id]) ||
      (id === 'Asc' ? asRecord(nakshatras.Ascendant) : null) ||
      asRecord(state?.nakshatra)) as VedicNakshatraInfo | null;
    const nakRawName = asString(nak?.name);
    const nakName = nakRawName ? (VEDIC_NAKSHATRA_TRAITS[nakRawName]?.zh || asString(nak?.label) || nakRawName) : '';
    const digKey = state?.dignity ? String(state.dignity) : null;
    const digMeta = digKey ? VEDIC_DIGNITY_META[digKey] : null;
    const shad = shadbala[id];

    rows.push({
      id: obj?.id || id,
      cnName: INDIA_PLANET_CN_NAMES[id] || id,
      shortCn: INDIA_PLANET_SHORT_CN[id] || id,
      abbr: INDIA_PLANET_LABELS[id] || id,
      color: INDIA_PLANET_COLORS[id] || 'var(--xy-text)',
      signNumber,
      signName: signNumber ? SIGN_NAMES[signNumber] : (state?.signLabel || '暂无数据'),
      degree: obj ? formatIndiaDegree(obj.signlon ?? obj.lon, 'full') : formatIndiaDegree(state?.signlon, 'full'),
      house,
      nakshatra: nakName || '—',
      pada: typeof nak?.pada === 'number' ? nak.pada : null,
      dignityKey: digKey,
      dignityLabel: digMeta?.label || digKey,
      dignityTone: digMeta?.tone || null,
      retrograde: Boolean(state?.retrograde ?? (obj && Number(obj.lonspeed) < 0)),
      combust: Boolean(state?.combust),
      vargottama: Boolean(state?.vargottama),
      karakaLabel: karakaById[id]?.karakaLabel || null,
      shadbalaTotal: typeof shad?.totalVirupa === 'number' && Number.isFinite(shad.totalVirupa) ? shad.totalVirupa : null,
    });
  }
  return rows;
}
