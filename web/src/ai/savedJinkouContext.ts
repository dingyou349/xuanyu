import { placeFrom, validPlace, liurenBirthRequest, liurenBirthYear } from '../renderers/liuren/liurenSource';
import { readJinKouBirth } from '../platform/jinkou/birth';
import { astroYear } from '../platform/calendar/civilCalendar';
import { buildJinKouRunYear } from '../platform/jinkou/runYear';

type Outcome = { status: 'ready' | 'missing'; content: string };
type DataRecord = Record<string, unknown>;
const missing = (reason: unknown): Outcome => ({ status: 'missing', content: `未提供：${reason instanceof Error ? reason.message : String(reason)}` });
const cancelled = (signal?: AbortSignal) => { if (signal?.aborted) throw Error('计算已取消'); };
const branches = Array.from('子丑寅卯辰巳午未申酉戌亥');
const obj = (value: unknown): DataRecord => value && typeof value === 'object' && !Array.isArray(value) ? value as DataRecord : {};
const bit = (value: unknown) => value === true || value === 1 || value === '1' ? true : value === false || value === 0 || value === '0' ? false : null;
const display = (value: unknown) => typeof value === 'string' || typeof value === 'number' ? String(value).trim() : '';
const timeWithSeconds = (value: string) => /^\d{1,2}:\d{2}$/.test(value) ? `${value}:00` : value;
const choices = {
  schoolYueJiang: ['zhongqi', 'jiaojie'], schoolGuiTable: ['shiwu', 'liuren', 'gejue'], schoolGuiPan: ['di', 'tian'],
  panShi: ['yang', 'yin'], soilChangSheng: ['shen', 'yin'], timeBasis: ['direct', 'trueSolar'],
  difen: ['auto', ...branches], yuejiang: ['auto', ...branches], zhanshi: ['auto', ...branches],
  wuxingChoice: ['auto', ...Array.from('金木水火土')], topicKey: ['', 'yunyu', 'xuntiangang', 'jiazhai', 'guijian', 'banzhi', 'dajing', 'fujiashi'],
  shiJianKind: ['', 'year', 'month', 'day'], diFenSource: ['zhi', 'number', 'stroke', 'color', 'shengxiao', 'book'],
} as const;
const required = ['schoolYueJiang', 'schoolGuiTable', 'schoolGuiPan', 'panShi', 'soilChangSheng', 'timeBasis', 'difen',
  'yuejiang', 'zhanshi', 'after23NewDay', 'lateZiHourUseNextDay'];

/** Old cases may contain genuine backend rows without the workspace's school settings. */
function savedRows(params: DataRecord, pan: DataRecord, note: string): Outcome {
  const columns = obj(pan.ganzhi);
  const pillars = ['year', 'month', 'day', 'time'].map(key => display(columns[key]));
  const rows = (Array.isArray(pan.rows) ? pan.rows : []).map(obj);
  const lines = rows.map(row => [row.label, row.ganZhi || row.content, row.shenjiang, row.element || row.elem, row.power, row.nayin]
    .map(display).filter(Boolean).join(' · '));
  const yong = obj(pan.yongYao);
  return { status: 'ready', content: [`金口诀事盘（仅显示保存的四位；${note}）`,
    `起课：${params.date} ${params.time} ${params.zone}`, `四柱：${pillars.join(' ')}`,
    `地分：${pan.difen}；月将：${pan.yuejiang || '未提供'}；占时：${pan.zhanshi || '未提供'}`,
    ...lines, ...(display(yong.label) ? [`用神：${display(yong.label)}${display(yong.reason) ? `（${display(yong.reason)}）` : ''}`] : [])].join('\n') };
}

/** Saved parameters are authoritative; never borrow missing schools from localStorage or another case. */
export async function buildSavedJinkouContext(chart: unknown, signal?: AbortSignal): Promise<Outcome> {
  try {
    cancelled(signal);
    const chartRec = obj(chart);
    if (chartRec.recordType !== 'case' || chartRec.kind !== 'jinkou') throw Error('不是可确认的金口诀事盘');
    const params = obj(chartRec.params), pan = obj(chartRec.result), options = obj(params.options);
    const place = placeFrom(params);
    if (!validPlace(place)) throw Error('存档缺少有效的起课时间、时区或地点');
    const columns = obj(pan.ganzhi);
    const ganzi = /^[甲乙丙丁戊己庚辛壬癸][子丑寅卯辰巳午未申酉戌亥]$/;
    if (pan.source !== 'kinjinkou' || !['year', 'month', 'day', 'time'].every(key => ganzi.test(display(columns[key]))) ||
        !branches.includes(String(pan.difen || '')) || !Array.isArray(pan.rows) || pan.rows.length !== 4 ||
        pan.rows.some((rawRow: unknown, i: number) => {
          const row = obj(rawRow);
          return row.label !== ['人元', '贵神', '将神', '地分'][i] || !display(row.ganZhi || row.content);
        }) ||
        display(obj(pan.rows[3]).content || obj(pan.rows[3]).ganZhi) !== pan.difen)
      throw Error('保存的金口诀四位不完整或地分不一致');
    if (!display(pan.dateStr) || !display(pan.timeStr)) throw Error('保存盘面缺少计算时间');
    for (const [key, allowed] of Object.entries(choices)) {
      if (options[key] !== undefined && !(allowed as readonly unknown[]).includes(options[key])) throw Error(`存档选项 ${key} 无效`);
    }
    for (const key of ['after23NewDay', 'lateZiHourUseNextDay'])
      if (options[key] !== undefined && bit(options[key]) === null) throw Error(`存档选项 ${key} 无效`);
    const [{ JINKOU_HEZHAN_FOCUS, JINKOU_HEZHAN_TIME, buildJinKouData, normalizeKinjinkouData, resolveDiFenBySource },
      { buildJinKouSnapshotText }, { GanZiWuXing }, { calculateChartNative }] = await Promise.all([
      import('../platform/jinkou/JinKouCalc.js'), import('./original/mantic/jinkouSnapshot'),
      import('../platform/liureng/LRConst.js'), import('../platform/tauriBridge'),
    ]);
    cancelled(signal);
    if (options.askKey !== undefined && (typeof options.askKey !== 'string' || (options.askKey && !Object.hasOwn(JINKOU_HEZHAN_FOCUS, options.askKey)))) throw Error('存档的所问类别无效');
    if (options.timeScope !== undefined && (typeof options.timeScope !== 'string' || !Object.hasOwn(JINKOU_HEZHAN_TIME, options.timeScope))) throw Error('存档的问事时段无效');
    if (options.jinkouBirth !== undefined && typeof options.jinkouBirth !== 'string') throw Error('存档的问测人资料无效');
    if (options.diFenInput !== undefined && typeof options.diFenInput !== 'string') throw Error('存档的地分输入无效');
    const basis = options.timeBasis;
    const clock = `${place.date} ${timeWithSeconds(place.time)}`, resultTime = `${pan.dateStr} ${timeWithSeconds(String(pan.timeStr))}`;
    if (basis === 'direct' && clock !== resultTime) throw Error('保存盘面与起课时间不一致');
    if (basis === 'trueSolar' && (!pan.realSunTime || display(pan.realSunTime) !== resultTime)) throw Error('保存盘面与真太阳时不一致');
    if (!basis && clock !== resultTime) throw Error('存档没有足够的时间口径确认盘面');
    const birth = options.jinkouBirth ? readJinKouBirth(options.jinkouBirth) : null;
    if (options.jinkouBirth && (!birth || !validPlace(birth))) throw Error('存档的问测人出生资料无效');
    if (options.jinkouBirth) {
      const savedBirth = obj(JSON.parse(options.jinkouBirth));
      for (const key of ['after23NewDay', 'lateZiHourUseNextDay'])
        if (savedBirth[key] !== undefined && typeof savedBirth[key] !== 'boolean') throw Error('存档的问测人换日口径无效');
    }
    const complete = required.every(key => options[key] !== undefined && options[key] !== null);
    if (options.difen && options.difen !== 'auto' && options.difen !== pan.difen) throw Error('保存盘面与地分选项不一致');
    if (options.diFenSource && options.diFenSource !== 'zhi') {
      const resolved = resolveDiFenBySource(options.diFenSource, options.diFenInput);
      if (!resolved || resolved !== pan.difen) throw Error('地分取法与保存盘面不一致');
    }
    if (options.yuejiang && options.yuejiang !== 'auto' && pan.yuejiang && options.yuejiang !== pan.yuejiang) throw Error('保存盘面与月将选项不一致');
    if (options.zhanshi && options.zhanshi !== 'auto' && pan.zhanshi && options.zhanshi !== pan.zhanshi) throw Error('保存盘面与占时选项不一致');
    if (!complete) return savedRows(params, pan, '流派或起课选项未完整保存，无法确认扩展内容');
    const eventYear = Number(/^(-?\d{1,6})[-/]/.exec(place.date)?.[1]);
    const birthYear = birth ? Number(/^(-?\d{1,6})[-/]/.exec(birth.date)?.[1]) : null;
    const age = birthYear !== null ? astroYear(eventYear) - astroYear(birthYear) + 1 : null;
    if (age !== null && age < 1) throw Error('问测人出生时间晚于起课时间');
    const eventParams = { ...params, latitude: place.latitude, longitude: place.longitude };
    const calendarParams = { ...eventParams, options: { timeAlg: basis === 'trueSolar' ? 0 : 1,
      after23NewDay: bit(options.after23NewDay), lateZiHourUseNextDay: bit(options.lateZiHourUseNextDay) } };
    const [calendar, astro, birthResult] = await Promise.allSettled([
      calculateChartNative<DataRecord>({ kind: 'liureng-gods', name: '金口诀同课', params: calendarParams }),
      calculateChartNative<DataRecord>({ kind: 'astrology', name: '金口诀同课', params: eventParams, fullAstrology: true }),
      birth ? calculateChartNative<DataRecord>({ ...liurenBirthRequest(birth), name: '金口诀问测人' }) : Promise.resolve(null),
    ]);
    cancelled(signal);
    if (calendar.status === 'rejected') throw calendar.reason;
    if (birthResult.status === 'rejected') throw birthResult.reason;
    const raw = obj(obj(calendar.value?.result).liureng), nongli = obj(raw.nongli);
    const hour = branches.find(branch => String(nongli.time || '').includes(branch));
    if (!nongli.dayGanZi || !nongli.monthGanZi || !nongli.jiedelta || !hour || !raw.fourColumns) throw Error('未取得完整同课四柱与节气');
    if (basis === 'trueSolar' && nongli.birth !== resultTime) throw Error('保存真太阳时与重新计算结果不一致');
    const birthGanZi = birth ? liurenBirthYear(obj(birthResult.value?.result).liureng) : '';
    const fourCols = obj(raw.fourColumns);
    const eventGanZi = obj(fourCols.year).ganzi || nongli.yearGanZi || nongli.yearJieqi || nongli.year;
    const runyear = birth && birthYear !== null ? buildJinKouRunYear({ birthYear: astroYear(birthYear), eventYear: astroYear(eventYear),
      birthGanZi, eventGanZi, gender: birth.gender }) : null;
    const wuxing = !options.wuxingChoice || options.wuxingChoice === 'auto' ? GanZiWuXing[String(nongli.dayGanZi).charAt(0)] : options.wuxingChoice;
    if (!wuxing) throw Error('未取得日干五行');
    const schools = { schoolYueJiang: options.schoolYueJiang, schoolGuiTable: options.schoolGuiTable, schoolGuiPan: options.schoolGuiPan,
      panShi: options.panShi, soilChangSheng: options.soilChangSheng };
    const diFen = options.difen === 'auto' ? hour : options.difen;
    const diurnal = astro.status === 'fulfilled' ? obj(obj(astro.value?.result).chart).isDiurnal : null;
    const gender = birth?.gender === 'female' ? 0 : birth?.gender === 'male' ? 1 : -1;
    const local = buildJinKouData(raw, { ...schools, diFen, yueJiang: options.yuejiang, zhanShi: options.zhanshi,
      guirengType: 0, isDiurnal: typeof diurnal === 'boolean' ? diurnal : null, wuxing, topicKey: options.topicKey || '',
      askKey: options.askKey || '', timeScope: options.timeScope || 'default', shiJianKind: options.shiJianKind || '',
      benMing: birthGanZi.charAt(1), birthGanZi, gender, age });
    const defaultSchools = schools.schoolYueJiang === 'zhongqi' && schools.schoolGuiTable === 'shiwu' &&
      schools.schoolGuiPan === 'di' && schools.panShi === 'yang' && schools.soilChangSheng === 'shen';
    const pillarsAligned = ['year', 'month', 'day', 'time'].every(key => columns[key] === obj(fourCols[key]).ganzi);
    const diFenAligned = pan.difen === diFen;
    const data = defaultSchools && pillarsAligned && diFenAligned ? normalizeKinjinkouData(pan, local) : local;
    if (!data?.ready || !Array.isArray(data.rows) || data.rows.length !== 4 || data.rows.some((row: unknown) => { const r = obj(row); return !r.label || !r.content; }))
      throw Error('重算未取得完整的金口诀四位');
    const snapshotNongli = basis === 'direct' ? (({ birth: _birth, ...rest }) => rest)(nongli) : nongli;
    const text = buildJinKouSnapshotText({ ...params, lat: place.latitude, lon: place.longitude },
      { ...raw, nongli: snapshotNongli }, runyear, data, wuxing, 0, gender);
    if (!text?.includes('[金口诀四位]') || /\bundefined\b|\bNaN\b/.test(text)) throw Error('金口诀快照不完整');
    const notes = [
      `流派：${schools.schoolYueJiang === 'jiaojie' ? '交节即换' : '中气换将'}、${schools.schoolGuiTable === 'liuren' ? '六壬古法' : schools.schoolGuiTable === 'gejue' ? '贵人歌（前支为昼）' : '实务派'}、${schools.schoolGuiPan === 'tian' ? '天盘法' : '地盘法'}、${schools.panShi === 'yin' ? '阴盘' : '阳盘'}、${schools.soilChangSheng === 'yin' ? '火土同宫' : '水土同宫'}`,
      `时间：${basis === 'trueSolar' ? '真太阳时' : '直接时间'}；${bit(options.after23NewDay) ? '23时换日' : '0时换日'}；晚子时${bit(options.lateZiHourUseNextDay) ? '次日干' : '当日干'}`,
      `选定地分：${diFen}；选定月将：${options.yuejiang === 'auto' ? '自动' : options.yuejiang}；选定占时：${options.zhanshi === 'auto' ? '自动' : options.zhanshi}`,
      ...(typeof diurnal === 'boolean' ? [] : ['昼夜按时支粗判，真实地平未取得']),
      ...(!pillarsAligned ? [`四柱与保存结果不一致，按同课六壬的${nongli.dayGanZi}日重新计算`] : []),
      ...(!diFenAligned ? [`地分与保存结果不一致，按同课时支${diFen}重新计算`] : []),
    ];
    return { status: 'ready', content: `金口诀事盘（按存档参数重新计算，并非保存时冻结的扩展盘面）\n${notes.join('\n')}\n${text}` };
  } catch (error) { return missing(error); }
}
