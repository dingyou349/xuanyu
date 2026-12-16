import { toMatchKey } from '../locale/scriptConvert/hantConverter.js';

type Data = Record<string, unknown>;
const asRec = (v: unknown): Data => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Data) : {});
const STEMS = Array.from('甲乙丙丁戊己庚辛壬癸');
const BRANCHES = Array.from('子丑寅卯辰巳午未申酉戌亥');
const value = (pan: Data, section: string, label: string): string | undefined => {
  const sec = (Array.isArray(pan.sections) ? pan.sections.map(asRec) : []).find((item) => item.title === section);
  const secRows = sec && Array.isArray(sec.rows) ? sec.rows.map(asRec) : [];
  const rowVal = secRows.find((row) => row.label === label)?.value;
  return typeof rowVal === 'string' ? rowVal : undefined;
};
const rows = (pan: Data, section: string): Data[] => {
  const sec = (Array.isArray(pan.sections) ? pan.sections.map(asRec) : []).find((item) => item.title === section);
  return sec && Array.isArray(sec.rows) ? sec.rows.map(asRec) : [];
};
const norm = (input: unknown): string => toMatchKey(String(input ?? '').trim());
const equal = (actual: unknown, expected: unknown) => actual != null && norm(actual) === norm(expected);
const present = (input: unknown) => input != null && input !== '';
const requireMatch = (ok: boolean, kind: string) => { if (!ok) throw Error(`${kind}结果的选项与当前请求不一致`); };

// The service returns the effective settings as snapshot rows. Check those
// rows, rather than trusting that a response for the same birth time used the
// selected controls. The formulas below are the reference's documented
// manual-pillar rules; no data is inferred from its verse contents.
export function validateKinastroOptions(kind: string, pan: Data, params: Data, date: number[]): void {
  const get = (section: string, label: string) => value(pan, section, label);
  const check = (ok: boolean) => requireMatch(ok, kind);
  const elapsed = date[3] === 23 || date[3] % 2 === 1 ? date[4] : 60 + date[4];

  if (kind === 'fendjing') {
    const manual = params.stemOverride === true;
    check(get('起盘', '两头钳来源') === (manual ? '手动指定' : '年干与时干自动换算'));
    const year = manual && present(params.yearStem) ? params.yearStem : get('四柱', '年柱')?.[0];
    const hour = manual && present(params.hourStem) ? params.hourStem : get('四柱', '时柱')?.[0];
    check(Boolean(year && hour) && get('两头钳', '年干') === year && get('两头钳', '时干') === hour && get('两头钳', '两头钳') === `${year}${hour}`);
  }

  if (kind === 'beiji') {
    const manual = params.beijiKeMode === 'manual';
    const ke = manual && present(params.beijiKe) ? Number(params.beijiKe) : Math.floor(elapsed / 15) + 1;
    check(get('起盘', '刻法') === (manual ? '手动指定' : '自动换算'));
    check(Number(/^\d+/.exec(get('起盘', '刻') || '')?.[0]) === ke);
    const code = String(params.beijiLookupCode || '').replace(/[^0-9]/g, '').slice(0, 4);
    const codeRow = rows(pan, '条文检索').find(row => /^(?:代码|代碼) /.test(String(row.label || '')));
    check(code.length === 4 ? codeRow?.label === `代码 ${code}` || codeRow?.label === `代碼 ${code}` : !codeRow);
    const keyword = String(params.beijiKeyword || '').trim();
    const keywordRow = get('条文检索', '关键词');
    check(Array.from(keyword).length >= 2 ? equal(keywordRow, keyword) : keywordRow == null);
  }

  if (kind === 'nanji') {
    const manual = params.nanjiMode === 'manual';
    check(get('起盘', '起盘方式') === (manual ? '手动古法' : '公历精算'));
    const yearPillar = get('四柱', '年柱') || '';
    const dayPillar = get('四柱', '日柱') || '';
    if (manual) {
      // Without an explicit year the engine derives one from the lunar
      // calendar; a separately selected lichun rule cannot be verified here.
      if (present(params.nanjiAfterLichun) && !present(params.nanjiLunarYear)) check(false);
      if (present(params.nanjiLunarYear)) {
        const year = Number(params.nanjiLunarYear) - (params.nanjiAfterLichun === false ? 1 : 0);
        const index = ((year - 1984) % 60 + 60) % 60;
        check(yearPillar === `${STEMS[index % 10]}${BRANCHES[index % 12]}`);
      }
      if (present(params.nanjiSolarMonth)) {
        const month = Number(params.nanjiSolarMonth);
        const yearStem = STEMS.indexOf(yearPillar[0]);
        check(yearStem >= 0 && get('四柱', '月柱') === `${STEMS[(yearStem % 5 * 2 + 2 + month - 1) % 10]}${BRANCHES[(month + 1) % 12]}`);
      }
      if (present(params.nanjiDayGan)) check(dayPillar[0] === params.nanjiDayGan);
      if (present(params.nanjiDayZhi)) {
        const zhiStr = String(params.nanjiDayZhi);
        const gan = STEMS.indexOf(dayPillar[0]), zhi = BRANCHES.indexOf(zhiStr);
        if (gan >= 0 && zhi >= 0 && gan % 2 === zhi % 2) check(dayPillar[1] === zhiStr);
        else {
          const note = get('四柱', '日柱说明') || '';
          check(note.includes('阴阳不合') && note.includes(zhiStr) && (!present(params.nanjiDayGan) || dayPillar === `${params.nanjiDayGan}日`));
        }
      }
      if (present(params.nanjiHourZhi)) check(get('四柱', '时柱')?.[1] === params.nanjiHourZhi);
    }
    const section = params.nanjiSection || get('起盘', '宫部');
    check(equal(get('条文查询', '宫部'), section));
    const canonicalXiu: Record<string, string> = { 氐: '氏', 嘴: '觜', 翌: '翼' };
    const xiuKey = String(params.nanjiXiu || '');
    const xiu = canonicalXiu[xiuKey] || params.nanjiXiu || '角';
    check(equal(get('条文查询', '密码'), `${params.nanjiJianchu || '建'}${xiu}`));
    const password = params.nanjiPasswordCode || '海異山同';
    const matchesPassword = (value: unknown) => equal(value, password) || (password === '花牌同乾' && equal(value, '花牌同干'));
    check(matchesPassword(get('密码', '密码')) && matchesPassword(get('星图推演', '密码')));
    const chart = get('星图推演', '星图');
    const degree = get('星图推演', '宿度');
    check(present(chart) && Number(chart) === Number(params.nanjiChart ?? 1));
    check(equal(get('星图推演', '宫位'), params.nanjiPalace || String(section || '')[0]));
    check(present(degree) && Number(degree) === Number(params.nanjiDegree ?? 1));
  }

  if (kind === 'chunzi') {
    const keMode = String(params.chunziKeMode || 'auto');
    const ke = keMode === 'none' ? '不取' : `${keMode === 'manual' && present(params.chunziKe) ? Number(params.chunziKe) : Math.floor(elapsed / 12) + 1}刻`;
    check(get('起盘', '刻法') === ({ auto: '自动换算', manual: '手动指定', none: '不取刻数' } as Record<string, string>)[keMode]);
    check(get('起盘', '刻') === ke);
    const lunarMode = String(params.chunziLunarMode || 'auto');
    check(get('起盘', '月日匹配') === ({ auto: '随当前日期', manual: '手动月日', none: '关闭' } as Record<string, string>)[lunarMode]);
    if (lunarMode === 'none') check(get('起盘', '农历月日') === '不取');
    if (lunarMode === 'manual') check(get('起盘', '农历月日') === `${params.chunziLunarMonth ?? date[1]}月${params.chunziLunarDay ?? Math.min(30, date[2])}日`);
    check(get('起盘', '显示数量') === `${params.chunziResultLimit ?? 20}条`);
    check(equal(get('宿名检索', '宿名'), params.chunziMansion || '室'));
    check(equal(get('时辰检索', '时辰'), `${params.chunziHourBranch || get('四柱', '时柱')?.[1]}时`));
    const codes = String(params.chunziLookupCode || '').split(/[\s,，、;；]+/).filter(Boolean);
    const codeRows = rows(pan, '代码查询');
    check(codes.length ? equal(codeRows[0]?.label, codes[0]) : codeRows.length === 0);
    const batch = get('批量代码查询', '代码');
    check(codes.length > 1 ? equal(batch, codes.join('、')) : batch == null);
    const keyword = String(params.chunziKeyword || '').trim();
    const keywordRow = get('关键词检索', '关键词');
    check(keyword ? equal(keywordRow, keyword) : keywordRow == null);
    const tags = String(params.chunziTags || '').replace(/，/g, ',').split(',').map(tag => tag.trim()).filter(Boolean);
    const tagRow = get('多标签检索', '标签');
    check(tags.length ? equal(tagRow, tags.join('、')) : tagRow == null);
  }
}
