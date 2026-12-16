import {
  INDIA_PLANET_CN_NAMES,
  INDIA_PLANET_COLORS,
  INDIA_PLANET_LABELS,
  NAKSHATRAS,
  SIGN_EN_NAMES,
  SIGN_NAMES,
} from './vedicConstants';
import { normalizeDegree } from './vedicDashaHelper';
import { formatIndiaDegree, indiaAspectedSigns } from './vedicChartDisplay';
import {
  VEDIC_DIGNITY_META,
  VEDIC_GRAHA_GUIDE,
  VEDIC_HOUSE_GUIDE,
  VEDIC_NAKSHATRA_TRAITS,
  VEDIC_SIGN_RULERS,
  canonicalPlanetId,
  findObjectById,
  resolveSignNumberFromObject,
  resolveVedicHouse,
  vedicChartContext,
} from './vedicPlainGuideData';
import { asRecord, asRecordArray, asString, type VedicNakshatraInfo } from './vedicTypes';

export type VedicSelectedTarget =
  | { kind: 'planet'; planetId: string }
  | { kind: 'house'; houseNumber: number; signNumber: number };

export interface VedicPlanetInspectorData {
  kind: 'planet';
  planetId: string;
  cnName: string;
  abbr: string;
  sanskrit: string;
  color: string;
  nature: string;
  natureTone: 'good' | 'warn' | 'neutral' | 'accent';
  keyword: string;
  signName: string;
  degree: string;
  lonText: string;
  house: number | null;
  houseTitle: string;
  nakshatraText: string;
  nakLordCn: string;
  dignityLabel: string | null;
  dignityTone: 'strong' | 'good' | 'neutral' | 'weak' | null;
  dignityPlain: string | null;
  flags: string[];
  karakaText: string | null;
  shadbalaTotal: number | null;
  aspectedHouses: Array<{ house: number; signName: string; houseTitle: string }>;
  plain: string;
  proNote: string;
  aiPrompt: string;
}

export interface VedicHouseInspectorData {
  kind: 'house';
  houseNumber: number;
  signNumber: number;
  signName: string;
  title: string;
  sanskrit: string;
  category: string;
  karaka: string;
  rulerId: string;
  rulerCn: string;
  rulerHouse: number | null;
  rulerSignName: string;
  occupants: Array<{ id: string; cnName: string; degree: string; color: string }>;
  savBindu: number | null;
  bhavaBala: number | null;
  plain: string;
  proNote: string;
  aiPrompt: string;
}

export type VedicInspectorData = VedicPlanetInspectorData | VedicHouseInspectorData;

export function buildVedicInspectorData(
  chartObj: unknown,
  target: VedicSelectedTarget,
  ascSignNumber: number,
  aspectParadigm = 'graha',
): VedicInspectorData | null {
  const { objects, jyotish, stateById, karakaById, nakshatras, shadbala } = vedicChartContext(chartObj);

  if (target.kind === 'planet') {
    const canon = canonicalPlanetId(target.planetId);
    const obj = findObjectById(objects, target.planetId);
    const state = stateById[target.planetId] || stateById[canon];
    if (!obj && !state) return null;

    const signNumber = resolveSignNumberFromObject(obj) ?? resolveSignNumberFromObject(state);
    const signName = signNumber ? SIGN_NAMES[signNumber] : (state?.signLabel || '暂无数据');
    const house = resolveVedicHouse(state, signNumber, ascSignNumber);
    const houseInfo = house ? VEDIC_HOUSE_GUIDE[house] : null;
    const guide = VEDIC_GRAHA_GUIDE[canon] || {
      sanskrit: target.planetId,
      nature: '中性可变' as const,
      natureTone: 'neutral' as const,
      keyword: '星盘焦点',
      plain: '该点位参与本盘落宫与相映关系，可结合所属星座及宫主星综合观察。',
      proNote: '参考恒星黄经、宿位与分盘落座综合评估。',
    };

    const nak = (asRecord(nakshatras[target.planetId]) ||
      asRecord(nakshatras[canon]) ||
      asRecord(state?.nakshatra)) as VedicNakshatraInfo | null;
    const nakName = asString(nak?.name);
    const nakZh = nakName ? (VEDIC_NAKSHATRA_TRAITS[nakName]?.zh || asString(nak?.label) || nakName) : '';
    const nakText = nakName
      ? `${nakZh}（${nakName}）${nak?.pada ? ` · 第 ${nak.pada} 步` : ''}`
      : '暂无数据';
    const nakDef = nakName ? NAKSHATRAS.find((n) => n.name === nakName) : null;
    const nakLord = asString(nak?.lord);
    const nakLordCn = nakDef?.lordCn || (nakLord ? (INDIA_PLANET_CN_NAMES[nakLord] || nakLord) : '');

    const digKey = state?.dignity ? String(state.dignity) : null;
    const digMeta = digKey ? VEDIC_DIGNITY_META[digKey] : null;

    const flags: string[] = [];
    if (Boolean(state?.retrograde ?? (obj && Number(obj.lonspeed) < 0))) flags.push('逆行 R');
    if (state?.combust) flags.push('燃烧焦伤');
    if (state?.vargottama) flags.push('Vargottama 同座强化');

    const karaka = karakaById[target.planetId] || karakaById[canon];
    const karakaText = karaka?.karakaLabel
      ? `${karaka.karakaLabel}${karaka.karaka ? ` (${karaka.karaka})` : ''}`
      : null;

    const shad = shadbala[target.planetId] || shadbala[canon];
    const shadbalaTotal =
      typeof shad?.totalVirupa === 'number' && Number.isFinite(shad.totalVirupa) ? shad.totalVirupa : null;

    const aspectSigns = indiaAspectedSigns(chartObj, objects, obj?.id || target.planetId, aspectParadigm);
    const aspectedHouses = Array.from(aspectSigns)
      .map((sNum) => {
        const hNum = ((sNum - ascSignNumber + 12) % 12) + 1;
        return {
          house: hNum,
          signName: SIGN_NAMES[sNum] || '',
          houseTitle: VEDIC_HOUSE_GUIDE[hNum]?.title || `第 ${hNum} 宫`,
        };
      })
      .sort((a, b) => a.house - b.house);

    const cnName = INDIA_PLANET_CN_NAMES[canon] || obj?.name || target.planetId;
    const degree = obj ? formatIndiaDegree(obj.signlon ?? obj.lon, 'full') : formatIndiaDegree(state?.signlon, 'full');
    const lonNum = obj?.lon ?? state?.lon;
    const lonText = typeof lonNum === 'number' && Number.isFinite(lonNum) ? `${normalizeDegree(lonNum).toFixed(2)}°` : '暂无数据';

    const aiPrompt = `请结合我的印度占星命盘，详细解读「${cnName}（${guide.sanskrit}）」落${signName}${degree ? ` ${degree}` : ''}${
      house ? `、第 ${house} 宫（${houseInfo?.title || ''}）` : ''
    }${nakZh ? `、宿位 ${nakText}` : ''}${digMeta ? `、尊贵状态为「${digMeta.label}」` : ''}${
      flags.length ? `（${flags.join('、')}）` : ''
    }${aspectedHouses.length ? `，并照见第 ${aspectedHouses.map((h) => `${h.house}宫${h.houseTitle}`).join('、')}` : ''}的具体命理象义、D9 联动与现实发展建议。`;

    return {
      kind: 'planet',
      planetId: obj?.id || target.planetId,
      cnName,
      abbr: INDIA_PLANET_LABELS[canon] || target.planetId,
      sanskrit: guide.sanskrit,
      color: INDIA_PLANET_COLORS[canon] || 'var(--xy-accent)',
      nature: guide.nature,
      natureTone: guide.natureTone,
      keyword: guide.keyword,
      signName,
      degree,
      lonText,
      house,
      houseTitle: houseInfo?.title || '',
      nakshatraText: nakText,
      nakLordCn,
      dignityLabel: digMeta?.label || digKey,
      dignityTone: digMeta?.tone || null,
      dignityPlain: digMeta?.plain || null,
      flags,
      karakaText,
      shadbalaTotal,
      aspectedHouses,
      plain: guide.plain,
      proNote: guide.proNote,
      aiPrompt,
    };
  }

  // House Inspector
  const hNum = target.houseNumber;
  const sNum = target.signNumber;
  const houseInfo = VEDIC_HOUSE_GUIDE[hNum] || {
    title: `第 ${hNum} 宫`,
    sanskrit: `Bhāva ${hNum}`,
    category: '十二宫',
    karaka: '—',
    plain: '宫位落座与星曜共同定义该人生领域的运作方式。',
    proNote: '结合宫主星状态、照见与 SAV 八分点数综合参断。',
  };
  const signName = SIGN_NAMES[sNum] || `第 ${sNum} 座`;
  const signEn = SIGN_EN_NAMES[sNum];
  const rulerId = VEDIC_SIGN_RULERS[sNum] || '';
  const rulerCn = INDIA_PLANET_CN_NAMES[rulerId] || rulerId;
  const rulerObj = rulerId ? findObjectById(objects, rulerId) : null;
  const rulerSign = resolveSignNumberFromObject(rulerObj);
  const rulerHouse =
    typeof stateById[rulerId]?.house === 'number'
      ? stateById[rulerId].house
      : rulerSign && ascSignNumber >= 1
        ? ((rulerSign - ascSignNumber + 12) % 12) + 1
        : null;

  const occupants = objects
    .filter((obj) => resolveSignNumberFromObject(obj) === sNum)
    .map((obj) => {
      const canon = canonicalPlanetId(String(obj.id || ''));
      return {
        id: String(obj.id || ''),
        cnName: INDIA_PLANET_CN_NAMES[canon] || obj.name || String(obj.id || ''),
        degree: formatIndiaDegree(obj.signlon ?? obj.lon, 'full'),
        color: INDIA_PLANET_COLORS[canon] || 'var(--xy-text)',
      };
    });

  const ashtakavarga = asRecord(jyotish.ashtakavarga);
  const sarvaBySign = asRecordArray(ashtakavarga?.sarvaBySign);
  const savRow = sarvaBySign.find((row) => row.sign === signEn);
  const sarvaMap = asRecord(ashtakavarga?.sarva);
  const sarvaVal = signEn ? sarvaMap?.[signEn] : undefined;
  const savBindu =
    typeof savRow?.bindu === 'number' && Number.isFinite(savRow.bindu)
      ? savRow.bindu
      : typeof sarvaVal === 'number'
        ? sarvaVal
        : null;

  const bhavaBalaObj = asRecord(jyotish.bhavaBala);
  const bhavaStrength = asRecordArray(bhavaBalaObj?.houses).find((item) => item.house === hNum);
  const bhavaBala =
    typeof bhavaStrength?.totalVirupa === 'number' && Number.isFinite(bhavaStrength.totalVirupa)
      ? bhavaStrength.totalVirupa
      : null;

  const aiPrompt = `请结合我的印度占星命盘，详细分析「第 ${hNum} 宫（${houseInfo.title} · ${signName}）」：宫主星为${rulerCn}${
    rulerHouse ? `（飞入第 ${rulerHouse} 宫）` : ''
  }，宫内居星有${occupants.length ? occupants.map((o) => o.cnName).join('、') : '空宫（无驻星）'}${
    savBindu !== null ? `，SAV 八分总分 ${savBindu} 分` : ''
  }，请给出该领域的核心特质、优势机会与大运触发建议。`;

  return {
    kind: 'house',
    houseNumber: hNum,
    signNumber: sNum,
    signName,
    title: houseInfo.title,
    sanskrit: houseInfo.sanskrit,
    category: houseInfo.category,
    karaka: houseInfo.karaka,
    rulerId,
    rulerCn,
    rulerHouse,
    rulerSignName: rulerSign ? SIGN_NAMES[rulerSign] : '',
    occupants,
    savBindu,
    bhavaBala,
    plain: houseInfo.plain,
    proNote: houseInfo.proNote,
    aiPrompt,
  };
}
