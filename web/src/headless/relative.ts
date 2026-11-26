import { baziMountParams } from '../ai/baziMountSettings';
import { buildBaziHehunText, buildZiweiPairText } from '../ai/pairChineseData';
import { sourceParams, withZiweiScope, ziweiPerson } from '../ai/pairComputation';
import { computeRelativeMount, type RelativeMountExtra } from '../ai/relativeMountComputation';
import { normalizeZiweiMountParams } from '../ai/ziweiMountSnapshot';
import { parseExportSectionTitle } from '../platform/aiExportReference/aiExportDocModel.js';
import { relativeComparisonOptions } from '../platform/relative/relativeMobile';
import { calcZiwei, deriveSanPan } from '../platform/zeri/ZiweiCalc.js';
import { normalizeHeadlessSource, toolFailure, type HeadlessSource, type ToolRecord } from './source';
import type { HeadlessWebContext } from './types';

const titles = {
  western: '西洋合盘(比较盘 / 组合盘 / 影响盘 / 契合度)',
  bazi: '八字合婚对照',
  ziwei: '紫微合盘对照',
};
type Mode = keyof typeof titles;
type Section = { title: string; lines: string[] };

function sectionsOf(content: string): Section[] {
  const sections: Section[] = [];
  let current: Section = { title: '', lines: [] };
  for (const line of content.split('\n')) {
    const title = parseExportSectionTitle(line);
    if (!title) { current.lines.push(line); continue; }
    if (current.lines.some(line => line.trim())) sections.push(current);
    current = { title, lines: [line] };
  }
  if (current.lines.some(line => line.trim())) sections.push(current);
  return sections;
}

/** The tool exposes the full list of titles omitted by the reference's prefix budget. */
function clip(content: string, budget: number) {
  const sections = sectionsOf(content);
  if (sections.some(section => section.title)) {
    const parts = sections.map(section => section.lines.join('\n'));
    const lengths: number[] = [0];
    for (const part of parts) lengths.push(lengths.at(-1)! + part.length + (lengths.length > 1 ? 1 : 0));
    for (let count = parts.length - 1; count > 0; count--) {
      const omitted = sections.slice(count);
      const omittedTitles = omitted.map(section => section.title || '前言');
      const note = `\n...[已裁剪:预算不足,略去${omitted.length}段(${omittedTitles.slice(0, 3).join('、')}${omitted.length > 3 ? '等' : ''})]`;
      if (lengths[count] + note.length <= budget) return { text: parts.slice(0, count).join('\n') + note, omittedTitles };
    }
  }
  const note = '\n...[已裁剪]';
  return { text: content.slice(0, budget - note.length) + note };
}

const archiveParamKeys = ['hsys', 'zodiacal', 'siderealAyanamsa', 'timeAlg', 'after23NewDay', 'lateZiHourUseNextDay',
  'school', 'phaseType', 'sihuaSchool', 'sihuaCustomTable', 'ziweiSihuaSchool', 'ziweiSihuaCustom', 'daxianSpan',
  'tianmaBasis', 'starSet', 'sanPan', 'shangShi', 'leapMonth', 'lateZi', 'yearBoundary', 'huoling', 'kongNaming',
  'changshengStart', 'kuiYue', 'changshengDirection', 'kongwangStyle', 'lifeMasterBy', 'xiaoxianMode'];

function personChart(source: HeadlessSource) {
  const { date, time, zone, latitude, longitude, gender } = source;
  const raw = source.record || {};
  return { params: {
    ...relativeComparisonOptions(raw),
    ...Object.fromEntries(archiveParamKeys.filter(key => Object.hasOwn(raw, key)).map(key => [key, raw[key]])),
    ...(!source.record ? { sihuaSchool: 'beipai' } : {}),
    ...source.params, date, time, zone, latitude, longitude, gender,
  }, settings: source.settings };
}

function ziweiPairPerson(source: HeadlessSource) {
  const person = ziweiPerson(personChart(source));
  const opts = normalizeZiweiMountParams(person.opts);
  const chart = withZiweiScope(person, () => {
    const natal = calcZiwei(person.birth, opts);
    return person.sanPan === 'di' || person.sanPan === 'ren' ? deriveSanPan(natal, person.sanPan) : natal;
  });
  const sihua = person.sihua.source === 'record' ? person.sihua : undefined;
  return { ...person, chart, opts, sihua };
}

function swissPerson(source: HeadlessSource) {
  return { ...sourceParams(personChart(source), 'astrology'), name: source.name,
    lat: source.lat, lon: source.lon, gender: source.gender };
}

export async function castRelative(args: ToolRecord, runtime: HeadlessWebContext) {
  const a = await normalizeHeadlessSource(args.a, runtime);
  if (!a.ok) return a;
  if (a.source.recordType !== 'natal') return toolFailure('E_TECHNIQUE_NOT_ALLOWED', '本人必须是命盘(出生资料),事盘不能合盘');
  const b = await normalizeHeadlessSource(args.b, runtime);
  if (!b.ok) return b;
  if (b.source.recordType !== 'natal') return toolFailure('E_TECHNIQUE_NOT_ALLOWED', '对方必须是命盘(出生资料),事盘不能合盘');
  const names = { selfName: a.source.name.replace(/\s+/g, '') || '本人', otherName: b.source.name.replace(/\s+/g, '') || '对方' };
  const selected = Array.isArray(args.modes) && args.modes.length ? args.modes : ['western'];
  const modes = [...new Set(selected)].filter((mode): mode is Mode => typeof mode === 'string' && Object.hasOwn(titles, mode));
  if (!modes.length) return toolFailure('E_ARGS_INVALID', '没有可用的合盘方式');
  const extras = Array.isArray(args.westernExtras) ? args.westernExtras.filter((value): value is RelativeMountExtra =>
    value === 'timespace' || value === 'marks') : [];
  const sections: { mode: Mode; title: string; content: string }[] = [];
  const missing: Mode[] = [];
  for (const [index, mode] of modes.entries()) {
    if (runtime.signal.aborted) return toolFailure('E_ABORTED', '本轮已被停止');
    runtime.progress(titles[mode], index + 1, modes.length + 1);
    let content = '';
    try {
      if (mode === 'western') {
        const result = await computeRelativeMount(swissPerson(a.source), swissPerson(b.source), 'relative',
          { signal: runtime.signal, extras, referenceCoordinates: true, serial: true });
        content = result.content;
        // The shared mount includes diagnostic rows for unavailable pieces.
        if (result.missing.length) content = result.sections.filter(section => section.status === 'ready')
          .map(section => section.contextContent ?? section.content).join('\n\n');
      } else if (mode === 'bazi') {
        content = buildBaziHehunText(baziMountParams(sourceParams(personChart(a.source), 'bazi')),
          baziMountParams(sourceParams(personChart(b.source), 'bazi')), names);
      } else {
        content = buildZiweiPairText(ziweiPairPerson(a.source), ziweiPairPerson(b.source), names);
      }
    } catch { /* A failed mode can be reported alongside complete results. */ }
    if (runtime.signal.aborted) return toolFailure('E_ABORTED', '本轮已被停止');
    if (content.trim()) sections.push({ mode, title: titles[mode], content: content.trim() });
    else missing.push(mode);
  }
  if (!sections.length) {
    return { ...toolFailure('E_CAST_BACKEND_FAILED', `合盘数据没取到(${missing.map(mode => titles[mode]).join('、')});西洋合盘需本机计算服务在线`),
      retryable: true, data: { missing } };
  }
  const head = `【合盘】本人「${names.selfName}」× 对方「${names.otherName}」`;
  const joined = [head, ...sections.map(section => `【${section.title}】\n${section.content}`)].join('\n\n');
  const all = sectionsOf(joined).filter(section => section.title);
  const sectionTitles = [...new Set(all.map(section => section.title))].slice(0, 80);
  const wanted = Array.isArray(args.sections) ? args.sections.map(value => String(value || '').trim()).filter(Boolean) : [];
  const matched = wanted.length ? all.filter(section => wanted.some(value => section.title.includes(value))) : [];
  if (wanted.length && !matched.length) {
    return { ...toolFailure('E_SECTION_NOT_FOUND', `合盘正文里没有这些段:${wanted.join('、')};可用段名见 data.availableSections`),
      data: { availableSections: sectionTitles } };
  }
  const picked = wanted.length ? [head, ...matched.map(section => section.lines.join('\n'))].join('\n\n') : joined;
  const max = typeof args.maxChars === 'number' ? args.maxChars : 12000;
  const truncated = picked.length > max;
  const clipped = truncated ? clip(picked, Math.max(200, max - 64)) : undefined;
  const content = clipped ? `${clipped.text}\n[truncated: 本次要取 ${picked.length} 字符,超出 maxChars;用 sections 按段取]` : picked;
  return { ok: true as const, summary: `合盘 ${names.selfName} × ${names.otherName}(${sections.map(section => section.mode).join(' / ')})`,
    assumptions: [...a.assumptions, ...b.assumptions],
    data: { sections: sections.map(section => ({ mode: section.mode, title: section.title, chars: section.content.length })),
      content, truncated, totalChars: joined.length, sectionTitles,
      ...(missing.length ? { missing } : {}), ...(wanted.length ? { pickedSections: wanted } : {}),
      ...(clipped?.omittedTitles ? { omittedSections: clipped.omittedTitles } : {}) },
  };
}
