import { beforeEach, expect, it, vi } from 'vitest';
import { buildSavedJinkouContext } from '../src/ai/savedJinkouContext';
import { hasCaseTechniqueCalculation, prepareCaseTechniqueResults } from '../src/ai/caseTechniqueComputation';

const { calculate } = vi.hoisted(() => ({ calculate: vi.fn() }));
vi.mock('../src/platform/tauriBridge', async original => ({
  ...await original<typeof import('../src/platform/tauriBridge')>(), calculateChartNative: calculate,
}));

const calendar = { nongli: { birth: '2001-02-03 04:05:06', year: '辛巳', yearJieqi: '庚辰', month: '正月', day: '十一',
  time: '壬寅', monthGanZi: '己丑', dayGanZi: '丁酉', jiedelta: '小寒后第29天' },
  fourColumns: { year: { ganzi: '庚辰' }, month: { ganzi: '己丑' }, day: { ganzi: '丁酉' }, time: { ganzi: '壬寅' } } };
const birth = { date: '1980-06-12', time: '12:00:00', zone: '+08:00', latitude: 39.9, longitude: 116.4,
  cityName: '合成地点', gender: 'female', after23NewDay: false, lateZiHourUseNextDay: true };
const options = { difen: '申', yuejiang: '丑', zhanshi: '亥', timeBasis: 'direct', after23NewDay: false, lateZiHourUseNextDay: true,
  schoolYueJiang: 'jiaojie', schoolGuiTable: 'liuren', schoolGuiPan: 'tian', panShi: 'yin', soilChangSheng: 'yin',
  wuxingChoice: '土', topicKey: '', askKey: '', timeScope: 'default', shiJianKind: '', jinkouBirth: JSON.stringify(birth),
  diFenSource: 'zhi', diFenInput: '' };
const rows = ['人元', '贵神', '将神', '地分'].map((label, index) => ({ label, content: ['丁', '寅', '丑', '申'][index], ganZhi: ['丁', '甲寅', '乙丑', '申'][index], power: '土旺' }));
const saved = { recordType: 'case', kind: 'jinkou', name: '合成事盘', aiSource: { namespace: 'local', id: 'test' },
  params: { date: '2001-02-03', time: '04:05:06', zone: '+08:00', latitude: 39.9, longitude: 116.4,
    gender: 'male', options },
  result: { source: 'kinjinkou', dateStr: '2001-02-03', timeStr: '04:05:06', difen: '申', yuejiang: '丑', zhanshi: '亥',
    ganzhi: { year: '庚辰', month: '己丑', day: '丁酉', time: '壬寅' }, rows } };

beforeEach(() => {
  vi.resetAllMocks();
  calculate.mockImplementation(async request => request.name === '金口诀问测人'
    ? { result: { liureng: { fourColumns: { year: { ganzi: '庚申' } } } } }
    : request.kind === 'liureng-gods' ? { result: { liureng: calendar } }
    : { result: { chart: { isDiurnal: false } } });
});

it('使用存档的时地、流派、手动地分及问测人重新起课，并区分命主与问测人', async () => {
  const value = await buildSavedJinkouContext(saved);
  expect(value.status, value.content).toBe('ready');
  expect(value.content).toContain('按存档参数重新计算');
  expect(value.content).toContain('交节即换');
  expect(value.content).toContain('阴盘');
  expect(value.content).toContain('火土同宫');
  expect(value.content).toContain('地分：申');
  expect(value.content).toContain('选定月将：丑');
  expect(value.content).toContain('占时：亥');
  expect(value.content).toContain('问测人性别：女');
  expect(value.content).toContain('生年 庚申');
  expect(value.content).toContain('[金口诀四位]');
  expect(value.content).not.toMatch(/\bundefined\b|\bNaN\b/);
  expect(calculate).toHaveBeenCalledWith(expect.objectContaining({ name: '金口诀同课', kind: 'liureng-gods', params: expect.objectContaining({
    date: '2001-02-03', time: '04:05:06', options: expect.objectContaining({ timeAlg: 1, after23NewDay: false, lateZiHourUseNextDay: true }),
  }) }));
  expect(calculate).toHaveBeenCalledWith(expect.objectContaining({ name: '金口诀问测人', params: expect.objectContaining({ date: birth.date, gender: 'female' }) }));
  expect(hasCaseTechniqueCalculation(saved, ['jinkou'])).toBe(true);
  expect((await prepareCaseTechniqueResults(saved, ['jinkou'])).self.jinkou.status).toBe('ready');
});

it('旧盘流派未保存时只展示原存的四位，不伪称完整复算或采用当前全局设置', async () => {
  const legacy = { ...saved, params: { ...saved.params, options: {} } };
  const value = await buildSavedJinkouContext(legacy);
  expect(value.status, value.content).toBe('ready');
  expect(value.content).toContain('仅显示保存的四位');
  expect(value.content).toContain('流派');
  expect(value.content).toContain('甲寅');
  expect(value.content).not.toContain('[金口诀三盘]');
  expect(calculate).not.toHaveBeenCalled();
});

it('保存结果的时间、行结构、选项和问测人损坏时明确缺失，不用其他盘替代', async () => {
  expect((await buildSavedJinkouContext({ ...saved, result: { ...saved.result, dateStr: '2001-02-04' } })).status).toBe('missing');
  expect((await buildSavedJinkouContext({ ...saved, result: { ...saved.result, rows: rows.slice(0, 3) } })).status).toBe('missing');
  expect((await buildSavedJinkouContext({ ...saved, params: { ...saved.params, options: { ...options, panShi: 'unknown' } } })).status).toBe('missing');
  expect((await buildSavedJinkouContext({ ...saved, params: { ...saved.params, options: { ...options, jinkouBirth: '{bad' } } })).status).toBe('missing');
  const fallbackSchools = { ...options, schoolGuiTable: undefined, jinkouBirth: '{bad' };
  expect((await buildSavedJinkouContext({ ...saved, params: { ...saved.params, options: fallbackSchools } })).status).toBe('missing');
});

it('缺少部分流派字段时保留独立保存结果，不混入当前浏览器设置', async () => {
  const { schoolGuiTable: _missing, ...partial } = options;
  localStorage.setItem('horosa.jinkou.settings.v1', JSON.stringify({ schoolGuiTable: 'liuren' }));
  const value = await buildSavedJinkouContext({ ...saved, params: { ...saved.params, options: partial } });
  expect(value.status, value.content).toBe('ready');
  expect(value.content).toContain('仅显示保存的四位');
  expect(calculate).not.toHaveBeenCalled();
});

it('真太阳时跨日时核对计算时间，与保存值不一致则拒绝', async () => {
  const chart = { ...saved, params: { ...saved.params, time: '23:55:00', options: { ...options, timeBasis: 'trueSolar', jinkouBirth: '' } },
    result: { ...saved.result, dateStr: '2001-02-04', timeStr: '00:23:00', realSunTime: '2001-02-04 00:23:00' } };
  calculate.mockImplementation(async request => request.kind === 'liureng-gods'
    ? { result: { liureng: { ...calendar, nongli: { ...calendar.nongli, birth: '2001-02-04 00:23:00' } } } }
    : { result: { chart: { isDiurnal: false } } });
  const value = await buildSavedJinkouContext(chart);
  expect(value.status, value.content).toBe('ready');
  expect(value.content).toContain('真太阳时：2001-02-04 00:23:00');
  const wrong = { ...chart, result: { ...chart.result, timeStr: '00:24:00', realSunTime: '2001-02-04 00:24:00' } };
  expect((await buildSavedJinkouContext(wrong)).status).toBe('missing');
});

it('支持无秒数的起课时间，柱位不一致时只使用同课重算结果', async () => {
  const chart = { ...saved, params: { ...saved.params, time: '04:05', options: { ...options,
    schoolYueJiang: 'zhongqi', schoolGuiTable: 'shiwu', schoolGuiPan: 'di', panShi: 'yang', soilChangSheng: 'shen',
    jinkouBirth: '' } }, result: { ...saved.result, timeStr: '04:05:00', ganzhi: { ...saved.result.ganzhi, time: '甲子' } } };
  const result = await buildSavedJinkouContext(chart);
  expect(result.status, result.content).toBe('ready');
  expect(result.content).toContain('柱与保存结果不一致');
  expect(result.content).toContain('四柱：庚辰年 己丑月 丁酉日 壬寅时');
  expect(result.content).not.toContain('贵人体系：kinjinkou 贵人歌诀');
});

it('同课失败与取消时不给出陈旧盘面，地平缺失时标明按时支粗判', async () => {
  calculate.mockRejectedValueOnce(Error('计算服务不可用'));
  expect((await buildSavedJinkouContext(saved)).status).toBe('missing');
  calculate.mockImplementation(async request => request.kind === 'astrology' ? Promise.reject(Error('地平不可用'))
    : request.name === '金口诀问测人' ? { result: { liureng: { fourColumns: { year: { ganzi: '庚申' } } } } }
    : { result: { liureng: calendar } });
  const fallback = await buildSavedJinkouContext(saved);
  expect(fallback.status, fallback.content).toBe('ready');
  expect(fallback.content).toContain('按时支粗判');
  let release!: (value: unknown) => void;
  calculate.mockImplementation(request => request.name === '金口诀同课' && request.kind === 'liureng-gods'
    ? new Promise(resolve => { release = resolve; }) : Promise.resolve({ result: {} }));
  const controller = new AbortController();
  const onProgress = vi.fn();
  const pending = prepareCaseTechniqueResults(saved, ['jinkou'], { signal: controller.signal, onProgress });
  await vi.waitFor(() => expect(release).toBeTypeOf('function'));
  controller.abort(); release({ result: { liureng: calendar } });
  await expect(pending).rejects.toThrow(/取消/);
  expect(onProgress).not.toHaveBeenCalled();
});
