import type { Chart } from '../types';
import { computeBazi } from '../platform/offline/offlineBazi';
import { calcZiwei, deriveSanPan } from '../platform/zeri/ZiweiCalc.js';
import { sanPanLifeMasterOf } from '../platform/zeri/ziweiOptions.js';
import { getActiveSiHuaGan } from '../platform/zeri/ZWConst.js';
import { buildDaxianItems, buildLiunianItems, houseName } from '../renderers/ziwei/ziweiLuck';
import { buildBaziSnapshotTextGuarded, buildZiWeiFieldAlignedGuarded } from './original/eastern';
import { sourceParams, withZiweiScope, ziweiPerson } from './pairComputation';

const DIGITS: Record<string, string> = { '〇':'0', '零':'0', '一':'1', '二':'2', '三':'3', '四':'4', '五':'5', '六':'6', '七':'7', '八':'8', '九':'9' };
const RELATIVE: Record<string, number> = { '今年':0, '明年':1, '后年':2, '大后年':3, '去年':-1, '前年':-2, '大前年':-3 };

export function parseAnnualYear(input: string, now = new Date()): number {
  const raw = input.trim().replace(/\s+/g, '') || '今年';
  const number = Object.hasOwn(RELATIVE, raw) ? now.getFullYear() + RELATIVE[raw] : Number(raw.replace(/年$/, '').replace(/[〇零一二三四五六七八九]/g, char => DIGITS[char]));
  if (!Number.isInteger(number) || number < 1 || number > 9999 || (!Object.hasOwn(RELATIVE, raw) && !/^(?:\d{1,4}|[〇零一二三四五六七八九]{4})年?$/.test(raw)))
    throw Error('请输入公元 1–9999 年的年份，例如 2027、二〇二七年或明年。');
  return number;
}

/** Calculate from this source and its saved settings; do not reuse unrelated global snapshots. */
export async function prepareAnnualContext(chart: Chart, year: number, signal?: AbortSignal): Promise<{ text: string; readyYears: number }> {
  const check = () => { if (signal?.aborted) throw Error('计算已取消'); };
  check();
  const sections: string[] = [];
  let calculated = 0, readyYears = 0;
  try {
    const params = sourceParams(chart, 'bazi');
    const result = computeBazi(params);
    const text = buildBaziSnapshotTextGuarded({ ...params, period: { liunian: [year] } }, result);
    if (!text) throw Error('未取得八字结果');
    const directionList = Array.isArray((result.bazi as Record<string, unknown> | undefined)?.direction)
      ? ((result.bazi as Record<string, unknown>).direction as Array<{ subDirect?: Array<{ year?: unknown }> }>)
      : [];
    const entry = directionList.flatMap((item) => item.subDirect || []).find((item) => Number(item.year) === year);
    sections.push(`【八字】\n${text}${entry ? '' : `\n目标年 ${year} 超出已计算的八字流年范围，未提供该年流年。`}`);
    calculated++;
    if (entry) readyYears++;
  } catch (error) {
    check();
    sections.push(`【八字】未提供：${error instanceof Error ? error.message : String(error)}`);
  }
  check();
  try {
    const person = ziweiPerson(chart);
    const result = withZiweiScope(person, () => {
      const base = calcZiwei(person.birth, person.opts);
      const selected = ['di','ren'].includes(person.sanPan)
        ? deriveSanPan(base, person.sanPan, sanPanLifeMasterOf({ sanPanLifeMaster: (person as unknown as Record<string, unknown>).sanPanLifeMaster, lifeMasterBy: person.opts?.lifeMasterBy }))
        : base;
      // This engine returns the natal chart without echoing its input time.
      const ziwei = { ...selected, birth: `${person.birth.date} ${person.birth.time}`, gender: person.birth.gender === 0 ? 'female' : 'male' };
      if (!ziwei?.birth || !Array.isArray(ziwei.houses) || ziwei.houses.length !== 12) throw Error('未取得完整紫微命盘');
      const natal = buildZiWeiFieldAlignedGuarded({ chart: ziwei, houses: ziwei.houses });
      if (!natal) throw Error('未取得可用的紫微命盘');
      for (const period of buildDaxianItems(ziwei)) {
        const annual = buildLiunianItems(ziwei, period).find(item => item.year === year);
        if (!annual || annual.mingIndex < 0) continue;
        const sihua = getActiveSiHuaGan()?.[annual.gan];
        const transformations = Array.isArray(sihua) && sihua.length >= 4
          ? `\n流年四化（${person.sihua.school}）：${['禄','权','科','忌'].map((label, index) => `${sihua[index]}化${label}`).join('、')}` : '';
        return { text: `${natal}\n\n[流年]\n目标年：${year}（${annual.ganzi}，虚岁 ${annual.age}）\n所在大限：${period.start}–${period.end}岁，${houseName(ziwei, period.mingIndex)}（${period.ganzi}）\n流年命宫：${houseName(ziwei, annual.mingIndex)}${transformations}`, readyYear: true };
      }
      return { text: `${natal}\n\n[流年]\n目标年 ${year} 超出已计算的紫微大限范围，未提供该年流年。`, readyYear: false };
    });
    sections.push(`【紫微斗数】\n${result.text}`);
    calculated++;
    if (result.readyYear) readyYears++;
  } catch (error) {
    check();
    sections.push(`【紫微斗数】未提供：${error instanceof Error ? error.message : String(error)}`);
  }
  check();
  if (!calculated) throw Error('无法计算八字与紫微；请检查命盘是否包含完整出生日期、时刻、时区和经纬度。');
  return { text: [`【流年请求】目标年 ${year}；以下均为当前命盘按已存设置计算。未提供的项目不得推测。`, ...sections].join('\n\n'), readyYears };
}
