import { ANALYSIS_CASE_TECHNIQUES, ANALYSIS_CHART_TECHNIQUES, TIMEPOINT_COMPUTABLE_TECHNIQUES,
  originalTechniqueLabel } from '../ai/originalTechniqueRegistry';
import { ORIGINAL_COVERED_BY_CORE } from '../aiTechniqueContext';
import { buildSingleTechniqueContext } from '../ai/pairContext';
import { buildQuickMountSource } from '../ai/quickMount';
import { throwIfAborted } from '../platform/abort';
import { parseExportSectionTitle } from '../platform/aiExportReference/aiExportDocModel.js';
import { castElectionMoment } from './election';
import { castHoraryMoment } from './horary';
import { normalizeHeadlessSource, objectRecord, toolFailure } from './source';
import type { HeadlessWebContext } from './types';

const natal = new Set(ANALYSIS_CHART_TECHNIQUES);
const events = new Set(ANALYSIS_CASE_TECHNIQUES);
const clockCasts = new Set(TIMEPOINT_COMPUTABLE_TECHNIQUES);
const otherClockCasts = ['huangli', 'tongshu'];
const castInputs: Record<string, string[]> = {
  taixuan: ['seed'], jingjue: ['seed'], wuzhao: ['mode','shifaVariant','qianAuto','qianThrows','zhaoNums','number','manual','manualSplits','pan'],
  shenyishu: ['hourSource','manualHour','seasonSource','manualSeason'], huangji: ['xinyiMethod','upperNum','lowerNum','upperStrokes','lowerStrokes','objectGua','direction'],
  liureng: ['xuanShiZhi','yanShuNum'], qimen: ['shuziReportNumber'], sanshiunited: ['shuziReportNumber'], jinkou: ['diFen'], indiachart: ['indiaPrashnaNumber'],
  tarot: ['seed','seedMode','deckId','spreadType','question'], geomancy: ['seed','seedMode','question','castNumbers'],
  lingqi: ['counts'], sixyao: ['gua'], xiaoliuren: ['nums'], xiaochengtu: ['qi','qiSource'], feigong: ['qiZhi','dayGan','dayZhi'],
  guice: ['gua'], tongshefa: ['selection'],
};
const automaticOptions: Record<string, Record<string, unknown>> = {
  taixuan:{seed:''}, jingjue:{seed:''}, wuzhao:{mode:'ganzhi',shifaVariant:'guayi',qianAuto:1,qianThrows:'',zhaoNums:'',number:0,manual:0,manualSplits:''},
  shenyishu:{hourSource:'auto',seasonSource:'auto'}, huangji:{xinyiMethod:'datetime'}, liureng:{xuanShiZhi:'',yanShuNum:''},
  qimen:{shuziReportNumber:''}, sanshiunited:{shuziReportNumber:''}, jinkou:{diFen:'auto'},
};

function localKey(key: string) { return ORIGINAL_COVERED_BY_CORE[key] || key; }

export function getHeadlessTechniques() {
  return [...new Set([...natal, ...events, ...otherClockCasts])].map(key => {
    const timepoint = clockCasts.has(localKey(key));
    const event = events.has(key) || otherClockCasts.includes(key);
    const requiresSaved = key === 'relative' || (event && !natal.has(key) && !timepoint);
    return { key, label: originalTechniqueLabel(key), chart: natal.has(key), case: event,
      compute: !requiresSaved, timepoint, requiresSaved };
  });
}

function splitContent(content: string) {
  const sections: { title: string; lines: string[] }[] = [{ title: '', lines: [] }];
  for (const line of content.split('\n')) {
    const title = parseExportSectionTitle(line);
    if (title) sections.push({ title, lines: [line] });
    else sections.at(-1)!.lines.push(line);
  }
  return sections;
}

async function buildMountContent(key: string, mode: 'event' | 'natal', source: Extract<Awaited<ReturnType<typeof normalizeHeadlessSource>>, { ok: true }>['source'],
  options: Record<string, unknown>, runtime: HeadlessWebContext, assumptions: string[]) {
  if (key === 'election') return castElectionMoment(source, options, runtime, assumptions);
  if (key === 'horary') return castHoraryMoment(source, options, runtime);
  const payload = objectRecord(source.record?.payload);
  const id = String(source.record?.id ?? 'headless-cast');
  const chart = buildQuickMountSource(mode, { ...source, cityName: source.pos, gender: source.gender === 'female' ? 'female' : 'male' }, id);
  Object.assign(chart.params, source.params, { ad: source.ad }, source.record ? {} : { lat: source.lat, lon: source.lon });
  if (source.record) {
    Object.assign(chart, { kind: (typeof payload.kind === 'string' && payload.kind) || payload.caseType || source.record.caseType || chart.kind,
      result: objectRecord(payload.result ?? source.record.result), aiSource: { namespace: 'local', id } });
  }
  const internal = localKey(key);
  chart.settings = { ...source.settings, [internal]: { ...objectRecord(source.settings[internal]), ...options } };
  const computed = mode === 'event'
    ? await (await import('../ai/caseTechniqueComputation')).prepareCaseTechniqueResults(chart, [internal], { signal: runtime.signal })
    : await (await import('../ai/pairComputation')).prepareSingleTechniqueResults(chart, [internal], { signal: runtime.signal });
  const context = buildSingleTechniqueContext(chart, [internal], { computed, snapshots: [] });
  const layer = context.layers.find(item => item.key === internal);
  const content = layer?.content ?? '';
  if (!content.trim() || computed.self[internal]?.status !== 'ready') return toolFailure('E_SNAPSHOT_MISSING', '未取得完整技法正文');
  return { ok: true as const, content, title: layer?.title };
}

export async function castTechnique(args: Record<string, unknown>, runtime: HeadlessWebContext) {
  const key = String(args.technique ?? '');
  const definition = getHeadlessTechniques().find(tool => tool.key === key);
  if (!definition) return toolFailure('E_TECHNIQUE_NOT_ALLOWED', '没有找到此技法');
  const options = objectRecord(args.options);
  const inputKeys = (castInputs[key] ?? []).filter(name => Object.hasOwn(options, name) &&
    (!Object.hasOwn(automaticOptions[key] ?? {}, name) || options[name] == null || typeof options[name] === 'object' ||
      String(options[name]) !== String(automaticOptions[key]![name])));
  if (inputKeys.length) return { ...toolFailure('E_ARGS_INVALID', '起卦输入应来自已存事盘或经人工确认的起卦'), data: { castInputKeys: inputKeys } };
  runtime.progress('解析时间与地点', 1, 4);
  const normalized = await normalizeHeadlessSource(args.source, runtime);
  if (!normalized.ok) return normalized;
  const { source, assumptions } = normalized;
  const mode = source.recordType === 'case' ? 'event' : 'natal';
  if ((mode === 'event' ? !definition.case : !definition.chart) ||
      (!source.record && (definition.requiresSaved || (mode === 'event' && !definition.timepoint)))) {
    return toolFailure('E_TECHNIQUE_NOT_ALLOWED', '该来源不支持此技法');
  }
  throwIfAborted(runtime.signal);
  runtime.progress('起盘计算 ' + key, 2, 4);
  const result = await buildMountContent(key, mode, source, options, runtime, assumptions);
  if (!result.ok) return result;
  const { content } = result;
  const title = ('title' in result ? result.title : undefined) ?? definition.label;
  runtime.progress('整理快照', 3, 4);
  const wanted = (Array.isArray(args.sections) ? args.sections : []).map(value => String(value).trim()).filter(Boolean);
  const parsed = splitContent(content);
  const picked = wanted.length ? parsed.filter(section => section.title && wanted.some(term => section.title.includes(term))) : parsed;
  if (!picked.length) return { ...toolFailure('E_SECTION_NOT_FOUND', '没有找到要求的段落'), data: { availableSections: parsed.map(s => s.title).filter(Boolean) } };
  const text = picked.flatMap(section => section.lines).join('\n');
  const max = Number(args.maxChars) || 20_000;
  const truncated = text.length > max;
  let out = text;
  const omittedSections: string[] = [];
  if (truncated) {
    const keep: string[][] = [];
    let width = 0;
    for (const section of picked) {
      const size = section.lines.join('\n').length + (keep.length ? 1 : 0);
      if (size + width <= max - 64 && !omittedSections.length) { keep.push(section.lines); width += size; }
      else omittedSections.push(section.title);
    }
    const prefix = keep.length && omittedSections.some(Boolean) ? keep.flat().join('\n') : text.slice(0, max);
    out = prefix + '\n[truncated: 剩余 ' + (text.length - prefix.length) + ' 字符]';
    if (!keep.length) omittedSections.length = 0;
  }
  return { ok: true, data: { key, title, module: key, status: 'ready', content: out,
    truncated, totalChars: content.length, ...(wanted.length ? { sections: wanted, pickedChars: text.length } : {}),
    ...(omittedSections.some(Boolean) ? { sectionAligned: true, omittedSections: omittedSections.filter(Boolean) } : {}) },
    summary: '起盘 ' + title, assumptions };
}
