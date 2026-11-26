import { buildHorarySnapshot, CATEGORY_DEF, HORARY_PARAM_SPEC, HORARY_SCHOOL_ORDER, horaryBackendFields,
  horaryJudgeOpts, judgeLayerOverrides, presetOf, runHorary } from '../platform/horary';
import { castDivinationChart, divinationChartParamNote, divinationGeo, divinationRecordOptions, hasValue, validDivinationGeo } from './divination';
import { objectRecord, toolFailure, type HeadlessSource, type ToolRecord } from './source';
import type { HeadlessWebContext } from './types';

// v3.15 keeps these two overrides when selecting a different school.
const questionFields = ['personScope', 'querentGender'];
const explicitEmpty = '__none';
const text = (value: unknown) => typeof value === 'string' ? value.trim() : '';

export async function castHoraryMoment(source: HeadlessSource, options: ToolRecord, runtime: HeadlessWebContext) {
  if (runtime.signal.aborted) return toolFailure('E_ABORTED', '本次计算已停止');
  const { payload, extra, settings } = divinationRecordOptions(source);
  const namedSchool = text(extra.horarySchool);
  const storedSchool = HORARY_SCHOOL_ORDER.includes(namedSchool) ? namedSchool
    : presetOf(hasValue(settings.hsys) ? { hsys: { value: Number(settings.hsys) } } : null);
  const school = text(options.horarySchool) || text(payload.horarySchool) || storedSchool;
  const topic = text(options.topicId) || text(payload.topicId ?? payload.questionCategory) || text(extra.topicId ?? extra.questionCategory) || 'general';
  if (!HORARY_SCHOOL_ORDER.includes(school) || !Object.hasOwn(CATEGORY_DEF, topic))
    return toolFailure('E_ARGS_INVALID', '卜卦流派或问题类别无效');

  const changed = school !== storedSchool;
  const savedJudgment = objectRecord(extra.horaryOverrides);
  const overrides = changed ? Object.fromEntries(questionFields.filter(key => Object.hasOwn(savedJudgment, key))
    .map(key => [key, savedJudgment[key]])) : { ...savedJudgment };
  for (const spec of HORARY_PARAM_SPEC) {
    if (spec.scope !== 'horary') continue;
    const key = 'hp_' + spec.key;
    const value = options[key] !== undefined ? options[key] : payload[key];
    if (value === '') delete overrides[spec.key];
    else if (hasValue(value)) {
      if (spec.type === 'switch') overrides[spec.key] = value === true || value === 1 || value === '1' || value === 'true';
      else {
        const choice = spec.options?.find((item: { value: unknown }) => String(item.value) === (value === explicitEmpty ? '' : String(value)));
        if (choice) overrides[spec.key] = choice.value;
      }
    }
  }
  const schoolFields = horaryBackendFields(school, changed ? null : savedJudgment);
  const chartFields = changed ? { ...settings, ...schoolFields } : { ...schoolFields, ...settings };
  const hsys = hasValue(options.hsys) ? options.hsys : chartFields.hsys;
  const geo = divinationGeo(source, chartFields, options, hsys);
  if (!validDivinationGeo(geo)) return toolFailure('E_ARGS_INVALID', '宫制或黄道设置无效');

  try {
    const chart = await castDivinationChart(runtime, `${source.date} ${source.time}`, geo);
    const report = runHorary(chart, topic, {
      ...horaryJudgeOpts(school, overrides, judgeLayerOverrides()),
      sincerityConfirmed: extra.sincerityConfirmed,
      confirmYouthMatch: extra.confirmYouthMatch,
      isEventChart: extra.isEventChart,
    });
    const content = buildHorarySnapshot(report, chart, { questionText: extra.questionText, castingCamp: extra.castingCamp });
    if (!content) return toolFailure('E_SNAPSHOT_MISSING', '卜卦盘未返回完整的判读正文');
    return { ok: true as const, content: divinationChartParamNote(content, options) };
  } catch (error) {
    return runtime.signal.aborted ? toolFailure('E_ABORTED', '本次计算已停止')
      : { ...toolFailure('E_CAST_BACKEND_FAILED', error instanceof Error ? error.message : String(error)), retryable: true };
  }
}
