import React from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { chooseSelectOption, chooseSelectValue } from './helpers/select';

const api = vi.hoisted(() => ({ calculate: vi.fn() }));
vi.mock('../src/platform/tauriBridge', () => ({ calculateChartNative: api.calculate, invokeUniversalBackendRpc: vi.fn() }));
vi.mock('../src/renderers/qizheng/QiZhengMoiraWheel', () => ({ QiZhengMoiraWheel: ({ chart, onAgeClick }: any) => <div>测试轮盘<output aria-label="命度坐标">{chart.lifeLongitude}</output><button onClick={() => onAgeClick(2005)}>测试百六限龄</button></div> }));
import { QiZhengStudio } from '../src/renderers/qizheng/QiZhengStudio';

const basis = { date: '1990-01-01', time: '12:00:00', zone: '+08:00', latitude: 31, longitude: 121,
  options: { doubingSu28: 4, siderealAyanamsa: 'lahiri' } };
const chartResult = { chart: { displayCoord: 'ecliptic',
  fixedStarSu28: Array.from({ length: 28 }, (_, i) => ({ name: `宿${i}`, lon: i * 10, ra: i * 10 })),
  objects: [{ id: 'Asc', lon: 10, ra: 12, eastPointLon: 35 }, { id: 'LifeMasterDeg74', lon: 100, ra: 102 },
    { id: 'Sun', lon: 20, ra: 20, lonspeed: 1 }] } };
const calls = () => api.calculate.mock.calls.map(([payload]) => payload);

beforeEach(() => { api.calculate.mockReset(); api.calculate.mockResolvedValue({ result: chartResult }); });
afterEach(() => { cleanup(); });

it('赤仪上升可取东点，黄仪仍取上升黄经，切换不重算星历', async () => {
  api.calculate.mockResolvedValue({ result: { chart: { ...chartResult.chart, displayCoord: 'equatorial' } } });
  render(<QiZhengStudio chart={{ params: { ...basis, options: {} }, result: {} }} />);
  await screen.findByText('测试轮盘');
  expect(screen.getByLabelText('命度坐标')).toHaveTextContent('12');
  const before = calls().length;
  chooseSelectValue('上升取法', 'classic');
  expect(screen.getByLabelText('命度坐标')).toHaveTextContent('35');
  expect(calls()).toHaveLength(before);
});

it('宿度制只发送适用的推变法、古宿岁差和回归锚点', async () => {
  render(<QiZhengStudio chart={{ params: basis, result: {} }} />);
  await screen.findByText('测试轮盘');
  expect(screen.getByRole('combobox', { name: '报时星' })).toBeDisabled();
  chooseSelectValue('宿度制', '6');
  chooseSelectValue('推变法', 'huiyuan');
  chooseSelectValue('古宿岁差', '1');
  const natal = () => calls().filter(payload => !payload.params.predictive).at(-1)?.params;
  await waitFor(() => expect(natal()).toMatchObject({ doubingSu28: 6, guolaoTuibianMethod: 'huiyuan', guolaoGufaPrecess: 1 }));
  chooseSelectValue('宿度制', '8');
  expect(screen.queryByRole('combobox', { name: '推变法' })).toBeNull();
  chooseSelectValue('回归锚点', 'chunfen');
  await waitFor(() => expect(natal()).toMatchObject({ doubingSu28: 8, guolaoEqTropicalAnchor: 'chunfen' }));
  expect(natal()).not.toHaveProperty('guolaoTuibianMethod');
  expect(natal()).not.toHaveProperty('guolaoGufaPrecess');
});

it('流派套用原版的成组口径，调整关联选项后回到自定', async () => {
  render(<QiZhengStudio chart={{ params: { ...basis, options: {} }, result: {} }} />);
  await screen.findByText('测试轮盘');
  expect(screen.getByRole('combobox', { name: '流派预设' })).toHaveTextContent('自定');
  chooseSelectValue('流派预设', 'guolao');
  expect(screen.getByRole('combobox', { name: '流派预设' })).toHaveTextContent('果老星宗');
  expect(screen.getByRole('combobox', { name: '行运法' })).toHaveTextContent('洞微大限');
  expect(screen.getByRole('combobox', { name: '命主取法' })).toHaveTextContent('贬宫主专度主');
  await waitFor(() => expect(calls().filter(payload => !payload.params.predictive).at(-1)?.params)
    .toMatchObject({ guolaoLifeMode: 'yumao', guolaoBodyMode: 'taiyin', doubingSu28: 2, trueSolarTime: 'true' }));
  chooseSelectValue('命主取法', 'gong');
  expect(screen.getByRole('combobox', { name: '流派预设' })).toHaveTextContent('自定');
});

it('恒星岁差在恒星宿度制中可选并用于七政起盘', async () => {
  render(<QiZhengStudio chart={{ params: basis, result: {} }} />);
  await screen.findByText('测试轮盘');
  expect(screen.getByRole('combobox', { name: '恒星岁差' })).toHaveTextContent('郑式(默认)');
  expect(calls().find(payload => !payload.params.predictive)?.params).not.toHaveProperty('siderealAyanamsa');
  chooseSelectOption('恒星岁差', 'Raman');
  await waitFor(() => expect(calls().filter(payload => !payload.params.predictive).at(-1)?.params.siderealAyanamsa).toBe('raman'));
  chooseSelectValue('宿度制', '2');
  expect(screen.queryByRole('combobox', { name: '恒星岁差' })).toBeNull();
  await waitFor(() => expect(calls().filter(payload => !payload.params.predictive).at(-1)?.params).not.toHaveProperty('siderealAyanamsa'));
});

it('流年可输入完整日期与时分秒，重算使用选择的流年时刻', async () => {
  render(<QiZhengStudio chart={{ params: basis, result: {} }} />);
  await screen.findByText('测试轮盘');
  fireEvent.doubleClick(screen.getByRole('button', { name: '七政流年时间' }));
  fireEvent.change(screen.getByRole('textbox', { name: '七政流年快捷时间' }), { target: { value: '20240315090512' } });
  await waitFor(() => expect(calls().filter(payload => payload.params.predictive).at(-1)?.params)
    .toMatchObject({ date: '2024-03-15', time: '09:05:12', zone: '+08:00' }));
  expect(screen.getByRole('button', { name: '七政流年时间' })).toHaveTextContent('2024-03-15 09:05:12');
  expect(calls().filter(payload => !payload.params.predictive).at(-1)?.params).toMatchObject({ date: '1990-01-01', time: '12:00:00' });
});

it('出生时间弹层先暂存，确认后才更新父盘和果老盘', async () => {
  const recalculate = vi.fn();
  render(<QiZhengStudio chart={{ params: basis, result: {} }} onRecalculate={recalculate} />);
  await screen.findByText('测试轮盘');
  const before = calls().filter(payload => !payload.params.predictive).length;
  fireEvent.click(screen.getByRole('button', { name: '七政时间' }));
  chooseSelectValue('分钟', '5');
  expect(recalculate).not.toHaveBeenCalled();
  expect(calls().filter(payload => !payload.params.predictive)).toHaveLength(before);
  expect(screen.getByRole('button', { name: '七政时间' })).toHaveTextContent('1990-01-01 12:05:00');
  fireEvent.click(within(screen.getByLabelText('七政时间编辑器')).getByRole('button', { name: '确定' }));
  expect(recalculate).toHaveBeenCalledWith(expect.objectContaining({ date: '1990-01-01', time: '12:05:00', zone: '+08:00' }));
  await waitFor(() => expect(calls().filter(payload => !payload.params.predictive).at(-1)?.params.time).toBe('12:05:00'));
});

it('流年时区独立于出生时区，编辑暂存并在确认后用于流年计算', async () => {
  render(<QiZhengStudio chart={{ params: basis, result: {} }} />);
  await screen.findByText('测试轮盘');
  fireEvent.doubleClick(screen.getByRole('button', { name: '七政流年时间' }));
  fireEvent.change(screen.getByRole('textbox', { name: '七政流年快捷时间' }), { target: { value: '20240315090512' } });
  await waitFor(() => expect(calls().filter(payload => payload.params.predictive).at(-1)?.params.date).toBe('2024-03-15'));
  const before = calls().filter(payload => payload.params.predictive).length;
  fireEvent.click(screen.getByRole('button', { name: '七政流年时间' }));
  chooseSelectOption('时区', '+02:00');
  expect(screen.getByRole('combobox', { name: '时区' })).toHaveTextContent('+02:00');
  expect(calls().filter(payload => payload.params.predictive)).toHaveLength(before);
  fireEvent.click(within(screen.getByLabelText('七政流年时间编辑器')).getByRole('button', { name: '确定' }));
  await waitFor(() => expect(calls().filter(payload => payload.params.predictive).at(-1)?.params)
    .toMatchObject({ date: '2024-03-15', time: '09:05:12', zone: '+02:00' }));
  expect(calls().filter(payload => !payload.params.predictive).at(-1)?.params.zone).toBe('+08:00');
});

it('点击百六限龄取该年七月一日正午，保留流年时区', async () => {
  render(<QiZhengStudio chart={{ params: basis, result: {} }} />);
  await screen.findByText('测试轮盘');
  fireEvent.click(screen.getByRole('button', { name: '七政流年时间' }));
  chooseSelectOption('时区', '+02:00');
  fireEvent.click(within(screen.getByLabelText('七政流年时间编辑器')).getByRole('button', { name: '确定' }));
  await waitFor(() => expect(calls().filter(payload => payload.params.predictive).at(-1)?.params.zone).toBe('+02:00'));
  fireEvent.click(screen.getByRole('button', { name: '测试百六限龄' }));
  await waitFor(() => expect(calls().filter(payload => payload.params.predictive).at(-1)?.params)
    .toMatchObject({ date: '2005-07-01', time: '12:00:00', zone: '+02:00' }));
  expect(screen.getByRole('button', { name: '七政流年时间' })).toHaveTextContent('2005-07-01 12:00:00');
});
