import type { Chart } from '../types';
import type { TechniqueSnapshotRecord } from '../ai/techniqueSnapshots';
import { canonicalSourceValue, sourceSignature } from '../ai/sourceIdentity';
import { placeFrom, validPlace } from './liureng/liurenSource';
import { parseCoordinateDegrees } from './coordinateDegrees';
import { buildXiaoLiuRenSnapshotText } from '../ai/original/mantic/xiaoliurenSnapshot';
import { buildFeiGongSnapshotText } from '../ai/original/mantic/feigongSnapshot';
import { buildXiaoChengTuSnapshotText } from '../ai/original/mantic/xiaochengtuSnapshot';
import { MAIN_RING, DAO_RING } from '../ai/original/mantic/xiaoliuren/xiaoliurenConst.js';
import {
  buildXiaoChengTuView,
  klineOpt,
  trigramLines,
  GONG_LIST,
  QIGUA_FA_OPTIONS,
  DEFAULT_INPUT,
} from './xiaochengtu/adapter';
import {
  SMALL_DIVINATION_KEYS,
  smallDivinationSourceKey,
  type SmallDivinationKey,
} from './caseSourceKeys';

export { SMALL_DIVINATION_KEYS, smallDivinationSourceKey };
export type { SmallDivinationKey };

type UnknownRecord = Record<string, unknown>;

const schema = 'small-divination-case-v1';

export interface SmallDivinationWorkspace {
  kind: SmallDivinationKey;
  params: UnknownRecord;
  state: UnknownRecord;
  snapshotText: string;
}

const isRecord = (value: unknown): value is UnknownRecord =>
  Boolean(value) && typeof value === 'object' && !Array.isArray(value);
const same = (a: unknown, b: unknown) => canonicalSourceValue(a) === canonicalSourceValue(b);
const integers = (value: unknown, length: number, min: number, max: number) =>
  Array.isArray(value)
  && value.length === length
  && value.every((n) => typeof n === 'number' && Number.isInteger(n) && n >= min && n <= max);
const clone = <T,>(value: T): T => JSON.parse(JSON.stringify(value));

export function smallDivinationCaseKey(chart: unknown): SmallDivinationKey | null {
  if (!isRecord(chart)) return null;
  const aiSource = isRecord(chart.aiSource) ? chart.aiSource : {};
  const kind = typeof chart.kind === 'string' ? chart.kind : '';
  return chart.recordType === 'case' && aiSource.namespace !== 'quick' && SMALL_DIVINATION_KEYS.includes(kind as SmallDivinationKey)
    ? (kind as SmallDivinationKey)
    : null;
}

function matchesMoment(params: UnknownRecord, momentVal: unknown): boolean {
  if (!isRecord(momentVal) || params.date !== momentVal.date || params.time !== momentVal.time || params.zone !== momentVal.zone) {
    return false;
  }
  for (const axis of ['latitude', 'longitude'] as const) {
    const alias = axis === 'latitude' ? 'lat' : 'lon';
    const a = parseCoordinateDegrees(params[axis] ?? params[alias], axis);
    const b = parseCoordinateDegrees(momentVal[axis] ?? momentVal[alias], axis);
    if (a === undefined || b === undefined || Math.abs(a - b) > 1e-8) return false;
  }
  return true;
}

export function smallDivinationTimeLines(state: UnknownRecord, lunar = false): string[] {
  const m = isRecord(state.moment) ? state.moment : {};
  const lines = [
    `时间:${String(m.date ?? '')} ${String(m.time ?? '')} ${String(m.zone ?? '')}`,
    `地点:${String(m.cityName || '未命名地点')} ${String(m.longitude ?? '')} ${String(m.latitude ?? '')}`,
  ];
  const c = isRecord(state.course) ? state.course : null;
  if (lunar && c?.key === JSON.stringify(m)) {
    lines.push(`农历:${String(c.lunarMonth ?? '')}月${String(c.lunarDay ?? '')}日 · ${String(c.hourZhi ?? '')}时`);
  }
  return lines;
}

function validHex(hex: unknown): boolean {
  if (!isRecord(hex) || typeof hex.name !== 'string' || !hex.name || !integers(hex.lines, 6, 0, 1)) return false;
  const lo = typeof hex.lo === 'string' ? hex.lo : '';
  const up = typeof hex.up === 'string' ? hex.up : '';
  return same(hex.lines, [...(trigramLines(lo) || []), ...(trigramLines(up) || [])]);
}

/** Format the frozen result only. No casting, PRNG or network call is performed. */
function smallDivinationWorkspaceText(workspace: SmallDivinationWorkspace): string {
  const s = workspace.state;
  if (!isRecord(s)) throw Error('保存工作台缺失');

  if (workspace.kind === 'xiaoliuren') {
    const k = s.ke;
    const settings = s.settings;
    const inputs = s.inputs;
    if (
      !isRecord(k) || !isRecord(settings) || !isRecord(inputs)
      || !['main', 'dao'].includes(String(k.school)) || k.school !== settings.school
      || typeof settings.showOneThree !== 'boolean'
      || !integers(k.nums, 3, 1, 100000)
      || !isRecord(k.analysis)
      || !Array.isArray(k.chuan) || k.chuan.length !== 3
      || k.chuan.some((n) => !(k.school === 'dao' ? DAO_RING : MAIN_RING).includes(n))
      || !['time', 'manual'].includes(String(k.numsFrom))
      || !matchesMoment(workspace.params, s.moment)
    ) {
      throw Error('小六壬保存课式不完整');
    }
    const course = isRecord(s.course) ? s.course : null;
    if (
      k.numsFrom === 'time'
      && (k.momentKey !== JSON.stringify(s.moment) || !course || !same(k.nums, [course.lunarMonth, course.lunarDay, course.hourNum]))
    ) {
      throw Error('小六壬占时三数与保存历法不一致');
    }
    return buildXiaoLiuRenSnapshotText(k, String(inputs.askEvent ?? ''), {
      timeLines: smallDivinationTimeLines(s, true),
      showOneThree: settings.showOneThree,
      numsFrom: k.numsFrom as 'time' | 'manual',
    });
  }

  if (workspace.kind === 'feigong') {
    const j = s.ju;
    const f = s.form;
    const tianGan = isRecord(j) && isRecord(j.tianGan) ? j.tianGan : null;
    const baMen = isRecord(j) && isRecord(j.baMen) ? j.baMen : null;
    if (
      !isRecord(j) || !isRecord(f) || !tianGan || !baMen
      || !isRecord(tianGan.gongGan) || !isRecord(tianGan.ganGong) || !Array.isArray(tianGan.zhongGong)
      || !isRecord(baMen.gongMen) || !isRecord(baMen.menGong)
      || !isRecord(j.yuanShen) || !isRecord(j.tianXing)
      || !Array.from('子丑寅卯辰巳午未申酉戌亥').includes(String(j.qiZhi))
      || !matchesMoment(workspace.params, s.moment)
      || s.castMoment !== JSON.stringify(s.moment)
      || !['hour', 'manualZhi', 'manualNum', 'yearZhi'].includes(String(f.qiMode))
      || !['zheng', 'yi'].includes(String(f.koujing))
      || !['male', 'female'].includes(String(f.gender))
      || typeof f.month !== 'number' || !Number.isInteger(f.month) || f.month < 1 || f.month > 12
    ) {
      throw Error('飞宫保存盘面不完整');
    }
    return buildFeiGongSnapshotText(j, {
      askEvent: String(f.ask ?? ''),
      mingAge: Number(f.age) || null,
      mingGender: f.gender as 'male' | 'female',
      liuYueMonth: f.month,
      koujing: f.koujing as 'zheng' | 'yi',
      timeLines: smallDivinationTimeLines(s),
    });
  }

  const q = isRecord(s.qi) ? s.qi : null;
  if (s.moment && !matchesMoment(workspace.params, s.moment)) {
    throw Error('小成图占问时地与保存资料不一致');
  }
  const klineRec = s.kline;
  const yongGong = typeof s.yongGong === 'number' ? s.yongGong : NaN;
  if (
    !q || !validHex(q.ben) || !validHex(q.zhi)
    || !QIGUA_FA_OPTIONS.some((v) => v.value === q.mode)
    || !GONG_LIST.includes(yongGong)
    || !['zheng', 'yiwen'].includes(String(s.koujing))
    || !isRecord(klineRec)
    || !['', '阳', '阴', 'doji'].includes(String(klineRec.body))
    || typeof klineRec.upper !== 'boolean'
    || typeof klineRec.lower !== 'boolean'
  ) {
    throw Error('小成图保存卦象不完整');
  }
  const moving = Array.isArray(q.dongYaos) ? q.dongYaos : [];
  const benLines = (q.ben as { lines: number[] }).lines;
  const zhiLines = (q.zhi as { lines: number[] }).lines;
  if (
    new Set(moving).size !== moving.length
    || moving.some((n) => typeof n !== 'number' || !Number.isInteger(n) || n < 1 || n > 6)
    || (q.mode !== 'stock' && !same(zhiLines, benLines.map((n, i) => (moving.includes(i + 1) ? 1 - n : n))))
  ) {
    throw Error('小成图保存动爻与之卦不一致');
  }
  const kline = {
    body: klineRec.body as '' | '阳' | '阴' | 'doji',
    upper: klineRec.upper,
    lower: klineRec.lower,
  };
  const koujing = s.koujing as 'zheng' | 'yiwen';
  const askEvent = typeof s.askEvent === 'string' ? s.askEvent : '';
  const view = buildXiaoChengTuView({
    qi: q as unknown as Parameters<typeof buildXiaoChengTuView>[0]['qi'],
    yongGong,
    piKoujing: koujing,
    askEvent,
    kline,
  });
  if (!view?.pan) throw Error('小成图保存盘面不可用');
  return buildXiaoChengTuSnapshotText(view.pan, q, {
    yongGong: view.yongGong,
    piKoujing: koujing,
    askEvent,
    kline: klineOpt(kline),
    timeLines: s.moment ? smallDivinationTimeLines(s) : [],
  });
}

/** Metadata is tied to the exact visible workspace, including the frozen result. */
export function smallDivinationSnapshotMeta(chart: unknown, state: UnknownRecord, text: string): Record<string, unknown> {
  const c = isRecord(chart) ? chart : {};
  const momentObj = isRecord(state.moment) ? state.moment : null;
  const momentDate = typeof momentObj?.date === 'string' ? momentObj.date : '';
  const params: UnknownRecord = {
    ...(isRecord(c.params) ? c.params : {}),
    ...(momentObj || {}),
    ...(c.kind === 'xiaochengtu' && momentObj ? { ad: momentDate.startsWith('-') ? -1 : 1 } : {}),
  };
  const workspace: SmallDivinationWorkspace = {
    kind: c.kind as SmallDivinationKey,
    params,
    state: clone(state),
    snapshotText: text.trim(),
  };
  return {
    sourceSignature: sourceSignature(chart),
    smallDivinationSourceKey: smallDivinationSourceKey(c),
    smallDivinationWorkspace: workspace,
  };
}

export function readSmallDivinationWorkspace(chart: unknown): SmallDivinationWorkspace | null {
  try {
    if (!isRecord(chart)) return null;
    const kind = typeof chart.kind === 'string' ? chart.kind : '';
    const params = isRecord(chart.params) ? chart.params : {};
    if (!SMALL_DIVINATION_KEYS.includes(kind as SmallDivinationKey) || !validPlace(placeFrom(params))) return null;
    const result = isRecord(chart.result) ? chart.result : {};
    let w = result.workspace as SmallDivinationWorkspace | undefined;
    if (result.schema !== schema) {
      const o = isRecord(result.options) ? result.options : {};
      const q = isRecord(result.qi) ? result.qi : null;
      if (kind !== 'xiaochengtu' || !q) return null;
      const ben = isRecord(q.ben) ? q.ben : {};
      const state: UnknownRecord = {
        fa: q.mode,
        input: {
          ...DEFAULT_INPUT,
          up: ben.up,
          lo: ben.lo,
          dongYaos: q.dongYaos || [],
          counts: q.counts || DEFAULT_INPUT.counts,
        },
        qi: q,
        yongGong: Number(o.yongGong) || 1,
        koujing: o.piKoujing === 'yiwen' ? 'yiwen' : 'zheng',
        kline: o.kline || { body: '', upper: false, lower: false },
        askEvent: result.askEvent || '',
        tabKey: 'tuidao',
      };
      w = { kind: kind as SmallDivinationKey, params, state, snapshotText: '' };
      w.snapshotText = smallDivinationWorkspaceText(w);
    }
    if (
      !w || w.kind !== kind || !same(w.params, params)
      || typeof w.snapshotText !== 'string' || !w.snapshotText.trim() || w.snapshotText.length > 512_000
      || smallDivinationWorkspaceText(w).trim() !== w.snapshotText.trim()
    ) return null;
    return w;
  } catch { return null; }
}

export function smallDivinationCaseForArchive(chart: Chart, record: TechniqueSnapshotRecord | null): Chart {
  if (
    !record || record.module !== chart.kind || record.invalidated
    || record.meta?.sourceSignature !== sourceSignature(chart)
    || record.meta?.smallDivinationSourceKey !== smallDivinationSourceKey(chart)
  ) {
    throw Error('当前术数尚未成盘，请等待完整判读后保存。');
  }
  const workspace = record.meta.smallDivinationWorkspace as SmallDivinationWorkspace | undefined;
  const saved = { ...chart, recordType: 'case', params: workspace?.params, result: { schema, workspace } } as unknown as Chart;
  if (!readSmallDivinationWorkspace(saved) || workspace?.snapshotText.trim() !== record.content.trim()) {
    throw Error('保存盘面或判读与当前工作台不一致，请重新起盘。');
  }
  return clone(saved);
}

export function buildSavedSmallDivinationContext(chart: unknown, key: SmallDivinationKey) {
  const workspace = smallDivinationCaseKey(chart) === key ? readSmallDivinationWorkspace(chart) : null;
  return workspace
    ? { status: 'ready' as const, content: workspace.snapshotText.trim() }
    : { status: 'missing' as const, content: '未提供：保存工作台缺失或与盘面不一致' };
}
