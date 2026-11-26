import { defaultAfter23NewDay, defaultLateZiHourUseNextDay } from '../platform/yizhangjing/dayBoundary.js';
import { liurenSnapshotText, placeFrom, validPlace } from '../renderers/liureng/liurenSource';
import { calculateChartNative } from '../platform/tauriBridge';
import { sourceParams } from './pairComputation';
import { calculateTimepointQimenCase, buildTimepointTaiyiContext } from './caseTechniqueComputation';

import type { CaseTechniqueOutcome as Outcome } from './caseTechniqueComputation';
const cancelled = (signal?: AbortSignal) => { if (signal?.aborted) throw Error('计算已取消'); };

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
export async function buildTimepointSanshiContext(chart: any, signal?: AbortSignal): Promise<Outcome> {
  try {
    cancelled(signal);
    const place = chart?.params && placeFrom(chart.params);
    if (chart?.recordType !== 'case' || !place || !validPlace(place)) throw Error('缺少有效的起课时间、时区或地点');
    // The present Qimen and Taiyi timepoint paths use this convention. Do not
    // combine them into a three-style result under a different global rule.
    if (!defaultAfter23NewDay() || !defaultLateZiHourUseNextDay()) throw Error('三式即时起课暂不支持当前日界或晚子时设置');
    const params = { date: place.date, time: place.time, zone: place.zone, latitude: place.latitude,
      longitude: place.longitude, gender: chart.params.gender,
      options: { liurengBirth: '', castMethod: 'zheng', zhangshengElem: '土', timeAlg: 0,
        after23NewDay: true, lateZiHourUseNextDay: true } };
    const liurengChart = { ...chart, kind: 'liureng-gods', params, result: {} };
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
      sihua.requestSanshiZiweiChart({ date: place.date, time: place.time, zone: place.zone, latitude: place.latitude,
        longitude: place.longitude, gender: ziweiGender, timeAlg: params.options.timeAlg,
        after23NewDay: params.options.after23NewDay, lateZiHourUseNextDay: params.options.lateZiHourUseNextDay,
      }).then(chart => {
        const ziwei = sihua.initialSanshiSihua(chart, ziweiGender);
        return ziwei ? buildSanShiZiweiSihuaSnapshotLines(ziwei.chart, ziwei.daxianIdx, ziwei.liunianIdx) : [];
      }).catch(() => []),
      // The outer ring uses the record's Western chart. The internal 六壬
      // calendar's star request defaults to whole sign and has a separate role.
      Promise.resolve().then(() => calculateChartNative({
        kind: 'astrology', name: '三式起课星盘', fullAstrology: true, params: sourceParams(chart, 'astrology'),
      })).then(response => response?.result?.chart ?? null).catch(() => null),
    ]);
    cancelled(signal);
    if (taiyi.status !== 'ready') throw Error(`太乙：${taiyi.content}`);
    const gender = chart.params.gender === 'female' ? 0 : chart.params.gender === 'male' ? 1 : -1;
    const full = liurenSnapshotText(liureng.course, liureng.place, liureng.options, gender);
    if (!full?.includes('[四课]') || !full.includes('[三传]') || /\[(?:四课|三传)\]\s*无(?:\n|$)/.test(full))
      throw Error('六壬未返回完整四课三传');
    const transmission = sections.parseSnapshotSections(full)['三传']?.join('\n') || '';
    if (!liureng.course.sanChuan.cuang.every((value: string, index: number) =>
      transmission.includes(`| ${['初传', '中传', '末传'][index]} | ${value} |`)))
      throw Error('六壬快照与同课三传不一致');
    const outerCoord = chart.params.options?.outerCoord === 'equatorial' ? 'equatorial' : 'ecliptic';
    const outerData = core.buildOuterData(outerChart, outerCoord, chart.params.options?.ascRaMode ?? 'improved');
    const palaceSections: { title: string; body: string[] }[] = core.buildSanshiPalaceSections({
      dunjia: qimen.pan, lrLayout: liureng.course.layout, outerData,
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
    const origin = chart?.aiSource?.namespace === 'quick' ? '即时起课' : '按事盘时间补算';
    return { status: 'ready', content: text, sourceNote: `${origin}（三式默认口径；23 时换日、晚子时次日干）` };
  } catch (error) {
    return { status: 'missing', content: `未提供：${error instanceof Error ? error.message : String(error)}` };
  }
}
