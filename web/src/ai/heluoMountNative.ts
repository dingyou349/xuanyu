import { heluoSnapshotFromNative } from './original/shusuan/adapters-b';

type Data = Record<string, unknown>;
const asRec = (value: unknown): Data => (value && typeof value === 'object' && !Array.isArray(value) ? (value as Data) : {});
const stems = '甲乙丙丁戊己庚辛壬癸';
const branches = '子丑寅卯辰巳午未申酉戌亥';

/** Resolve aliases before flattening can let an older spelling shadow a newer scope. */
export function heluoSettingsForSource(source: Data, flattened: Data): Data {
  const srcParams = asRec(source?.params);
  const srcSettings = asRec(source?.settings);
  const base = { ...asRec(srcParams.options), ...srcParams };
  const layers = [base, srcSettings, asRec(srcSettings.heluo)];
  const result = { ...flattened };
  for (const names of [
    ['liuNianStep2', 'liunianStep2'],
    ['heluoTimeAlg', 'timeAlg'],
    ['heluoAfter23NewDay', 'after23NewDay'],
    ['heluoLateZiHourUseNextDay', 'lateZiHourUseNextDay'],
  ]) {
    // A stored Bazi day rule is inherited unless the Heluo page overrides it.
    const dayRule = names[0] === 'heluoAfter23NewDay' || names[0] === 'heluoLateZiHourUseNextDay';
    const applicable = dayRule ? [base, srcSettings, asRec(srcSettings.bazi), asRec(srcSettings.heluo)] : layers;
    for (let index = applicable.length - 1; index >= 0; index--) {
      const layer = applicable[index];
      if (!layer || typeof layer !== 'object') continue;
      const value = names.map(name => layer[name]).find(candidate => candidate !== undefined && candidate !== null && candidate !== '');
      if (value !== undefined) {
        result[names[0]!] = value;
        if (names[0] === 'liuNianStep2') result.liunianStep2 = value;
        break;
      }
    }
  }
  return result;
}

function validPillar(value: string): boolean {
  const stem = stems.indexOf(value[0] || '');
  const branch = branches.indexOf(value[1] || '');
  return value.length === 2 && stem >= 0 && branch >= 0 && stem % 2 === branch % 2;
}

/** Build exactly the input used by the workbench's advanced native panel. */
export function heluoAdvancedRequest(params: Data, settings: Data, opts: Data): { kind: string; input: Data } {
  const mode = settings.heluoSourceMode ?? 'birth';
  if (mode !== 'birth' && mode !== 'manual') throw Error('河洛四柱来源无效');
  const yangLing = settings.heluoYangLing ?? 'auto';
  if (!['auto', 'yang', 'yin'].includes(String(yangLing))) throw Error('河洛阴阳令设置无效');
  const common = { opts, period: { segmentIndex: 0, yearIndex: 0, month: 1, day: 1 },
    ...(yangLing === 'auto' ? {} : { monthYangLing: yangLing === 'yang' }) };
  if (mode === 'manual') {
    const fourPillars = { year: String(settings.heluoYearPillar ?? '').trim(),
      month: String(settings.heluoMonthPillar ?? '').trim(), day: String(settings.heluoDayPillar ?? '').trim(),
      hour: String(settings.heluoHourPillar ?? '').trim() };
    if (!Object.values(fourPillars).every(validPillar)) throw Error('河洛手工四柱不完整或干支无效');
    const birthYear = Number(String(params.date).slice(0, 4));
    if (!Number.isInteger(birthYear) || birthYear < 1 || birthYear > 9999) throw Error('河洛出生年份无效');
    return { kind: 'heluo-native-manual', input: { ...common, fourPillars, birthYear,
      gender: params.gender === 0 ? '女' : '男', hourZhi: fourPillars.hour[1], monthZhi: fourPillars.month[1] } };
  }

  const zone = String(settings.heluoZone ?? params.zone).trim();
  const zoneMatch = /^([+-])(\d{2}):(\d{2})$/.exec(zone);
  if (!zoneMatch || Number(zoneMatch[2]) > 14 || Number(zoneMatch[3]) > 59
      || (Number(zoneMatch[2]) === 14 && Number(zoneMatch[3]) !== 0)) throw Error('河洛出生时区无效');
  const timeAlg = Number(settings.heluoTimeAlg ?? params.timeAlg ?? 1);
  if (![0, 1, 3].includes(timeAlg)) throw Error('河洛出生时间取法无效');
  const bit = (value: unknown, label: string) => {
    if (![0, 1, '0', '1', false, true].includes(value as string | number | boolean)) throw Error(`河洛${label}设置无效`);
    return Number(value);
  };
  const longitude = String(settings.heluoLongitude ?? params.lon ?? '').trim();
  const latitude = String(settings.heluoLatitude ?? params.lat ?? '').trim();
  if (timeAlg !== 1 && (!longitude || !Number.isFinite(Number(longitude)) || Math.abs(Number(longitude)) > 180)) {
    throw Error('河洛太阳时需要有效出生经度');
  }
  if (latitude && (!Number.isFinite(Number(latitude)) || Math.abs(Number(latitude)) > 90)) throw Error('河洛出生纬度无效');
  const southMonth = String(settings.heluoSouthMonth ?? settings.southMonth ?? 'none');
  if (!['none', 'chong'].includes(southMonth)) throw Error('河洛南半球月柱设置无效');
  return { kind: 'heluo-native-birth', input: { ...common, date: params.date, time: params.time, zone,
    inspectionDate: params.date, gender: params.gender, timeAlg,
    ...(timeAlg === 1 ? {} : { lon: Number(longitude) }), ...(latitude ? { lat: latitude } : {}),
    after23NewDay: bit(settings.heluoAfter23NewDay ?? params.after23NewDay, '日界'),
    lateZiHourUseNextDay: bit(settings.heluoLateZiHourUseNextDay ?? params.lateZiHourUseNextDay, '晚子时'),
    southMonth, quHuaGong: ['tuWangKunGen', 'siFangBoOnly'].includes(String(settings.quHuaGong || '')) ? settings.quHuaGong : 'tuWangKunGen',
  } };
}

/** Reject incomplete native results rather than displaying another source's text. */
export function heluoAdvancedSnapshot(envelope: Data, input: Data, requireBirth: boolean): string {
  const result = asRec(envelope?.Result);
  const reading = asRec(result.reading);
  const xian = asRec(reading.xian);
  const hou = asRec(reading.hou);
  const daYun = asRec(result.daYun);
  const selected = asRec(result.selected);
  const texts = asRec(result.texts);
  const birth = asRec(result.birth);
  const birthPillars = asRec(birth.fourPillars);
  const inputPillars = asRec(input.fourPillars);
  const completeGua = (gua: Data) => typeof gua.name === 'string' && gua.name.length > 0
    && Array.isArray(gua.lines) && gua.lines.length === 6 && gua.lines.every((n: unknown) => n === 0 || n === 1)
    && Number.isInteger(gua.yuan) && Number(gua.yuan) >= 1 && Number(gua.yuan) <= 6;
  if (envelope?.ResultCode !== 0 || result.completeShusuanReportAvailable !== false
      || !completeGua(xian) || !completeGua(hou)
      || !Number.isFinite(reading.tian) || !Number.isFinite(reading.di)
      || !Array.isArray(daYun.all) || daYun.all.length !== 12
      || !Array.isArray(selected.years) || !Array.isArray(selected.months)
      || !Array.isArray(selected.days) || !selected.selection || !selected.day
      || !texts.day || !texts.year
      || (requireBirth && (!birth.fourPillars
        || !['year', 'month', 'day', 'hour'].every(key => validPillar(String(birthPillars[key] ?? '')))
        || !Number.isInteger(birth.ganzhiYearBase)))) {
    throw Error('河洛计算服务返回数据不完整');
  }
  const gender = requireBirth ? (input.gender === 0 ? '女' : '男') : input.gender;
  if (reading.gender !== gender || (requireBirth
    ? reading.hourZhi !== String(birthPillars.hour ?? '')[1]
    : reading.hourZhi !== String(inputPillars.hour ?? '')[1])) throw Error('河洛原生结果与输入不一致');

  const yangLing = input.monthYangLing === true ? '强制阳令'
    : input.monthYangLing === false ? '强制阴令' : '按月支';
  if (!requireBirth) {
    const content = heluoSnapshotFromNative(result, input);
    if (!content) throw Error('河洛未取得选运快照');
    const pillars = ['year', 'month', 'day', 'hour'].map(key => inputPillars[key]).join(' ');
    return `[河洛计算口径]\n四柱来源：手工指定；${pillars}；${gender}命；出生年份 ${input.birthYear}\n节气阴阳令：${yangLing}\n手工四柱不提供完整出生节气和命运篇，以下为可计算的选运内容。\n\n${content}`;
  }

  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(input.date));
  const clock = /^(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(String(input.time));
  const raw = birth.rawParts ? asRec(birth.rawParts) : null;
  const expected = match && clock ? [...match.slice(1), ...clock.slice(1, 3), clock[3] ?? '0'].map(Number) : [];
  if (!raw || expected.length !== 6 || !['year', 'month', 'day', 'hour', 'minute', 'second']
    .every((key, index) => Number.isInteger(raw[key]) && raw[key] === expected[index])) {
    throw Error('河洛原生结果的出生时间与当前输入不一致');
  }
  const status = String(result.analysisStatus ?? '');
  const unsupported = ['outside_verified_solar_term_range_1801_2398', 'unsupported_nonstandard_zone', 'unsupported_nonstandard_birth_date'];
  let content: string | null;
  let limitation = '';
  if (status === 'verified') {
    content = typeof result.originalFullSnapshot === 'string' ? result.originalFullSnapshot.trim() : null;
    const sections = ['[起命]', '[先天卦·元堂爻辞]', '[后天卦·元堂爻辞]', '[命运篇]', '[起卦详情]',
      '[大限·岁运]', '[流年·岁运]', '[断验]', '| 岁段 | 卦 | 爻 | 爻性 |', '| 岁 | 年·干支 | 卦 | 爻 |'];
    if (!content || !sections.every(section => content!.includes(section))
        || !content.includes(String(xian.name)) || !content.includes(String(hou.name))
        || !content.includes(`天数${reading.tian}`) || !content.includes(`地数${reading.di}`)) {
      throw Error('河洛完整报告缺失或与当前盘不一致');
    }
  } else if (unsupported.includes(status)) {
    content = heluoSnapshotFromNative(result, input);
    limitation = '\n节气化工及命运判断不在可信计算范围，以下仅为可计算的选运内容。';
  } else {
    throw Error('河洛原生结果缺少可信范围状态');
  }
  if (!content) throw Error('河洛未取得选运快照');
  const pillars = ['year', 'month', 'day', 'hour'].map(key => birthPillars[key]).join(' ');
  const algorithm = ({ 0: '真太阳时', 1: '钟表时', 3: '平太阳时（经度）' } as Record<number, string>)[Number(input.timeAlg)];
  const geo = [input.lon != null ? `经度 ${input.lon}` : '', input.lat != null ? `纬度 ${input.lat}` : ''].filter(Boolean).join('，');
  return `[河洛计算口径]\n四柱来源：出生信息计算；${input.date} ${input.time}，时区 ${input.zone}${geo ? `，${geo}` : ''}\n四柱：${pillars}；${gender}命\n时间取法：${algorithm}；日界：${input.after23NewDay ? '23点换日' : '子正换日'}；晚子时：${input.lateZiHourUseNextDay ? '按次日' : '按当日'}\n南半球月柱：${input.southMonth === 'chong' ? '对冲' : '不调整'}；节气阴阳令：${yangLing}${limitation}\n\n${content}`;
}

export function validHeluoHuangdiOffset(value: unknown): boolean {
  const text = String(value ?? "");
  return /^\d+$/.test(text) && Number(text) <= 16799;
}
