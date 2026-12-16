import { computeBazi } from '../platform/offline/offlineBazi';
import { checkedShaoziNatal } from '../platform/shusuan/shaoziNatal';
import { dadingSettingsError, shaoziSettingsError } from '../platform/shusuan/zhengchuanValidation';
import { invokeChartRpc } from '../platform/tauriBridge';
import { lunarByDayBoundary } from '../platform/yizhangjing/dayBoundary.js';
import { baziMountParams } from './baziMountSettings';
import { asRecord, type DataRecord } from './pairComputationSources';

type Data = DataRecord;
const schools = ['tieban', 'shaozi', 'dading', 'liuqin', 'xinyi'];
// Reference archives use zc* names; the local workbench saves zhengchuan*.
const workbenchFields: Record<string, string> = {
  zcSchool: 'zhengchuanSchool', zcAskGz: 'zhengchuanAskGz',
  zcFatherAge: 'zhengchuanFatherAge', zcMotherAge: 'zhengchuanMotherAge', zcYuan: 'zhengchuanYuan',
  zcAskHourZhi: 'zhengchuanLiuqinHour', zcEnv: 'zhengchuanLiuqinEnv',
  zcItem: 'zhengchuanXinyiItem', zcSound: 'zhengchuanXinyiSound', zcKe: 'zhengchuanXinyiKe',
  zcGong: 'zhengchuanXinyiGong', zcXqZhi: 'zhengchuanXinyiZhi', zcXqYushu: 'zhengchuanXinyiYushu',
  zcDadingYear: 'zhengchuanDadingYear', zcAge: 'zhengchuanDadingAge',
  zcDayun: 'zhengchuanDadingDayun', zcXiaoyun: 'zhengchuanDadingXiaoyun', zcSuijun: 'zhengchuanDadingSuijun',
};

/** Preserve source-layer precedence before the two sets of names are flattened. */
export function zhengchuanSettingsForSource(source: Data, flattened: Data): Data {
  const sourceParams = asRecord(source?.params);
  const sourceSettings = asRecord(source?.settings);
  const layers = [sourceParams.options, sourceParams, sourceSettings, sourceSettings.zhengchuan];
  const resolved = { ...flattened };
  for (const [reference, workbench] of Object.entries(workbenchFields)) {
    for (const layer of layers.toReversed()) {
      if (!layer || typeof layer !== 'object') continue;
      const layerRec = asRecord(layer);
      const value = layerRec[reference] ?? layerRec[workbench];
      if (value != null) { resolved[reference] = value; break; }
    }
  }
  return resolved;
}

async function computeZhengchuan(params: Data, settings: Data, signal?: AbortSignal, reference = false): Promise<{ content: string; sourceNote?: string }> {
  const resolved = { ...settings };
  for (const [reference, workbench] of Object.entries(workbenchFields)) {
    if (resolved[reference] == null) resolved[reference] = settings[workbench];
  }
  const school = typeof resolved.zcSchool === 'string' && schools.includes(resolved.zcSchool) ? resolved.zcSchool : 'tieban';
  const { buildZhengChuanSnapshotText } = await import('./original/shusuan/zhengchuanSnapshot.js');
  let model: Data | null = null;
  let verses: Record<string, string> = {};
  let tiebanPillars: string[] | undefined;
  if (school === 'xinyi') {
    const { calcXinyi } = await import('../platform/shusuan/zhengchuanXinyi.js');
    model = calcXinyi({ item: (resolved.zcItem as string) || '父母', sound: (resolved.zcSound as string) || '日', ke: (resolved.zcKe as string) || '一刻',
      gong: (resolved.zcGong as string) || '乾', xqZhi: (resolved.zcXqZhi as string) || '子', xqYushu: resolved.zcXqYushu as string | number | undefined, gender: params.gender as string | number | undefined });
  } else {
    const bazi = asRecord(computeBazi(baziMountParams(params)).bazi);
    const fc = asRecord(bazi.fourColumns), gz = (p: unknown) => { const r = asRecord(p); return String(r.ganzi || r.ganZhi || ''); };
    const pillars = [fc.year, fc.month, fc.day, fc.time].map(gz);
    const lunar = lunarByDayBoundary(asRecord(bazi.lunar || bazi.nongli));
    const lunarMonth = lunar.monthNum, lunarDay = lunar.dayNum;
    const isLeapMonth = lunar.leap, gender = bazi.gender === 'Female' ? '女' : '男';
    if (pillars.some((pillar: string) => pillar.length < 2) || !lunarMonth || !lunarDay) throw Error('神数正传缺少完整本命四柱或农历月日');
    if (school === 'tieban') {
      const tieban = await import('../platform/shusuan/zhengchuanTieban.js');
      model = tieban.calcTieban({ yearGz: pillars[0], monthGz: pillars[1], dayGz: pillars[2], hourGz: pillars[3],
        gender, lunarMonth, lunarDay, isLeapMonth, askGz: (resolved.zcAskGz as string) || pillars[3] });
      // The reference formatter reads input.pillars, while its Tieban engine
      // stores the values as yearGz/monthGz/dayGz/hourGz. Preserve its empty
      // reference cell in the mounted body and report the real input separately.
      tiebanPillars = pillars;
      if (model && !reference) model = { ...model, input: { ...asRecord(model.input), pillars } };
      verses = await tieban.loadTiebanVerses().catch(() => ({}));
    } else if (school === 'shaozi') {
      const fatherAge = String(resolved.zcFatherAge ?? 27), motherAge = String(resolved.zcMotherAge ?? 26);
      const yuan = String(resolved.zcYuan || 'zhong');
      const error = shaoziSettingsError(fatherAge, motherAge, yuan);
      if (error) throw Error(error);
      const request = { pillars, gender, lunarMonth, lunarDay, isLeapMonth,
        fatherAge: Number(fatherAge), motherAge: Number(motherAge), yuan };
      const output = checkedShaoziNatal(await invokeChartRpc('shusuan/shaozi-natal', { params: request }));
      if (signal?.aborted) throw Error('计算已取消');
      const received = output.reading.input;
      if (!received || !Array.isArray(received.pillars) || received.pillars.length !== 4
          || !received.pillars.every((value: unknown, i: number) => value === request.pillars[i])
          || !(['gender', 'lunarMonth', 'lunarDay', 'isLeapMonth', 'fatherAge', 'motherAge', 'yuan'] as const)
            .every(key => received[key] === request[key])) throw Error('邵子神数返回的输入与当前命盘不一致');
      model = output.reading as unknown as Data;
      verses = Object.fromEntries(
        Object.values(output.verses)
          .filter((v): v is (typeof v & { num: number; text: string }) => v.num !== null && Boolean(v.text))
          .map(v => [String(v.num), v.text]),
      );
    } else if (school === 'liuqin') {
      const { calcLiuqin } = await import('../platform/shusuan/zhengchuanLiuqin.js');
      const hourZhi = pillars[3][1], askHourZhi = (resolved.zcAskHourZhi as string) || hourZhi;
      model = calcLiuqin({ pillars, gender: gender === '女' ? 0 : 1, lunarMonth, lunarDay, isLeapMonth,
        yearZhi: pillars[0][1], hourZhi, yangYear: '甲丙戊庚壬'.includes(pillars[0][0]), askHourZhi,
        env: (resolved.zcEnv as string) || ('卯辰巳午未申'.includes(askHourZhi) ? '晴' : '明') });
    } else {
      // The reference mount schema uses numeric 0 for the unselected defaults;
      // the workbench's explicit string "0" remains an invalid manual value.
      const optionalNumber = (value: unknown) => value === 0 ? '' : String(value ?? '');
      const settings = { year: optionalNumber(resolved.zcDadingYear), age: optionalNumber(resolved.zcAge),
        dayun: String(resolved.zcDayun ?? ''), xiaoyun: String(resolved.zcXiaoyun ?? ''), suijun: String(resolved.zcSuijun ?? '') };
      const error = dadingSettingsError(settings, String(params.date ?? ''));
      if (error) throw Error(error);
      const dading = await import('../platform/shusuan/zhengchuanDading.js');
      const derived = asRecord(dading.deriveDadingYearPillars({ smallDirection: bazi.smallDirection as string, mainDirection: bazi.mainDirection as string }, settings.year));
      const input = { pillars, dayun: settings.dayun || (derived.dayun as string) || pillars[1],
        xiaoyun: settings.xiaoyun || (derived.xiaoyun as string) || pillars[3], suijun: settings.suijun || (derived.suijun as string) || pillars[0],
        age: Number(settings.age) || Number(derived.age) || 40 };
      const year = dading.dadingDeathYear(input);
      model = year ? { school: 'dading', input, year, month: dading.dadingDeathMonth(pillars[1], pillars[0][0]), derived } : null;
    }
  }
  if (signal?.aborted) throw Error('计算已取消');
  const content = model ? buildZhengChuanSnapshotText(model, verses) : '';
  if (!content?.trim()) throw Error('神数正传未取得可用盘面');
  return { content, ...(reference && tiebanPillars ? {
    sourceNote: `铁板实际计算使用的本命四柱：${tiebanPillars.join(' ')}。参考正文的四柱字段未传入，故显示「—」。`,
  } : {}) };
}

/** Recreate the five schools while keeping the existing enriched text API. */
export async function computeZhengchuanSnapshot(params: Data, settings: Data, signal?: AbortSignal): Promise<string> {
  return (await computeZhengchuan(params, settings, signal)).content;
}

/** Mount the reference body verbatim and carry any actual inputs outside that body. */
export function computeZhengchuanReferenceMount(params: Data, settings: Data, signal?: AbortSignal) {
  return computeZhengchuan(params, settings, signal, true);
}
