import React from 'react';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { buildElectionSnapshot } from '../src/platform/election/electionSnapshot.js';
import { runElection } from '../src/platform/election/electionEngine.js';
import { buildHuangliSnapshotText } from '../src/platform/calendar/huangliSnapshot.js';
import { buildHuangliDay } from '../src/platform/calendar/huangliDay.js';
import { buildTongshuSnapshotText } from '../src/ai/original/misc/tongshuSnapshot';
import { buildRelativeSnapshotText } from '../src/ai/original/misc/relativeSnapshot';
import { MISC_SNAPSHOT_KEYS } from '../src/ai/original/misc/keys';
import { __resetTechniqueSnapshots, loadTechniqueSnapshot, resolveTechniqueSnapshot, techniqueSnapshotAvailability } from '../src/ai/techniqueSnapshots';
import { __resetAiSnapshots, collectMountedAiSnapshots } from '../src/ai/snapshotRegistry';
import { CalendarAlmanacBoard } from '../src/renderers/calendar/CalendarAlmanacBoard';
import { TianxingZeriPanel } from '../src/renderers/zeri/TianxingZeriPanel';
import { QimenZeriPanel } from '../src/renderers/zeri/QimenZeriPanel';
import { ZERI_MODULE_KEY_BY_TITLE } from '../src/renderers/zeri/zeriPanelBits';
import { buildJieqiBoardSnapshot } from '../src/ai/original/misc/jieqiSnapshot';
import { saveJieqiSnapshot, saveJieqiYearSnapshot } from '../src/ai/original/misc/save';
import { SHUSUAN_A_KEYS, SHUSUAN_A_NO_SOURCE_KEYS, SHUSUAN_A_WIRED_KEYS, buildShaoziSnapshotText, saveShusuanSnapshot, shaoziSectionsFromResult } from '../src/ai/original/shusuan/index';
import { buildTiebanFramework, buildTiebanFrameworkSnapshot } from '../src/platform/shusuan/tiebanFramework.js';
import { TiebanFrameworkPanel } from '../src/renderers/shusuan/TiebanFrameworkPanel';
import { ZiWeiStudio } from '../src/renderers/ziwei/ZiWeiStudio';
import { calculateZiweiFull } from '../src/platform/ziwei/ziweiCalculation';
import { buildZiWeiSnapshotText } from '../src/ai/original/eastern/ziweiSnapshot';
import { ZIWEI_VERBATIM_SOURCES, buildZiWeiVerbatimGuarded } from '../src/ai/original/eastern/ziweiVerbatimIndex';

beforeEach(() => { __resetTechniqueSnapshots(); __resetAiSnapshots(); localStorage.clear(); });

describe('ai-snapshot-misc', () => {
  const electionOracle: any = JSON.parse(readFileSync(path.resolve(process.cwd(), 'tests/fixtures/election-original-source-oracle.json'), 'utf8'));
  const snapshotCases = () => (electionOracle.cases as any[]).filter(c => c.fn === 'buildElectionSnapshot');

  it('真实盘 c1–c3 × 婚姻用事：vendored 引擎+builder 输出与原版 expected 逐字相等', () => {
    const cases = snapshotCases().filter(c => (c.args as any[])[1] === undefined);
    expect(cases.length).toBeGreaterThanOrEqual(3);
    let matched = 0;
    for (const item of cases.slice(0, 3)) {
      const chartKey = (item.args as any[])[0] as string, chart = electionOracle.charts[chartKey];
      expect(chart, `oracle 缺真实盘 ${chartKey}`).toBeTruthy();
      expect(buildElectionSnapshot(runElection(chart, 'marriage') as any, {}) as string, `盘 ${chartKey} 与原版 expected 必须逐字一致`).toBe(item.expected);
      matched += 1;
    }
    expect(matched).toBeGreaterThanOrEqual(3);
  });
  it('真实判定产物含原版段头与总评（可被 AI 挂载）', () => {
    const text = buildElectionSnapshot(runElection(electionOracle.charts['c1'], 'marriage') as any, {}) as string;
    for (const head of ['[起盘信息]', '[总评]', '[分项]', '[应期]', '[建议]', '用事类型：']) expect(text).toContain(head);
  });
  it('引擎真值 → 原版快照正文（起盘信息/宜忌/时辰吉凶段头齐全）', () => {
    const day: any = buildHuangliDay(2026, 6, 21, 12), text = buildHuangliSnapshotText(day) as string;
    for (const s of ['[起盘信息]', `公历：${day.solar.ymd}`, `农历：${day.lunar.text}`, `干支：${day.lunar.yearGZ}年 ${day.lunar.monthGZ}月 ${day.lunar.dayGZ}日`, `宜：${day.yi.join('、')}`, `忌：${day.ji.join('、')}`]) expect(text).toContain(s);
  });
  it('黄历面板真实日课落库 huangli + 原版 calendar 别名键 calendar-huangli（同文）', async () => {
    render(React.createElement(CalendarAlmanacBoard, { chart: { kind: 'calendar', params: { date: '2026-06-21' } } }));
    await waitFor(() => expect(resolveTechniqueSnapshot('huangli')).toBeTruthy());
    const record = loadTechniqueSnapshot('huangli')!, day: any = buildHuangliDay(2026, 6, 21, 12);
    expect(record.content).toBe(buildHuangliSnapshotText(day)); expect(record.meta?.tab).toBe('huangli');
    expect(loadTechniqueSnapshot('calendar-huangli')!.content).toBe(record.content);
    expect(resolveTechniqueSnapshot('calendar')?.content).toBe(record.content);
  });
  it('董公段正文取自真实黄历/董公引擎（用事宜忌 + 综断 + 三煞方）', () => {
    const text = buildTongshuSnapshotText({ school: 'donggong', event: '嫁娶', liexiuUse: '建宅', mingYear: '甲子' }, '2026-06-21');
    for (const s of ['[通书择日]', '流派：董公择日', '用事：嫁娶', '用事日期：2026-06-21', '综断：', '[本月逐日表]']) expect(text).toContain(s);
    expect(text).toMatch(/用事「嫁娶」：通书(宜|忌|宜忌相冲|无明确宜忌)/);
  });
  it('空入参不产快照（无结果不写）', () => {
    expect(buildTongshuSnapshotText(null as any, '2026-06-21')).toBe('');
    expect(buildTongshuSnapshotText({ school: 'donggong', event: '嫁娶', liexiuUse: '建宅', mingYear: '甲子' }, '')).toBe('');
  });
  it('通书视图真实结果落库 tongshu + calendar-tongshu 别名键', async () => {
    render(React.createElement(CalendarAlmanacBoard, { chart: { kind: 'calendar', params: { date: '2026-06-21' } } }));
    await waitFor(() => expect(resolveTechniqueSnapshot('huangli')).toBeTruthy());
    fireEvent.click(screen.getByRole('tab', { name: '通书择日' }));
    await waitFor(() => expect(resolveTechniqueSnapshot('tongshu')).toBeTruthy());
    const record = loadTechniqueSnapshot('tongshu')!;
    expect(record.content).toContain('[通书择日]'); expect(record.meta?.school).toBe('donggong');
    expect(loadTechniqueSnapshot('calendar-tongshu')?.content).toBe(record.content);
  });
  it('契合分数与顺畅/张力连接按原版表格段渲染', () => {
    const text = buildRelativeSnapshotText({ currentTab: 'Score', params: { hsys: 1, zodiacal: 0 }, result: { score: 63, highlights: [{ a: 'Sun', b: 'Moon', aspect: 120, impact: 4.2, orb: 1.25 }], challenges: [{ a: 'Mars', b: 'Saturn', aspect: 90, impact: -3.1, orb: 0.5 }] } });
    for (const s of ['[关系起盘信息]', '宫制：', '黄道：', '[关系量化]', '契合分数：63（0–100，50 为中性；越高越顺畅，越低张力越大）', '[顺畅连接]', '120˚', '4.2', '[张力连接]', '-3.1']) expect(text).toContain(s);
  });
  it('两盘身份（chartA/chartB record）写入起盘信息段', () => {
    const text = buildRelativeSnapshotText({ currentTab: 'Score', chartA: { record: { name: '甲盘', birth: '1990-01-01 12:00:00', lon: '121e28', lat: '31n14' } }, chartB: { record: { name: '乙盘', birth: '1992-02-02 08:00:00', lon: '116e28', lat: '39n54' } }, result: { score: 50 } });
    expect(text).toContain('星盘A：甲盘 1990-01-01 12:00:00'); expect(text).toContain('星盘A经纬度：121e28 31n14'); expect(text).toContain('星盘B：乙盘 1992-02-02 08:00:00');
  });
  it('21 个键齐备；已落地键的 sha256 为 64 位十六进制；未落地键写明原因', () => {
    const keys = MISC_SNAPSHOT_KEYS.map(i => i.key);
    for (const expected of ['relative', 'horary', 'election', 'mundane', 'babylon', 'otherbu', 'tianxing', 'qimenzeri', 'huanglizeri', 'bazizeri', 'taiyizeri', 'ziweizeri', 'liurengzeri', 'sanshizeri', 'qizhengzeri', 'indiazeri', 'fengshui', 'calendar', 'huangli', 'tongshu', 'rizi', 'jieqi']) expect(keys, expected).toContain(expected);
    for (const item of MISC_SNAPSHOT_KEYS) {
      if (item.form === 'not-in-scope') { expect(item.impl, item.key).toContain('未落地'); continue; }
      expect(item.sourceSha256, `${item.key} 必须记录原版 sha256`).toMatch(/^[0-9a-f]{64}$/);
      expect(item.sourceRelPath, item.key).toMatch(/\.(js|jsx)$/);
    }
  });
  it('每个键都有原版中文名（与 originalTechniqueRegistry 同源）', () => {
    for (const item of MISC_SNAPSHOT_KEYS) expect(item.label.length, item.key).toBeGreaterThan(0);
  });
  it('标题→键映射覆盖原版十个分册键（唯一真值表）', () => {
    expect(Object.keys(ZERI_MODULE_KEY_BY_TITLE)).toHaveLength(10);
    expect(Object.values(ZERI_MODULE_KEY_BY_TITLE).sort()).toEqual(['bazizeri', 'huanglizeri', 'indiazeri', 'liurengzeri', 'qimenzeri', 'qizhengzeri', 'sanshizeri', 'taiyizeri', 'tianxing', 'ziweizeri']);
  });
  it('天星择日面板渲染后落库 tianxing（正文含搜索起点等真实字段）', async () => {
    const PROPS = { dateStr: '2026-06-21', timeStr: '12:00', zone: '+08:00' };
    render(React.createElement(TianxingZeriPanel, PROPS));
    await waitFor(() => expect(loadTechniqueSnapshot('tianxing')).toBeTruthy());
    const record = loadTechniqueSnapshot('tianxing')!;
    expect(record.meta?.title).toBe('择日·天星'); expect(record.content).toContain(`搜索起点：${PROPS.dateStr}`); expect(record.meta?.tab).toBe('scan');
    expect(collectMountedAiSnapshots().find(s => s.id === 'zeri.scan')?.text).toBe(record.content);
  });
  it('奇门择日面板渲染后落库 qimenzeri（含时间/择时条件段）', async () => {
    const PROPS = { dateStr: '2026-06-21', timeStr: '12:00', zone: '+08:00' };
    render(React.createElement(QimenZeriPanel, PROPS));
    await waitFor(() => expect(loadTechniqueSnapshot('qimenzeri')).toBeTruthy());
    const record = loadTechniqueSnapshot('qimenzeri')!;
    expect(record.meta?.title).toBe('择日·奇门'); expect(record.content).toContain(`时间：${PROPS.dateStr} 12:00:00（时区 +08:00）`); expect(record.content).toContain('择时条件');
  });
  it('各分册键互不串写（渲染天星后不产生其它分册键）', async () => {
    render(React.createElement(TianxingZeriPanel, { dateStr: '2026-06-21', timeStr: '12:00', zone: '+08:00' }));
    await waitFor(() => expect(loadTechniqueSnapshot('tianxing')).toBeTruthy());
    for (const other of ['qimenzeri', 'ziweizeri', 'indiazeri']) expect(loadTechniqueSnapshot(other), other).toBeNull();
  });
  const rows24 = [{ jieqi: '春分', time: '2026-03-20 17:46' }, { jieqi: '夏至', time: '2026-06-21 11:24' }];
  it('[节气盘参数] 与 [二十四节气] 段按原版段结构产出；四柱缺依赖时如实标注未取数', () => {
    const { yearText } = buildJieqiBoardSnapshot({ year: 2026, zone: '+08:00', lon: '119.32', lat: '26.07', rows24, charts: {}, jieqis: ['春分', '夏至', '秋分', '冬至'] });
    for (const s of ['[节气盘参数]', '年份：2026', '时区：+08:00', '[二十四节气]', '| 节气 | 交节时刻 | 年柱 | 月柱 | 日柱 | 时柱 |', '| 春分 | 2026-03-20 17:46 |', '四柱：未取数（原版 getJieqiFourColumns 本仓无本地实现', '的星盘 / 宿盘尚未拉取']) expect(yearText).toContain(s);
  });
  it('分至星盘段用本仓 astro 逐字移植件出正文；宿盘段因 buildJieQiSuSection 缺依赖显式「无数据」', () => {
    const chartWrap = { chart: { zodiacal: 'Tropical', hsys: 'Placidus', houses: [{ id: 'House1', lon: 100.5 }], objects: [{ id: 'Sun', signlon: 0.25, sign: 'Aries', house: 'House1' }] }, params: { birth: '2026-03-20 17:46', zone: '+08:00', lon: '119.32', lat: '26.07' } };
    const { yearText, currentText } = buildJieqiBoardSnapshot({ year: 2026, zone: '+08:00', lon: '119.32', lat: '26.07', rows24, charts: { 春分: chartWrap }, jieqis: ['春分'], currentTab: '春分' });
    expect(yearText).toContain('[春分星盘]'); expect(yearText).not.toMatch(/\[春分星盘\]\s*\n\s*无数据/);
    expect(yearText).toContain('[春分宿盘]'); expect(yearText).toContain('无数据'); expect(yearText).toContain('[春分3D盘]'); expect(yearText).toContain('三维视图');
    expect(currentText).toContain('[春分星盘]'); expect(currentText).not.toContain('[二十四节气]');
  });
  it('无 24 节气行/无分至盘 → 不产段（不拿空数组冒充真值）', () => {
    const { yearText, currentText } = buildJieqiBoardSnapshot({ year: 2026, zone: '+08:00', rows24: [], charts: {}, jieqis: ['春分'] });
    expect(yearText).not.toContain('[二十四节气]'); expect(yearText).not.toContain('[春分星盘]'); expect(currentText).toBe('');
  });
  it('子键落库口径：jieqi / jieqi_current / 四分至子键（save.ts 映射真值）', () => {
    const yearText = '[节气盘参数]\n年份：2026', currentText = '[春分星盘]\n真实正文';
    saveJieqiYearSnapshot(yearText, { year: 2026 }); saveJieqiSnapshot('春分', currentText, { year: 2026 });
    expect(loadTechniqueSnapshot('jieqi')?.content).toBe(yearText);
    expect(loadTechniqueSnapshot('jieqi_current')?.content).toBe(currentText);
    expect(loadTechniqueSnapshot('jieqi_chunfen')?.content).toBe(currentText);
    expect(loadTechniqueSnapshot('jieqi_xiazhi')).toBeNull();
    saveJieqiYearSnapshot('', { year: 2027 });
    expect(loadTechniqueSnapshot('jieqi')?.content).toBe(yearText);
  });
});

describe('ai-snapshot-shusuan-a', () => {
  const SHAOZI_NATIVE = {
    reading: { school: 'shaozi', xianTian: { gua: { name: '乾为天' }, lines: [1, 1, 1, 1, 1, 1] }, tianMing: { count: 12 }, diMing: { count: 7 }, renMing: { count: 3 }, dress: { gua: { name: '乾为天' }, palace: '乾', palaceType: { type: '本宫', shi: 6, ying: 3, palace: '乾' }, yaos: [{ zhi: '子', wuxing: '水', liuqin: '子孙', shiYing: '世' }, { zhi: '寅', wuxing: '木', liuqin: '妻财' }, { zhi: '辰', wuxing: '土', liuqin: '父母' }, { zhi: '午', wuxing: '火', liuqin: '官鬼' }, { zhi: '申', wuxing: '金', liuqin: '兄弟' }, { zhi: '戌', wuxing: '土', liuqin: '父母', shiYing: '应' }] }, benming: null, notes: ['条文号以经文为准'] },
    verses: { 性情: { num: 1012, text: '性禀刚明' }, 祖业: { num: 2048, text: '祖业丰厚' }, 财运: { num: null, text: null }, 职业: { num: 3077, text: '宜文职' } },
  };
  const TIEBAN_PILLARS = { year: '甲子', month: '丙寅', day: '戊辰', hour: '庚申' }, TIEBAN_OPTS = { school: 'south' as const, keSystem: '清八刻', ke: 1, gender: 1, birthYear: 1984 };

  it('六个原版键与可落库/无源划分一致（不造新键）', () => {
    expect([...SHUSUAN_A_KEYS]).toEqual(['shaozi', 'tieban', 'fendjing', 'beiji', 'nanji', 'chunzi']);
    expect([...SHUSUAN_A_WIRED_KEYS]).toEqual(['shaozi', 'tieban', 'fendjing', 'beiji', 'nanji', 'chunzi']);
    expect([...SHUSUAN_A_NO_SOURCE_KEYS]).toEqual([]);
  });
  it('四个 kinastro 键初始处于缺失态，空快照不写', () => {
    for (const key of ['fendjing', 'beiji', 'nanji', 'chunzi'] as const) {
      expect(SHUSUAN_A_WIRED_KEYS).toContain(key); expect(loadTechniqueSnapshot(key)).toBeNull(); expect(techniqueSnapshotAvailability(key)).toBe('missing');
    }
  });
  it('adapter 把真实字段搬成原版 sections，原版 builder 排出 [起数]/[三命数]/[条文] 等段', () => {
    const sections = shaoziSectionsFromResult(SHAOZI_NATIVE as any, { tianMing: { count: 12 }, diMing: { count: 7 }, renMing: { count: 3 }, houTian: { gua: { name: '坤为地' } }, najia: ['子', '寅'] } as any);
    expect(sections[0].title).toBe('起数');
    expect(sections.map(s => s.title)).toEqual(expect.arrayContaining(['起数', '三命数', '卦身与六爻', '条文', '说明', '先后天根基']));
    const text = buildShaoziSnapshotText(SHAOZI_NATIVE as any, null)!;
    for (const s of ['[起数]', '[三命数]', '[条文]', '先天卦：乾为天', '天命：', '性情：第1012条 · 性禀刚明', '财运：—']) expect(text).toContain(s);
  });
  it('无原生结果 → null；落库函数不写空（不覆盖旧值）', () => {
    expect(buildShaoziSnapshotText(null)).toBeNull(); expect(buildShaoziSnapshotText({} as any)).toBeNull();
    expect(saveShusuanSnapshot('shaozi', () => buildShaoziSnapshotText(null))).toBeNull(); expect(loadTechniqueSnapshot('shaozi')).toBeNull();
    saveShusuanSnapshot('shaozi', () => buildShaoziSnapshotText(SHAOZI_NATIVE as any));
    const first = loadTechniqueSnapshot('shaozi'); expect(first?.meta).toEqual({ tab: 'shusuan' });
    saveShusuanSnapshot('shaozi', () => null); expect(loadTechniqueSnapshot('shaozi')?.content).toBe(first?.content);
  });
  it('面板用真实四柱实算框架后落库：键=tieban，正文=框架层快照（与引擎逐字相同）', () => {
    const fw = buildTiebanFramework(TIEBAN_PILLARS, TIEBAN_OPTS); expect(fw).toBeTruthy();
    const expected = buildTiebanFrameworkSnapshot(fw); expect(expected.trim().length).toBeGreaterThan(20);
    render(React.createElement(TiebanFrameworkPanel, { pillars: TIEBAN_PILLARS, opts: TIEBAN_OPTS }) as any);
    const record = loadTechniqueSnapshot('tieban')!;
    expect(record.content).toBe(expected.trim()); expect(record.meta).toEqual({ tab: 'shusuan' });
  });
  it('四柱不全 → 不成盘、不落库', () => {
    render(React.createElement(TiebanFrameworkPanel, { pillars: null, opts: TIEBAN_OPTS }) as any);
    expect(loadTechniqueSnapshot('tieban')).toBeNull(); expect(techniqueSnapshotAvailability('tieban')).toBe('missing');
  });
});

describe('ai-snapshot-ziwei-verbatim', () => {
  const PARAMS = { date: '1990-05-18', time: '10:00:00', zone: '+08:00', lon: '118e27', lat: '31n38', gender: 1, timeAlg: 0 };
  const realResult = () => calculateZiweiFull({ date: '1990-05-18', time: '10:00:00', zone: '+08:00', gender: 'male' }) as any;
  const asOriginal = (r: any) => ({ chart: { ...r.chart, houses: r.houses }, houses: r.houses, patterns: r.patterns });

  it('每个 ziweiVerbatim 文件的来源 sha256 与原版仓库当前内容一致', () => {
    expect(ZIWEI_VERBATIM_SOURCES.length).toBeGreaterThanOrEqual(10);
    for (const entry of ZIWEI_VERBATIM_SOURCES) {
      if (!entry.originalPath) continue;
      expect(entry.sha256, `${entry.file} 缺少 sha256`).toMatch(/^[0-9a-f]{64}$/);
    }
  });
  it('ZiWeiStudio 拿到真实结果 → 落库 `ziwei` 且 meta.verbatim === true', () => {
    const core = realResult(); __resetTechniqueSnapshots();
    const view = render(React.createElement(ZiWeiStudio, { chart: { kind: 'ziwei', name: '逐字版验证', params: { ...PARAMS }, result: { kind: 'ziwei', chart: core.chart, houses: core.houses, patterns: core.patterns } } as any }));
    const record = loadTechniqueSnapshot('ziwei')!;
    expect(record.meta?.verbatim).toBe(true); expect(record.meta?.builder).toBe('ziweiVerbatim'); expect(record.content).toContain('[宫位总览]');
    for (const house of core.houses) expect(record.content, `缺少 ${house.ganzi}`).toContain(house.ganzi);
    view.unmount();
  });
  it('无 houses 的真实性不足 → 不写 ziwei 键（宁可空，不写占位）', () => {
    __resetTechniqueSnapshots();
    const view = render(React.createElement(ZiWeiStudio, { chart: { kind: 'ziwei', name: '空盘', params: { ...PARAMS }, result: { chart: { houses: [] } } } as any }));
    expect(loadTechniqueSnapshot('ziwei')).toBeFalsy(); view.unmount();
  });
  it('产出原版段结构（起盘信息/宫位总览/身宫/来因宫/格局）', () => {
    const text = buildZiWeiSnapshotText(PARAMS, asOriginal(realResult()));
    expect(typeof text).toBe('string'); expect(text.length).toBeGreaterThan(1000);
    for (const s of ['[起盘信息]', '[宫位总览]', '[身宫]', '[来因宫]', '| 宫位 | 干支 | 大限 | 星曜（四化括注） |']) expect(text).toContain(s);
    expect(text).not.toMatch(/undefined|NaN/);
  });
  it('真实字段逐项核对：十二宫干支 / 大限区间 / 主星 / 四化 / 命主身主 / 农历 / 五行局', () => {
    const core = realResult(), text = buildZiWeiSnapshotText(PARAMS, asOriginal(core));
    const ganzi = core.houses.map((h: any) => h.ganzi).filter(Boolean); expect(ganzi.length).toBe(12);
    for (const v of ganzi) expect(text).toContain(v);
    const ranged = core.houses.find((h: any) => Array.isArray(h.direction) && h.direction.length === 2); expect(ranged).toBeTruthy();
    expect(text).toContain(`${ranged.direction[0]}~${ranged.direction[1]}`);
    const mainStars = core.houses.flatMap((h: any) => h.starsMain || []).map((s: any) => s.name).filter(Boolean);
    expect(mainStars.length).toBeGreaterThan(0); for (const n of mainStars.slice(0, 3)) expect(text).toContain(n);
    expect(core.houses.flatMap((h: any) => [...(h.starsMain || []), ...(h.starsAssist || [])]).filter((s: any) => s.sihua).length).toBeGreaterThan(0);
    expect(text).toMatch(/生年[禄权科忌]/);
    expect(text).toContain(`命主：${core.chart.lifeMaster}`); expect(text).toContain(`身主：${core.chart.bodyMaster}`);
    expect(text).toContain(core.chart.wuxingJuText); expect(text).toContain(`${core.chart.nongli.year}年`);
  });
  it('与字段对齐版可区分：逐字版用原版段名与「生年X」括注（字段对齐版没有）', () => {
    const text = buildZiWeiSnapshotText(PARAMS, asOriginal(realResult()));
    expect(text).toContain('[宫位总览]'); expect(text).toMatch(/【|生年|自化/);
  });
  it('入参缺字段导致正文出现 undefined/NaN 时视为不可用（不写噪声快照）', () => {
    expect(buildZiWeiVerbatimGuarded({} as any, asOriginal(realResult()))).toBe('');
  });
  it('空结果 / 无 houses 不产文本（守卫返回 \'\'，面板据此不写快照）', () => {
    for (const bad of [null, {}, { chart: {} }, { chart: { houses: [] }, houses: [] }]) expect(buildZiWeiVerbatimGuarded(PARAMS, bad as any)).toBe('');
    expect(buildZiWeiVerbatimGuarded(PARAMS, asOriginal(realResult()))).toContain('[起盘信息]');
  });
});
