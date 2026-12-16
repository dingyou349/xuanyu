import { calculateChartNative } from '../platform/tauriBridge';
import { LIUREN_QI_METHODS } from '../platform/liureng/compute';
import { buildLiurenWorkbenchPan } from '../platform/liureng/workbench';
import { birthFrom, liurenBirthRequest, liurenBirthYear, liurenEventRequests, liurenSnapshotText, optionsFrom, placeFrom, readLiurengFrozenCourse, validPlace } from '../renderers/liuren/liurenSource';
import type { CaseTechniqueOutcome } from './caseTechniqueComputation';

type DataRecord = Record<string, unknown>;
const asRec = (value: unknown): DataRecord => value && typeof value === 'object' && !Array.isArray(value) ? (value as DataRecord) : {};

/** Rebuild the same course used by the workbench, including the underlying calculation. */
export async function calculateLiurengCase(chart: unknown, signal?: AbortSignal) {
  if (signal?.aborted) throw Error('计算已取消');
  const chartRec = asRec(chart);
  if (chartRec.recordType !== 'case' || !['liureng-gods', 'liureng', 'liuren'].includes(String(chartRec.kind || '')) || !chartRec.params || !chartRec.result) {
    throw Error('没有可确认的六壬事盘');
  }
  const params = asRec(chartRec.params);
  const options = optionsFrom(params, true);
  const requests = liurenEventRequests(params, options);
  const rawOptions = asRec(params.options);
  const rawBirth = rawOptions.liurengBirth;
  // A missing birth is not evidence that the event timestamp is a birth timestamp.
  const hasBirthField = Object.hasOwn(rawOptions, 'liurengBirth');
  const birth = hasBirthField ? birthFrom(params, requests.place) : null;
  if (hasBirthField && rawBirth !== '' && (!birth || !validPlace(birth) || birth.gender === 'unknown')) throw Error('存档的卜卦人出生资料无效或性别未知');
  if (!birth && ['bake9', 'bake10', 'bake11', 'bake12', 'bmjs', 'xnjs'].includes(options.castMethod)) {
    throw Error('该起课法需要已保存的卜卦人出生资料');
  }
  const [calendar, astro, birthResult] = await Promise.all([
    calculateChartNative<DataRecord>(requests.calendar), calculateChartNative<DataRecord>(requests.astro),
    birth ? calculateChartNative<DataRecord>(liurenBirthRequest(birth)) : Promise.resolve(null),
  ]);
  if (signal?.aborted) throw Error('计算已取消');
  const calLr = asRec(calendar?.result).liureng;
  const astroChart = asRec(asRec(astro?.result).chart);
  if (!calLr || !Array.isArray(astroChart.objects) || !astroChart.objects.length) throw Error('未取得同课四柱或星历');
  const birthYear = birth ? liurenBirthYear(asRec(birthResult?.result).liureng) : '';
  const course = buildLiurenWorkbenchPan(calLr, astroChart, options, { date: requests.place.date }, birth, birthYear);
  if (!Array.isArray(course?.sanChuan?.cuang) || course.sanChuan.cuang.length !== 3 || course.sanChuan.cuang.some((item: unknown) => typeof item !== 'string' || !item)) {
    throw Error('六壬起课没有返回完整三传');
  }
  return { calendar, astro, course, options, place: requests.place };
}

/** A saved six-ren case stores inputs, rather than a frozen workbench course. */
export async function buildSavedLiurengContext(chart: unknown, signal?: AbortSignal): Promise<CaseTechniqueOutcome> {
  try {
    if (signal?.aborted) throw Error('计算已取消');
    const chartRec = asRec(chart);
    const params = asRec(chartRec.params);
    const gender = params.gender === 'female' ? 0 : params.gender === 'male' ? 1 : -1;
    const frozenOptions = optionsFrom(params, true);
    const frozen = readLiurengFrozenCourse(params, frozenOptions);
    if (frozen.status === 'invalid') throw Error(frozen.error);
    if (frozen.status === 'valid' && frozen.course) {
      const place = placeFrom(params);
      return { status: 'ready', content: liurenSnapshotText(frozen.course, place, frozenOptions, gender),
        sourceNote: `六壬事盘（按保存时冻结课盘恢复，不重新计算）；时间算法：${frozenOptions.timeAlg === 0 ? '真太阳时' : '直接时间'}` };
    }
    const { course, options, place } = await calculateLiurengCase(chartRec, signal);
    const origin = asRec(chartRec.aiSource).namespace === 'quick' ? '即时起课（按所选时间与地点计算）' : '六壬事盘（按存档参数重新计算，并非保存时冻结的盘面）';
    return { status: 'ready', content: liurenSnapshotText(course, place, options, gender),
      sourceNote: `${origin}；时间算法：${options.timeAlg === 0 ? '真太阳时' : '直接时间'}` };
  } catch (error) {
    return { status: 'missing', content: `未提供：${error instanceof Error ? error.message : String(error)}` };
  }
}
