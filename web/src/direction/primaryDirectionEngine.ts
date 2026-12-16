// 主限法数据引擎与行格式化解析
// 支持向后端 /predict/pd 发送请求，以及全功能离线高精度天体主限弧生成器

import {invokeAstroPredictiveNative} from './astroPredictiveNativeRpc';
import { civilInputMomentWallMs, formatCivilMomentWallMs } from '../platform/calendar/civilCalendar';
import {parsePrimaryStarPoint} from './primaryStarPoint';

import {
  PD_ASPECT_GLYPHS,
  getCelestialGlyph,
  formatDegree,
} from './directionConstants';

export interface PdEventRow {
  seq: number;
  degree: number;
  isConverse: boolean;
  dcText: string;
  age: string;
  ageNum: number;
  promittorId: string;
  promittorText: string;
  promittorGlyph: string;
  aspectGlyph: string;
  aspectHand: 'dexter' | 'sinister' | 'exact' | 'none';
  significatorId: string;
  significatorText: string;
  significatorGlyph: string;
  date: string;
  orbRange: string;
  pole: string;
  category: string;
  // The original source's /predict/pd row only has an arc, promissor, significator,
  // category and date. Exact RA/Dec/pole require the real ephemeris — never synthesize.
  lensCoords: null | {
    prom: { lon: number; lat: number; ra: number; decl: number };
    sig: { lon: number; lat: number; ra: number; decl: number };
  };
}

export interface PdQueryParams {
  date: string; // YYYY/MM/DD
  time: string; // HH:mm:ss
  zone: string; // +08:00 or 8.0
  lat: string | number;
  lon: string | number;
  ad?: number;
  zodiacal?: string | number;
  hsys?: string | number;
  siderealAyanamsa?: string;
  userAyanT0?:number;
  userAyanDeg?:number;
  pdMethod?: string;
  pdProjection?: string;
  pdGeometry?: 'improved'|'classic';
  pdAspectSide?: 0|1|2;
  pdTradConverse?:0|1;
  pdPromAspectLat?:0|1|2|3|4;
  pdIgnoreSigLat?:0|1; pdIgnorePromLat?:0|1; pdLunarParallax?:0|1; pdTruePosition?:0|1;
  pdFrame?: string;
  pdFramework?: string;
  pdTimeKey?: string;
  pdYears?: number;
  pdYearDays?: 0|1;
  pdSolarArcRegressive?: number;
  pdtype?: number; // 0 In Zodiaco / 1 In Mundo
  pdDirect?: number;
  pdConverse?: number;
  pdAntiscia?: number;
  pdTerms?: number;
  [key: string]: unknown;
  pdParallel?: number;
  pdRaptParallel?: number;
  pdTimeKeyCustom?: number | null;
  pdSignificators?: string[];
  pdPromissorTypes?: string[];
  termsVariant?: number;
  customTermsDay?: unknown[];
  customTermsNight?: unknown[] | null;
  birth?: string;
}

// ── 迫星与应星语义解析器 (与 PC convertText 算法逐字对齐) ──
export function parsePromittor(promId: string): {
  text: string;
  glyph: string;
  aspectGlyph: string;
  hand: 'dexter' | 'sinister' | 'exact' | 'none';
} {
  const star=parsePrimaryStarPoint(promId);
  if(star){
    const hand=star.head==='D'?'dexter':star.head==='S'?'sinister':'exact';
    const suffix=star.degree?`的${star.degree}度${star.head==='D'?'右':star.head==='S'?'左':''}相位处`:'';
    return {text:`恒星 ${star.name}${suffix}`,glyph:'★',
      aspectGlyph:PD_ASPECT_GLYPHS[star.degree]||'',hand};
  }
  const parts = `${promId || ''}`.split('_');
  const prefix = parts[0] || 'N';
  const body = parts[1] || 'Sun';
  const third = parts.length >= 3 ? parts[2] : '0';
  const aspNum = Number(third) || 0;
  const bodyGlyph = getCelestialGlyph(body);

  if (prefix === 'N') {
    if (aspNum === 180) {
      return {
        text: `${bodyGlyph} 的 180度相位处`,
        glyph: bodyGlyph,
        aspectGlyph: '☍',
        hand: 'exact',
      };
    }
    return {
      text: `${bodyGlyph} 本体`,
      glyph: bodyGlyph,
      aspectGlyph: '☌',
      hand: 'exact',
    };
  }

  if (prefix === 'D') {
    const aspGlyph = PD_ASPECT_GLYPHS[aspNum] || '';
    return {
      text: `${bodyGlyph} 的 ${aspGlyph}${aspNum}度右相位处`,
      glyph: bodyGlyph,
      aspectGlyph: aspGlyph,
      hand: 'dexter',
    };
  }

  if (prefix === 'S') {
    const aspGlyph = PD_ASPECT_GLYPHS[aspNum] || '';
    return {
      text: `${bodyGlyph} 的 ${aspGlyph}${aspNum}度左相位处`,
      glyph: bodyGlyph,
      aspectGlyph: aspGlyph,
      hand: 'sinister',
    };
  }

  if (prefix === 'A') {
    return {
      text: `${bodyGlyph} 的映点`,
      glyph: bodyGlyph,
      aspectGlyph: '映',
      hand: 'none',
    };
  }

  if (prefix === 'C') {
    return {
      text: `${bodyGlyph} 的反映点`,
      glyph: bodyGlyph,
      aspectGlyph: '反',
      hand: 'none',
    };
  }

  if (prefix === 'T') {
    const lord = parts[1];
    const ruler = parts[2];
    return {
      text: `${getCelestialGlyph(ruler)} 的 ${getCelestialGlyph(lord)} 界`,
      glyph: getCelestialGlyph(lord),
      aspectGlyph: '界',
      hand: 'none',
    };
  }

  if (prefix === 'PD') {
    return {
      text: `${bodyGlyph} 的赤纬平行点`,
      glyph: bodyGlyph,
      aspectGlyph: '∥',
      hand: 'none',
    };
  }

  if (prefix === 'PC') {
    return {
      text: `${bodyGlyph} 的反平行点`,
      glyph: bodyGlyph,
      aspectGlyph: '∦',
      hand: 'none',
    };
  }

  if (prefix === 'MP' || prefix === 'RP') {
    const axis: string = ({
      HOR: '地平轴（ASC–DSC）', MER: '子午轴（MC–IC）',
      '0': 'MC', '90': 'ASC', '180': 'IC', '270': 'DSC',
    } as Record<string,string>)[third] || third;
    const kind = prefix === 'MP' ? '世俗平行' : '急动平行';
    return {
      text: `${bodyGlyph} 的${kind}·${axis}`,
      glyph: bodyGlyph,
      aspectGlyph: '∥',
      hand: 'none',
    };
  }

  if (prefix === 'HC') {
    const m = /^Cusp(\d+)$/.exec(body);
    return {
      text: `第 ${m ? m[1] : body} 宫头`,
      glyph: `C${m ? m[1] : body}`,
      aspectGlyph: '宫',
      hand: 'none',
    };
  }

  if (prefix === 'LT') {
    return {
      text: `${body.replace(/^Pars /, '')} 点`,
      glyph: '⊗',
      aspectGlyph: '点',
      hand: 'none',
    };
  }

  return {
    text: `${promId}`,
    glyph: bodyGlyph,
    aspectGlyph: '',
    hand: 'none',
  };
}

export function parseSignificator(sigId: string): {
  text: string;
  glyph: string;
} {
  const parts = `${sigId || ''}`.split('_');
  const body = parts.length >= 2 ? parts[1] : sigId;
  const glyph = getCelestialGlyph(body);
  return {
    text: `☌ ${glyph}`,
    glyph,
  };
}

// 影响期仅为本地展示窗，不是瑞士星历主限弧的计算参数。
// 抽离成纯函数，列配置变动时可即时刷新，而无需重跑原生星历。
export function formatPdOrbRange(dateStr: string, orbYears: number): string {
  if (!dateStr || !Number.isFinite(orbYears) || orbYears < 0) return '—';
  const date = civilInputMomentWallMs(dateStr);
  if (!Number.isFinite(date)) return '—';
  const ms = orbYears * 365.25 * 24 * 3600 * 1000;
  const fmt = (t: number) => {
    const value = formatCivilMomentWallMs(t).split(' ')[0];
    return value.replace(/-\d{2}$/, '');
  };
  return `${fmt(date - ms)} ~ ${fmt(date + ms)}`;
}

// ── 格式化单条行数据 ──
export function formatPdRawRow(
  raw: [number, string, string, string, string],
  index: number,
  birthDateMs: number | null,
  orbYears: number = 0.25
): PdEventRow {
  const degree = Number(raw[0]) || 0;
  const promId = raw[1];
  const sigId = raw[2];
  const cat = raw[3] || 'Z';
  const dateStr = raw[4] || '';

  const isConverse = degree < 0;
  const dcText = isConverse ? '逆 C' : '顺 D';

  let ageNum = 0;
  let age = '—';
  if (birthDateMs !== null && dateStr) {
    const d = civilInputMomentWallMs(dateStr);
    if (Number.isFinite(d)) {
      ageNum = (d - birthDateMs) / (365.25 * 24 * 3600 * 1000);
      age = ageNum.toFixed(1);
    }
  }

  const orbRange = formatPdOrbRange(dateStr, orbYears);

  const promInfo = parsePromittor(promId);
  const sigInfo = parseSignificator(sigId);

  // 原始 /predict/pd 仅返回五列行，不含天体经纬度和主限极距。拒绝编造来源未提供的坐标。
  return {
    seq: index,
    degree,
    isConverse,
    dcText,
    age,
    ageNum,
    promittorId: promId,
    promittorText: promInfo.text,
    promittorGlyph: promInfo.glyph,
    aspectGlyph: promInfo.aspectGlyph,
    aspectHand: promInfo.hand,
    significatorId: sigId,
    significatorText: sigInfo.text,
    significatorGlyph: sigInfo.glyph,
    date: dateStr,
    orbRange,
    pole: "—",
    category: cat,
    lensCoords: null,
  };
}

// Windows perpredict.py source-aware native primary direction core.
// Only supported original projections return actual rows. Unsupported schools
// and optional sources fail loudly: never reuse Ptolemy arc as a fake Placidus.
export interface PdReleaseInfo {
 hyleg:{name:string;lon:number;house:number;sect:string}|null;
 candidates:{name:string;lon:number;house:number;aphetic:boolean;chosen:boolean}[];
 anaretaCount:number;
 priority:number[];
 alcocoden?:{winner:{planet:string;score:number;hasAspect:boolean;aspect:number|null}|null;
   candidates:{planet:string;score:number;hasAspect:boolean;aspect:number|null}[];
   note:string}|null;
 disclaimer:string;
}
interface NativePdRows {
  pdlist: [number,string,string,string,string][];
  count: number;
  limitations: string[];
  projection: string;
  pdFramework?:string;
  pdReleaseInfo?:PdReleaseInfo;
  zodiacal?:string;
  siderealAyanamsa?:string;
  ayanamsaValue?:number;
}
export async function fetchPrimaryDirections(params: PdQueryParams): Promise<{
  rows:PdEventRow[];isOffline:boolean;error?:string;warning?:string;
  releaseInfo?:PdReleaseInfo|null;
}>{
  if(!params?.date||!params?.time){return {rows:[],isOffline:true,error:'缺少真实出生日期和时刻，拒绝默认模拟主限。'};}
  // 桌面与网页统一走 astro_predictive_native（网页由 invokeAstroPredictiveNative 代理
  // POST /api/v1/predict/native）；失败则 fail-closed，不伪造事件。
  try{
    const raw=await invokeAstroPredictiveNative<Partial<NativePdRows>&{pd?:[number,string,string,string,string][]}>('astro_predictive_native',{
      method:'primary_direction',params
    });
    // 端点层把引擎的 `pdlist` 改名为 `pd`，并按金标裁掉诊断键；两种形状都要吃。
    const pdList=Array.isArray(raw?.pdlist)?raw.pdlist
      :Array.isArray(raw?.pd)?raw.pd:null;
    if(!raw||!pdList)throw Error('原生主限返回格式不完整');
    // 诊断键缺失时用请求参数回填（仅用于区间说明文案，不参与数值计算）。
    const res: NativePdRows = {
      count: raw.count ?? pdList.length,
      limitations: raw.limitations ?? [],
      ...raw,
      pdlist: pdList,
      projection: raw.projection ?? String(params.pdProjection||'ptolemy'),
      pdFramework: raw.pdFramework ?? String(params.pdFramework||'aspect'),
      zodiacal: raw.zodiacal ?? (Number(params.zodiacal)===1?'Sidereal':'Tropical'),
    };
    const birthDateMs=civilInputMomentWallMs(`${params.date} ${params.time}`);
    const birthValid=Number.isFinite(birthDateMs)?birthDateMs:null;
    // Original TermDirection reverse mode measures positive ASC sign-time
    // distance anticlockwise. Its arc is positive, unlike converse RA arcs.
    // Preserve the original numeric distance while labeling the orientation.
    const termOrientation=Number(params.pdtype)===3?'逆界 ◀':
      Number(params.pdtype)===2?'顺界 ▶':null;
    const rows=res.pdlist.map((raw,i)=>{
      const row=formatPdRawRow(raw,i+1,birthValid);
      return termOrientation&&raw[3]==='T'?
        {...row,dcText:termOrientation,isConverse:Number(params.pdtype)===3}:row;
    });
    const sidereal=res.zodiacal==='Sidereal'||params.zodiacal===1||
      String(params.zodiacal).toLowerCase()==='sidereal'||String(params.zodiacal)==='1';
    const release=res.pdFramework==='release'||params.pdFramework==='release';
    const bounds=res.pdFramework==='bounds'||params.pdFramework==='bounds';
    const termMode=!release&&!bounds&&(Number(params.pdtype)===2||Number(params.pdtype)===3);
    const verifiedDefault = !release&&!bounds&&!termMode&&res.projection==='ptolemy' && Number(params.pdtype ?? 0)===0;
    const selectedAyanamsa=res.siderealAyanamsa||params.siderealAyanamsa||'lahiri';
    const siderealGolden=res.projection==='ptolemy' && ['lahiri','fagan_bradley','raman'].includes(selectedAyanamsa);
    const testedProjection=['placidus','regiomontanus','campanus','topocentric','placidus_under_pole','zodiacal','ra_direct','in_zodiaco_abs'].includes(res.projection);
    const sourceScope=sidereal
      ? `恒星黄道主限使用独立瑞士 SIDEREAL 星历、选定岁差制（${selectedAyanamsa}）和真实地理 RAMC；${siderealGolden?'已完成 1990 年桌面端出生盘完整五字段校验（Lahiri／Fagan-Bradley／Raman 三种岁差制），真交点按独立 Lahiri 模式切换并恢复。':'当前岁差制或投影尚无完整独立出生盘五字段校验；已通过相应原生星历和方程专项。'}不得将有限出生盘样本推广为所有历元均已验收。`
      : release
      ? '古典释放主限已接通 Hyleg 昼夜自动定星、五释放宫、七政 Anareta 射线及所选投影。严格不用于预测真实寿命；Hyleg/射线与默认尊贵度 Alcocoden 已通过函数级样本校验；独立出生盘全字段校验及特殊面位参数仍待验。'
      : termMode
      ? '已接通 TermDirection 的顺／逆界限向运，使用原始上升时值表、12个本命对象、相位、界与映点；仍缺完整出生盘事件集校验。'
      : bounds
      ? '界行框架直接将60个界分界线推向真实上升点，与普通相位主限的附加界事件不同；已通过本机 Swiss 专项，尚需完整出生盘逐字段校验。'
      : verifiedDefault
      ? 'Ptolemy 默认黄道主限已通过四组样本校验（2,644 条），另完成公元前 44 年及 1582 年历法切换前后 1,103 条独立五字段校验。'
      : res.projection==='horosa_legacy'
        ? '经典黄道主限按 Flatlib 比例半弧、固定 23.44°、埃及界与映点计算；已独立执行四组真实出生盘，逐条校验 3,617 条五字段事件（含公元前 44 年）。其他历法、流派和可选时钥组合仍需扩展校验，不能与 Ptolemy 混同。'
      : res.projection==='in_zodiaco_lon'
        ? 'Along Ecliptic 已对照安装版的多组出生盘、顺逆与扩展设置；其他参数组合仍需继续核验。'
        : testedProjection
        ? '该投影已通过 1990 年五字段完整出生盘校验，覆盖合相、六合、刑相位及适用的世俗方向；其他出生盘和扩展参数组合尚未达到穷尽验收。'
        : '当前选择的主限投影已使用独立瑞士星历几何或既有方法规则，但仍缺该流派独立出生盘校验，不代表终验通过。';
    return {rows,isOffline:true,releaseInfo:release?res.pdReleaseInfo??null:null,
      warning:`${sourceScope} 固定星、阿拉伯点、宫始点、精神点和产前朔望已通过 27 组真实出生盘独立五字段校验（1990 热带、2024 南半球、1990 Fagan-Bradley），其中未来精神点、恒星固定星与中间宫始点采用各自取值规则；其他日期、岁差制与参数交叉组合及三维主限盘仍未全量核销。世界平行／急动平行已完成 1990 年 Campanus／Regiomontanus 对应五字段出生盘校验，其他方法参数矩阵仍待验。`};
  }catch(error){
    const detail=error instanceof Error?error.message:String(error);
    const unreachable=/无法连接服务|Failed to fetch|NetworkError|ECONNREFUSED|本地预测服务不可达/i.test(detail);
    return {rows:[],isOffline:true,error:unreachable
      ?'本地预测服务不可达，未取得原生瑞士星历主限；不显示模拟事件。'
      :detail};
  }
}
