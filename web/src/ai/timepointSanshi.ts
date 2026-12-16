import { defaultAfter23NewDay, defaultLateZiHourUseNextDay } from '../platform/yizhangjing/dayBoundary.js';
import { buildLiurenWorkbenchPan } from '../platform/liureng/workbench';
import { liurenSnapshotText } from '../renderers/liuren/liurenSource';
import { calculateChartNative } from '../platform/tauriBridge';
import { sourceParams } from './pairComputation';
import { assertTimepointActive as cancelled, buildTimepointTaiyiContext, calculateTimepointQimenCase, requireTimepointPlace, timepointMissing, timepointOrigin, type CaseTechniqueOutcome as Outcome } from './caseTechniqueComputation';

type DataRecord = Record<string, unknown>;
const asRec = (value: unknown): DataRecord => value && typeof value === 'object' && !Array.isArray(value) ? (value as DataRecord) : {};

function usableCastChart(chart: unknown): boolean {
  const c = asRec(chart);
  return Boolean(
    chart &&
    Array.isArray(c.objects) &&
    c.objects.some((body: unknown) => {
      const b = asRec(body);
      return b.id === 'Sun' && typeof b.sign === 'string' && b.sign;
    }) &&
    typeof c.isDiurnal === 'boolean',
  );
}

function cleanSanshiOptions(raw: unknown): DataRecord {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const { taiyiSchool_shijiCoord: _flat, shijiCoord: _direct, taiyiSchool, ...rest } = raw as DataRecord;
  if (taiyiSchool && typeof taiyiSchool === 'object' && !Array.isArray(taiyiSchool)) {
    const { shijiCoord: _nested, ...fiveAxes } = taiyiSchool as DataRecord;
    return { ...rest, taiyiSchool: fiveAxes };
  }
  return rest;
}

/** Reference regeneration moves selected sections to the three-style namespace. */
function flattenInto(title: string, text: string, picked: string[], prefix: string, parse: (value: string) => Record<string, string[]>): string[] {
  const trimmed = text.trim();
  if (!trimmed) return [];
  const map = parse(trimmed);
  const lines = trimmed.split('\n');
  if (!Object.keys(map).length) return [`[${title}]`, ...lines, ''];
  const body: string[] = [];
  for (const line of lines) {
    if (/^\[.+\]$/.test(line.trim())) break;
    body.push(line);
  }
  for (const [name, content] of Object.entries(map)) {
    if (!picked.includes(name)) body.push(`■ ${name}`, ...content);
  }
  while (body[0] === '') body.shift();
  const output = [`[${title}]`, ...body, ''];
  for (const name of picked) {
    if (map[name]?.length) output.push(`[${prefix}${name}]`, ...map[name], '');
  }
  return output;
}

/** A temporary three-style cast uses the reference's default options and one event source. */
export async function buildTimepointSanshiContext(chart: unknown, signal?: AbortSignal): Promise<Outcome> {
  try {
    const chartRec = asRec(chart);
    const chartParams = asRec(chartRec.params);
    const place = requireTimepointPlace(chartRec, signal);
    // The present Qimen and Taiyi timepoint paths use this convention. Do not
    // combine them into a three-style result under a different global rule.
    if (!defaultAfter23NewDay() || !defaultLateZiHourUseNextDay()) throw Error('三式即时起课暂不支持当前日界或晚子时设置');
    const cleanOpts = cleanSanshiOptions(chartParams.options);
    const lrExtraOpts: Record<string, unknown> = {};
    if (cleanOpts.guireng !== undefined && cleanOpts.guirengType === undefined) lrExtraOpts.guirengType = cleanOpts.guireng;
    for (const key of ['guirengType', 'yueMode', 'yueJiangMethod', 'fenZhouYe', 'seHaiMethod', 'seHaiBoundary', 'shiRuKe', 'yearShenShaSort', 'yinyangSystem', 'tuWangShuai']) {
      if (cleanOpts[key] !== undefined) lrExtraOpts[key] = cleanOpts[key];
    }
    const params = { date: place.date, time: place.time, zone: place.zone, latitude: place.latitude,
      longitude: place.longitude, gender: chartParams.gender,
      options: { ...lrExtraOpts, liurengBirth: '', castMethod: 'zheng', zhangshengElem: '土', timeAlg: 0,
        after23NewDay: true, lateZiHourUseNextDay: true } };
    const liurengChart = { ...chartRec, kind: 'liureng-gods', params, result: {} };
    const [{ calculateLiurengCase }, sections, core, sihua, { buildSanShiZiweiSihuaSnapshotLines }] = await Promise.all([
      import('./savedLiurengContext'), import('../platform/sanshi/sanshiSnapshotSections.js'),
      import('../platform/sanshi/sanshiUnitedCore.js'), import('../platform/sanshi/ziweiSihua'),
      import('../platform/sanshi/sanShiZiWeiSihuaSlice.js'),
    ]);
    cancelled(signal);
    const ziweiGender = sihua.sanshiZiweiGender(params.gender);
    const [liureng, qimen, taiyi, ziweiLines, outerChart] = await Promise.all([
      calculateLiurengCase(liurengChart, signal),
      calculateTimepointQimenCase(chart, signal).catch(error => { throw Error(`奇门：${error instanceof Error ? error.message : String(error)}`); }),
      buildTimepointTaiyiContext(chart, signal),
      sihua.requestSanshiZiweiChart({ date: place.date, time: place.time, zone: place.zone,
        latitude: place.latitude != null ? Number(place.latitude) : undefined,
        longitude: place.longitude != null ? Number(place.longitude) : undefined,
        gender: ziweiGender, timeAlg: params.options.timeAlg,
        after23NewDay: params.options.after23NewDay, lateZiHourUseNextDay: params.options.lateZiHourUseNextDay,
      }).then(chart => {
        const ziwei = sihua.initialSanshiSihua(chart, ziweiGender);
        return ziwei ? buildSanShiZiweiSihuaSnapshotLines(ziwei.chart, ziwei.daxianIdx, ziwei.liunianIdx) : [];
      }).catch(() => []),
      Promise.resolve().then(() => calculateChartNative<{ result?: { chart?: unknown } }>({
        kind: 'astrology', name: '三式起课星盘', fullAstrology: true, params: sourceParams(asRec(chart), 'astrology'),
      })).then(response => response?.result?.chart ?? null).catch(() => null),
    ]);
    cancelled(signal);
    if (taiyi.status !== 'ready') throw Error(`太乙：${taiyi.content}`);
    const shareOuter = usableCastChart(outerChart);
    const calLiureng = asRec(liureng.calendar?.result).liureng;
    const effectiveCourse = shareOuter && calLiureng
      ? buildLiurenWorkbenchPan(calLiureng, outerChart, liureng.options, { date: liureng.place.date }, null, '')
      : liureng.course;
    const gender = chartParams.gender === 'female' ? 0 : chartParams.gender === 'male' ? 1 : -1;
    const full = liurenSnapshotText(effectiveCourse, liureng.place, liureng.options, gender);
    if (!full?.includes('[四课]') || !full.includes('[三传]') || /\[(?:四课|三传)\]\s*无(?:\n|$)/.test(full))
      throw Error('六壬未返回完整四课三传');
    const transmission = sections.parseSnapshotSections(full)['三传']?.join('\n') || '';
    if (!effectiveCourse.sanChuan.cuang.every((value: string, index: number) =>
      transmission.includes(`| ${['初传', '中传', '末传'][index]} | ${value} |`)))
      throw Error('六壬快照与同课三传不一致');
    const outerCoord = cleanOpts.outerCoord === 'equatorial' ? 'equatorial' : 'ecliptic';
    const outerData = core.buildOuterData(outerChart, outerCoord, cleanOpts.ascRaMode ?? 'improved');
    const lrBase = shareOuter ? outerChart : asRec(liureng.astro?.result).chart;
    const lrRawNongli = asRec(calLiureng).nongli;
    const yearMatch = /^(-?\d{1,6})/.exec(place.date);
    const sanshiLrOpts = {
      ...cleanOpts,
      ...(yearMatch ? { solarYear: Number(yearMatch[1]) } : {}),
      guireng: liureng.options.guirengType,
      yueJiangMethod: liureng.options.yueMode,
      fenZhouYe: liureng.options.fenZhouYe,
      seHaiMethod: liureng.options.seHaiMethod,
      seHaiBoundary: liureng.options.seHaiBoundary,
      shiRuKe: liureng.options.shiRuKe,
      yearShenShaSort: liureng.options.yearShenShaSort,
      yinyangSystem: liureng.options.yinyangSystem,
      tuWangShuai: liureng.options.tuWangShuai,
    };
    const lrCastOverride = lrBase && lrRawNongli
      ? core.buildSanshiLiuRengCastOverride({ ...lrBase, nongli: lrRawNongli }, sanshiLrOpts)
      : effectiveCourse.castOverride;
    const palaceLrLayout = lrBase && lrRawNongli
      ? (core.buildLiuRengLayout({ ...lrBase, nongli: core.buildLrNongli(lrRawNongli, qimen.pan) }, liureng.options.guirengType, lrCastOverride) || effectiveCourse.layout)
      : effectiveCourse.layout;
    const palaceSections: { title: string; body: string[] }[] = core.buildSanshiPalaceSections({
      dunjia: qimen.pan, lrLayout: palaceLrLayout, outerData,
    });
    const lines = [
      ...flattenInto('大六壬', full, sections.SANSHI_LIURENG_DUANGUA_SECTIONS, '', sections.parseSnapshotSections),
      ...flattenInto('奇门遁甲', qimen.content, sections.SANSHI_QIMEN_EXTRA_SECTIONS, '奇门', sections.parseSnapshotSections),
      ...flattenInto('太乙', taiyi.content, sections.SANSHI_TAIYI_SECTION_TITLES, '太乙', sections.parseSnapshotSections),
      ...palaceSections.flatMap(section => [`[${section.title}]`, ...section.body, '']),
      ...(ziweiLines.length ? ['[紫微四化]', ...ziweiLines] : []),
    ];
    const text = lines.join('\n').replace(/\n{3,}/g, '\n\n').trim();
    if (!text || /\bundefined\b|\bNaN\b/.test(text)) throw Error('三式快照不完整');
    cancelled(signal);
    return { status: 'ready', content: text, sourceNote: `${timepointOrigin(chart)}（三式默认口径；23 时换日、晚子时次日干）` };
  } catch (error) {
    return timepointMissing(error);
  }
}
