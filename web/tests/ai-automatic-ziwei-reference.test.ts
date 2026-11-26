import { beforeEach, describe, expect, it } from 'vitest';
import { preparePairTechniqueResults as preparePairActual, prepareSingleTechniqueResults as prepareSingleActual } from '../src/ai/pairComputation';
import * as SnapshotConst from '../src/ai/original/eastern/ziweiVerbatim/ZWConst';
import { resetHuaMap } from '../src/ai/original/eastern/ziweiVerbatim/ZiWeiHelper';
import { ZWEngineOptions as SnapshotOptions } from '../src/ai/original/eastern/ziweiVerbatim/ziweiOptions';
import { ZWBrightnessCustom } from '../src/ai/original/eastern/ziweiVerbatim/ziweiTables';
import { normalizeZiweiMountParams, ziweiMountDefaultOptions } from '../src/ai/ziweiMountSnapshot';
import oracle from './fixtures/ai-ziwei-mount-v313-oracle.json';
import { syntheticZiweiContract } from './fixtures/syntheticZiweiContract';

// These tests isolate formatter options with a local synthetic response. Java
// chart parity is checked separately against the reference contract fixtures.
const prepareSingleTechniqueResults: typeof prepareSingleActual = (source, keys, options = {}) =>
  prepareSingleActual(source, keys, { ...options, calculate: options.calculate ?? syntheticZiweiContract });
const preparePairTechniqueResults: typeof preparePairActual = (self, partner, keys, options = {}) =>
  preparePairActual(self, partner, keys, { ...options, calculate: options.calculate ?? syntheticZiweiContract });

// 合成命主；庚年各流派的化科不同，能够暴露跨盘四化缓存污染。
const source = { id: 'synthetic-ziwei', params: { date: '1990-05-18', time: '10:00:00',
  zone: '+08:00', latitude: 31.2, longitude: 121.5, gender: 'male', timeAlg: 1 } };
async function mount(settings: Record<string, unknown> = {}, key = 'ziwei') {
  const result = await prepareSingleTechniqueResults({ ...source, settings: { ziwei: settings } }, [key]);
  expect(result.self[key]?.status).toBe('ready');
  return result.self[key]!.content;
}
const birthHua = (text: string, star: string) => new RegExp(`${star}（[^）]*生年([禄权科忌])`).exec(text)?.[1];

beforeEach(() => {
  localStorage.clear();
  SnapshotConst.ZWSchool.school = 'beipai';
  SnapshotConst.ZWSihuaCustom.override = null;
  resetHuaMap();
});

describe('紫微/四化自动挂载的流派与随盘口径', () => {
  it('挂载选项出厂默认与快照引擎初始状态一致', () => {
    expect(ziweiMountDefaultOptions()).toEqual(SnapshotOptions);
  });

  it('记录形式转换保持合法关系人与按序去重的运限', () => {
    const result = normalizeZiweiMountParams({ taiSuiRelatives: ['午:母:female', { branch: '子', role: '父', sex: 'male' }, '坏:无:male', '子丑:无:male'],
      ziweiXiaoxianYinyang: 1, liunianSel: '2025, 2024, 2025, nope', liuyueSel: [1, 2, 1] });
    expect(result.xiaoxianMode).toBe('1');
    expect(result.taiSuiRelatives).toEqual([{ branch: '午', role: '母', sex: 'female' }, { branch: '子', role: '父', sex: 'male' }]);
    expect(result.period).toEqual({ daxian: [], liunian: [2025, 2024], liuyue: [1, 2], liuri: [], liushi: [] });
  });
  it('本地合成盘的正文对照星阙，并钉住已确认的引擎与参考差异', async () => {
    const mismatches: string[] = [];
    for (const item of oracle.cases) {
      const caseSource = { id: `synthetic-${item.id}`, params: item.params, settings: { ziwei: item.options } };
      const result = await prepareSingleTechniqueResults(caseSource, ['ziwei']);
      if (result.self.ziwei?.status !== 'ready') {
        mismatches.push(`${item.id}: ${result.self.ziwei?.content}`);
        continue;
      }
      // The reference dual snapshot itself contains only the primary chart.
      const actual = result.self.ziwei.content.replace(/^【当日盘】\n/, '').split('\n\n【次日盘】')[0]!;
      const reference = item.expected;
      const actualLines = actual.split('\n'), expectedLines = reference.split('\n');
      const line = (lines: string[], prefix: string) => lines.find(value => value.startsWith(prefix));
      expect(line(actualLines, '直接时间：'), item.id).toContain(`${item.params.date} ${item.params.time}`);
      expect(line(expectedLines, '直接时间：'), item.id).toContain(`${item.params.date} ${item.params.time}`);
      const late = item.id.startsWith('late-');
      expect(line(actualLines, '农历：'), item.id).toBe(late ? '农历：一九八八年 四月初五 子时' : '农历：一九九〇年 四月廿四 巳时');
      const nativeEngine = item.id.startsWith('pan-') || late;
      expect(line(expectedLines, '农历：'), item.id).toBe(late ? '农历：一九八八年 四月初五' :
        nativeEngine ? '农历：一九九〇年 四月廿四' : '农历：庚午年 四月廿四 巳时');
      expect(line(actualLines, '安星农历：'), item.id).toBe(item.id === 'late-zi_chu'
        ? '安星农历：4月6日（按所选换日口径排盘）' : undefined);
      if (late) {
        const actualDay = item.id === 'late-zi_chu' ? '丙子 戊子' : item.id === 'late-midnight_split' ? '乙亥 戊子' : '乙亥 丙子';
        expect(line(actualLines, '四柱：'), item.id).toBe(`四柱：戊辰 丁巳 ${actualDay}`);
        // Starque merges the backend's four pillars into its locally recalculated
        // chart, so its info can disagree with the selected late-Zi rule.
        expect(line(expectedLines, '四柱：'), item.id).toBe('四柱：戊辰 丁巳 丙子 戊子');
      }
      const horse = (lines: string[]) => lines.some(value => value.startsWith('马落空亡（'));
      if (!nativeEngine) { expect(horse(actualLines), item.id).toBe(true); expect(horse(expectedLines), item.id).toBe(false); }
      // The default reference chart uses Java's HashMap placement order. The
      // other six charts use the same JS engine as this mount and must match
      // in order. Only the three observed Java row permutations are accepted;
      // sorting every row would hide an unrelated order regression.
      const comparable = (lines: string[]) => {
        let palaces = false;
        return lines.filter(value => !value.startsWith('直接时间：') && !value.startsWith('农历：') &&
          !value.startsWith('安星农历：') &&
          !(late && value.startsWith('四柱：')) && !(!nativeEngine && value.startsWith('马落空亡（')))
          .map(value => {
            if (value === '[宫位总览]') palaces = true;
            if (value === '[身宫]') palaces = false;
            const row = palaces && /^\| ([^|]+) \| ([^|]+) \| ([^|]+) \| ([^|]+) \|$/.exec(value);
            if (!row || nativeEngine) return value;
            let stars = row[4]!;
            if (row[1] === '官禄宫·冠带') {
              stars = stars.replace('天寿、凤阁、寡宿、年解', '凤阁、天寿、年解、寡宿');
            } else if (row[1] === '疾厄宫·衰') {
              stars = stars.replace(/左辅([^、]*)、右弼([^、]*)/, '右弼$2、左辅$1');
            } else if (row[1] === '夫妻宫·墓') {
              stars = stars.replace('龙池、华盖', '华盖、龙池');
            }
            return `| ${row[1]} | ${row[2]} | ${row[3]} | ${stars} |`;
          }).join('\n');
      };
      if (comparable(actualLines) !== comparable(expectedLines)) mismatches.push(item.id);
    }
    expect(mismatches).toEqual([]);
  });
  it('切换流派并恢复时，正文四化与标注的流派始终一致', async () => {
    const first = await mount({ sihuaSchool: 'beipai' });
    const middle = await mount({ sihuaSchool: 'zhongzhou' }, 'sihua');
    const last = await mount({ sihuaSchool: 'beipai' });
    expect(birthHua(first, '太阴')).toBe('科');
    expect(middle).toContain('四化流派：中州派');
    expect(birthHua(middle, '天府')).toBe('科');
    expect(birthHua(middle, '太阴')).toBeUndefined();
    expect(birthHua(last, '太阴')).toBe('科');
    expect(birthHua(last, '天府')).toBeUndefined();
  });

  it('星阙随盘自定义四化表优先于本机偏好', async () => {
    localStorage.setItem('ziweiSihuaCustom', JSON.stringify({ 庚: ['太阳', '武曲', '太阴', '天同'] }));
    const text = await mount({ sihuaSchool: 'custom', sihuaCustomTable: { 庚: ['紫微', '武曲', '天府', '天同'] } });
    expect(text).toContain('四化流派：自定义');
    expect(birthHua(text, '紫微')).toBe('禄');
    expect(birthHua(text, '天府')).toBe('科');
    expect(birthHua(text, '太阳')).toBeUndefined();
  });

  it('星阙随盘自定义亮度表优先于本机偏好', async () => {
    const allBranches = Object.fromEntries('子丑寅卯辰巳午未申酉戌亥'.split('').map(branch => [branch, '陷']));
    const text = await mount({ brightnessSource: 'custom', brightnessCustomTable: { 紫微: allBranches } });
    expect(text).toMatch(/紫微(?:（[^）]*）)?·陷/);
  });

  it('未配置的盘面选项不继承快照渲染器的当前状态，计算后恢复原状态', async () => {
    const baseline = await mount();
    const old = { ...SnapshotOptions };
    const oldSchool = SnapshotConst.ZWSchool.school;
    const oldSihua = SnapshotConst.ZWSihuaCustom.override;
    const oldBrightness = ZWBrightnessCustom.override;
    try {
      Object.assign(SnapshotOptions, {
        brightnessSource: 'quanshu_full', borrowPalace: true, qishuWei: true,
        taiSuiRuGua: true, taiSuiRelatives: [{ branch: '午' }],
      });
      SnapshotConst.ZWSchool.school = 'custom';
      const sihua = { 庚: ['太阳', '武曲', '太阴', '天同'] };
      const brightness = { 紫微: { 巳: '陷' } };
      (SnapshotConst.ZWSihuaCustom as any).override = sihua;
      (ZWBrightnessCustom as any).override = brightness;
      const contaminating = { ...SnapshotOptions };
      expect(await mount()).toBe(baseline);
      expect(SnapshotOptions).toEqual(contaminating);
      expect(SnapshotConst.ZWSchool.school).toBe('custom');
      expect(SnapshotConst.ZWSihuaCustom.override).toBe(sihua);
      expect(ZWBrightnessCustom.override).toBe(brightness);
    } finally {
      Object.assign(SnapshotOptions, old);
      SnapshotConst.ZWSchool.school = oldSchool;
      SnapshotConst.ZWSihuaCustom.override = oldSihua;
      ZWBrightnessCustom.override = oldBrightness;
      resetHuaMap();
    }
  });

  it('文本格式的关系人可进入紫云太岁入卦正文', async () => {
    const text = await mount({ taiSuiRuGua: true, taiSuiRelatives: '午 子' });
    expect(text).toContain('紫云太岁入卦');
    expect(text).toContain('生肖午');
    expect(text).toContain('生肖子');
  });

  it('关系人的文本和数组格式保留地支、角色与性别', async () => {
    const options = { taiSuiRuGua: true };
    const objects = [{ branch: '午', role: '母', sex: 'female' }, { branch: '子', role: '父', sex: 'male' }];
    const expected = await mount({ ...options, taiSuiRelatives: objects });
    expect(expected).toContain('生肖午(母)');
    expect(expected).toContain('北斗(女)');
    expect(expected).toContain('生肖子(父)');
    expect(expected).toContain('南斗(男)');
    expect(await mount({ ...options, taiSuiRelatives: '午:母:female、子：父：male' })).toBe(expected);
    expect(await mount({ ...options, taiSuiRelatives: ['午:母:female', '子：父：male'] })).toBe(expected);
  });

  it('九个显示开关的 false/0 字符串按关闭处理', async () => {
    const baseline = await mount();
    for (const key of ['childLimit', 'zhongxian', 'huoPan', 'qishuWei', 'borrowPalace',
      'taiSuiRuGua', 'flowLuanXi', 'flowHuoLing', 'flowShenshaOnChart']) {
      for (const value of [false, 0, '0', 'false']) {
        expect(await mount({ [key]: value }), `${key}=${value}`).toBe(baseline);
      }
    }
    for (const value of [true, 1, '1', 'true']) {
      expect(await mount({ qishuWei: value }), `qishuWei=${value}`).toContain('河洛气数位');
    }
  });

  it('小限顺逆记录别名按随盘值应用于流年小限', async () => {
    const female = { ...source, params: { ...source.params, date: '1991-05-18', gender: 'female' } };
    const get = async (settings: Record<string, unknown>) => {
      const value = (await prepareSingleTechniqueResults({ ...female, settings: { ziwei: settings } }, ['ziwei'])).self.ziwei!;
      expect(value.status).toBe('ready');
      return value.content;
    };
    const period = { liunian: [2025] };
    const row = (text: string) => text.split('\n').find(line => line.startsWith('小限：'));
    const standard = row(await get({ period, xiaoxianMode: '0' }));
    const yinyang = row(await get({ period, xiaoxianMode: '1' }));
    expect(standard).toBeTruthy();
    expect(yinyang).toBeTruthy();
    expect(yinyang).not.toBe(standard);
    expect(row(await get({ period, ziweiXiaoxianYinyang: 1 }))).toBe(yinyang);
  });

  it('大限与流年、流月、流日、流时选择按记录形式生成运限正文', async () => {
    const explicit = await mount({ period: { daxian: [0], liunian: [2025], liuyue: [1], liuri: [1], liushi: [1] } });
    const recorded = await mount({ daxianSel: '0', liunianSel: '2025,2025', liuyueSel: [1], liuriSel: '1', liushiSel: 1 });
    expect(explicit).toContain('[运限]');
    for (const name of ['流年小限', '流月', '流日', '流时']) expect(explicit).toContain(`◆ ${name}：`);
    expect(recorded).toBe(explicit);
  });

  it('双人合盘准确标明随盘对象四化表与晚子时的当日盘', async () => {
    const self = { ...source, name: '本人', settings: { ziwei: { sihuaSchool: 'custom',
      sihuaCustomTable: { 庚: ['紫微', '武曲', '天府', '天同'] } } } };
    const partner = { ...source, id: 'partner', name: '对方', params: { ...source.params,
      date: '1988-05-20', time: '23:30:00', gender: 'female' }, settings: { ziwei: { lateZi: 'dual' } } };
    const result = await preparePairTechniqueResults(self, partner, ['ziwei']);
    const pair = result.relationships.find(item => item.key === 'relationship:ziwei');
    expect(pair?.status).toBe('ready');
    expect(pair?.content).toContain('本人「本人」生年 庚:紫微化禄');
    expect(pair?.content).not.toContain('自定义表没随盘');
    expect(pair?.content).toContain('对方未指定四化流派，按默认流派');
    expect(pair?.content).not.toContain('按对方记录的流派');
    expect(pair?.content).toContain('按本人记录的流派');
    expect(pair?.content).toContain('对方晚子时双盘');
    expect(pair?.content).toContain('当日盘');
    expect(pair?.content).toContain('次日盘未计入');
  });

  it('双人合盘与单盘共用各自三盘与小限设置', async () => {
    const self = { ...source, name: '本人', params: { ...source.params, date: '1991-05-18', gender: 'female' },
      settings: { ziwei: { sanPan: 'di', ziweiXiaoxianYinyang: '1', liunianSel: [2025] } } };
    const partner = { ...source, id: 'partner', name: '对方', settings: { ziwei: { sanPan: 'ren' } } };
    const configured = await preparePairTechniqueResults(self, partner, ['ziwei']);
    const pair = configured.relationships.find(item => item.key === 'relationship:ziwei');
    expect(pair?.status).toBe('ready');
    const lifeBranch = (text: string) => /^命宫：.*（.[子丑寅卯辰巳午未申酉戌亥]）$/m.exec(text)?.[0].slice(-2, -1);
    const selfLife = lifeBranch(configured.self.ziwei!.content);
    const partnerLife = lifeBranch(configured.partner.ziwei!.content);
    expect(selfLife).toBeTruthy();
    expect(partnerLife).toBeTruthy();
    expect(pair?.content).toContain('本人按地盘');
    expect(pair?.content).toContain('对方按人盘');
    expect(pair?.content).toContain(`本人命宫在${selfLife}`);
    expect(pair?.content).toContain(`对方命宫在${partnerLife}`);

    const defaultMode = await preparePairTechniqueResults({ ...self, settings: { ziwei: {
      sanPan: 'di', ziweiXiaoxianYinyang: '0', liunianSel: [2025],
    } } }, partner, ['ziwei']);
    const xiaoxian = (text: string) => text.split('\n').find(line => line.startsWith('小限：'));
    expect(xiaoxian(configured.self.ziwei!.content)).toBeTruthy();
    expect(xiaoxian(configured.self.ziwei!.content)).not.toBe(xiaoxian(defaultMode.self.ziwei!.content));
    // The relationship summary contains natal palaces, not a selected annual layer.
    expect(pair?.content).toBe(defaultMode.relationships.find(item => item.key === 'relationship:ziwei')?.content);
  });

  it('本地农历月名已带闰字时不重复添加', async () => {
    const leapSource = { ...source, params: { ...source.params, date: '2023-03-25' } };
    const result = await prepareSingleTechniqueResults(leapSource, ['ziwei']);
    expect(result.self.ziwei?.status).toBe('ready');
    expect(result.self.ziwei?.content).toContain('闰二月');
    expect(result.self.ziwei?.content).not.toContain('闰闰');
  });

  it('晚子时安星实际跨农历日或闰月时标明使用的日期', async () => {
    const lateSource = { ...source, params: { ...source.params, date: '1988-05-20', time: '23:30:00', gender: 'female' } };
    const get = async (lateZi: string) => (await prepareSingleTechniqueResults({ ...lateSource,
      settings: { ziwei: { lateZi } } }, ['ziwei'])).self.ziwei!.content;
    expect(await get('zi_chu')).toContain('安星农历：4月6日（按所选换日口径排盘）');
    expect(await get('zi_zheng')).not.toContain('安星农历：');
    expect(await get('midnight_split')).not.toContain('安星农历：');
    const [day, next] = (await get('dual')).split('【次日盘】');
    expect(day).not.toContain('安星农历：');
    expect(next).toContain('安星农历：4月6日（按所选换日口径排盘）');

    const leapSource = { ...lateSource, params: { ...lateSource.params, date: '2023-03-21' },
      settings: { ziwei: { lateZi: 'zi_chu' } } };
    const leap = (await prepareSingleTechniqueResults(leapSource, ['ziwei'])).self.ziwei!.content;
    expect(leap).toContain('农历：二〇二三年 二月三十 子时');
    expect(leap).toContain('安星农历：闰2月1日（按所选换日口径排盘）');
  });

  it.each(['tian', 'di', 'ren'])('晚子时双盘 %s 分别提供当日与次日的真实宫位和流年', async sanPan => {
    const lateSource = { ...source, params: { ...source.params, date: '1988-05-20', time: '23:30:00', gender: 'female' } };
    const get = async (lateZi: string) => (await prepareSingleTechniqueResults({ ...lateSource,
      settings: { ziwei: { lateZi, sanPan } } }, ['ziwei'])).self.ziwei!;
    const dual = await get('dual');
    const day = await get('zi_zheng');
    const next = await get('zi_chu');
    expect(dual.status).toBe('ready');
    const [dayPart, nextPart] = dual.content.split('【次日盘】');
    expect(dayPart).toContain('【当日盘】');
    expect(nextPart).toBeTruthy();
    const palaces = (text: string) => text.slice(text.indexOf('[宫位总览]'), text.indexOf('[身宫]'));
    expect(palaces(dayPart!)).toBe(palaces(day.content));
    expect(palaces(nextPart!)).toBe(palaces(next.content));
    expect(nextPart!.slice(nextPart!.indexOf('[运限概览]'))).toBe(next.content.slice(next.content.indexOf('[运限概览]')));
  });

  it('无备用盘时明确说明只提供当日盘', async () => {
    const content = await mount({ lateZi: 'dual' });
    expect(content).toContain('【当日盘】');
    expect(content).toContain('次日盘未提供');
    expect(content).not.toContain('【次日盘】');
  });
});
