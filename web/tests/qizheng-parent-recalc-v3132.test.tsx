import React, { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { guolaoFullFixture, guolaoTestBasis } from './fixtures/qizheng-full-v3132-fixture';

const api = vi.hoisted(() => ({ calculate: vi.fn(), rpc: vi.fn(), publicApi: vi.fn() }));
vi.mock('../src/api', async importOriginal => ({ ...(await importOriginal<any>()), publicApi: api.publicApi }));
vi.mock('../src/platform/tauriBridge', async importOriginal => ({
  ...(await importOriginal<any>()), calculateChartNative: api.calculate, invokeUniversalBackendRpc: api.rpc,
}));
vi.mock('../src/renderers/qizheng/QiZhengSettingsSidebar', () => ({ QiZhengSettingsSidebar: ({ fields, onFieldsChange }: any) => <div>
  <div data-testid="settings">{JSON.stringify(fields)}</div>
  <button onClick={() => onFieldsChange({ guolaoLifeMode: 'yumao' })}>改命度</button>
  <button onClick={() => onFieldsChange({ doubingSu28: 4 })}>改宿度</button>
  <button onClick={() => onFieldsChange({ latitude: '' })}>清空纬度</button>
  <button onClick={() => onFieldsChange({ latitude: 30 })}>填写纬度</button>
</div> }));
vi.mock('../src/renderers/qizheng/QiZhengMoiraWheel', () => ({ QiZhengMoiraWheel: ({ chart }: any) => <div data-testid="wheel">{chart?.marker || ''}</div> }));
vi.mock('../src/renderers/qizheng/QiZhengVerticalWheel', () => ({ QiZhengVerticalWheel: () => <div data-testid="legacy-wheel">坚七政盘</div> }));
import { QiZhengStudio } from '../src/renderers/qizheng/QiZhengStudio';
import { useTechniqueCalculation } from '../src/hooks/useTechniqueCalculation';
import { COMPLETE_MODULE_DIRECTORY } from '../src/components/moduleForm/completeModuleDirectory';
import { chartZoneCurrentCivil } from '../src/renderers/astroOriginalRadixParams';

const legacy = { qizheng: { chart: {}, planets: [], houses: [], dasha: { periods: [] } } };
const initialChart = { kind: 'qizhengkin', name: '合成样本', params: { ...guolaoTestBasis, gender: 'female' }, result: legacy };
const noOp = () => {};
function Harness({ startChart = initialChart }: { startChart?: any }) {
  const [chart, setChart] = useState<any>(startChart);
  const calculation = useTechniqueCalculation({
    modules: COMPLETE_MODULE_DIRECTORY, chart, activeProfile: { ...guolaoTestBasis, name: '合成样本', gender: 'female' } as any,
    setKind: noOp, setMobileView: noOp, setShowTimeEdit: noOp, setCoordinatesCollapsed: noOp,
    setWorkspaceWide: noOp, setNotice: noOp, openResult: setChart,
  });
  return <QiZhengStudio chart={chart} result={chart.result}
    onRecalculate={params => calculation.triggerTechnique('qizhengkin', params, undefined, { force: true })}
    onRecalculateCancel={() => { calculation.calculateEpoch.current++; calculation.setCalculating(false); }} />;
}
function deferred<T>() { let resolve!: (value: T) => void; const promise = new Promise<T>(yes => { resolve = yes; }); return { promise, resolve }; }

beforeEach(() => {
  api.calculate.mockReset(); api.rpc.mockReset(); api.publicApi.mockReset();
  api.calculate.mockImplementation(({ params }: any) => {
    const result = guolaoFullFixture();
    return Promise.resolve({ result: { ...result, chart: { ...result.chart, marker: params.predictive ? 'transit' : `${params.guolaoLifeMode}-${params.doubingSu28}` } } });
  });
});
afterEach(cleanup);

describe('七政工作台重算参数回传', () => {
  it('快速更改两项后只接受最新父级结果，并保留完整盘口径', async () => {
    const pending = [deferred<any>(), deferred<any>()];
    api.publicApi.mockImplementationOnce(() => pending[0].promise).mockImplementationOnce(() => pending[1].promise);
    render(<Harness />);
    expect(await screen.findByText('asc-0')).toBeTruthy();
    fireEvent.click(screen.getByText('改命度'));
    fireEvent.click(screen.getByText('改宿度'));
    await waitFor(() => expect(api.publicApi).toHaveBeenCalledTimes(2));
    expect(await screen.findByText('yumao-4')).toBeTruthy();
    const second = api.publicApi.mock.calls[1][2].params;
    expect(second).toMatchObject({ guolaoLifeMode: 'yumao', doubingSu28: 4, gender: 'female', latitude: 39.9 });
    await act(async () => pending[1].resolve({ result: legacy }));
    await waitFor(() => expect(screen.getByTestId('settings')).toHaveTextContent('"doubingSu28":4'));
    await act(async () => pending[0].resolve({ result: legacy }));
    expect(screen.getByTestId('settings')).toHaveTextContent('"guolaoLifeMode":"yumao"');
    expect(screen.getByTestId('settings')).toHaveTextContent('"doubingSu28":4');
    expect(screen.getByTestId('wheel')).toHaveTextContent('yumao-4');
  });

  it('坚七政设置改变时等待同参结果，不展示旧契约盘', async () => {
    const pending = deferred<any>();
    api.publicApi.mockReturnValueOnce(pending.promise);
    render(<Harness startChart={{ ...initialChart, params: { ...initialChart.params, chartStyle: 'qizhengkin' } }} />);
    expect(screen.getByTestId('legacy-wheel')).toBeTruthy();
    fireEvent.click(screen.getByText('改命度'));
    await waitFor(() => expect(api.publicApi).toHaveBeenCalledTimes(1));
    expect(screen.queryByTestId('legacy-wheel')).toBeNull();
    expect(screen.getByText('正在计算坚七政…')).toBeTruthy();
    await act(async () => pending.resolve({ result: legacy }));
    expect(await screen.findByTestId('legacy-wheel')).toBeTruthy();
    expect(screen.getByTestId('settings')).toHaveTextContent('"guolaoLifeMode":"yumao"');
  });

  it('清空必填项后，先前在途的父级结果不能恢复旧输入', async () => {
    const pending = deferred<any>();
    api.publicApi.mockReturnValueOnce(pending.promise);
    render(<Harness />);
    await screen.findByText('asc-0');
    fireEvent.click(screen.getByText('改命度'));
    await waitFor(() => expect(api.publicApi).toHaveBeenCalledTimes(1));
    fireEvent.click(screen.getByText('清空纬度'));
    expect(screen.getByRole('alert')).toHaveTextContent('请填写完整出生时间、时区和地点');
    await act(async () => pending.resolve({ result: legacy }));
    expect(screen.getByTestId('settings')).toHaveTextContent('"latitude":""');
    expect(screen.getByRole('alert')).toHaveTextContent('请填写完整出生时间、时区和地点');
  });

  it('果老流年使用本盘时区此刻，不受坚七政存档流年选项影响', async () => {
    const chart = { ...initialChart, params: { ...initialChart.params, options: { transitMode: 'none', transitDate: '1981-10-08' } } };
    const view = render(<QiZhengStudio chart={chart} result={legacy} />);
    await screen.findByText('asc-0');
    expect(screen.getByRole('button', { name: '关流年' })).toHaveAttribute('aria-pressed', 'true');
    const currentYear = Number(chartZoneCurrentCivil(new Date(), guolaoTestBasis.zone).date.slice(0, 4));
    const predictions = () => api.calculate.mock.calls.map(call => call[0]).filter(payload => payload.params.predictive);
    await waitFor(() => expect(predictions().at(-1)?.params.date).toMatch(new RegExp(`^${currentYear}-`)));
    fireEvent.click(screen.getByRole('button', { name: '下一流年' }));
    await waitFor(() => expect(predictions().at(-1)?.params.date).toMatch(new RegExp(`^${currentYear + 1}-`)));
    view.rerender(<QiZhengStudio chart={{ ...chart, params: { ...chart.params,
      options: { transitMode: 'custom', transitDate: '1983-10-08' } } }} result={legacy} />);
    expect(predictions().at(-1)?.params.date).toMatch(new RegExp(`^${currentYear + 1}-`));
    expect(screen.getByRole('button', { name: '关流年' })).toBeTruthy();
  });

  it('清空必填坐标时保留输入并停止请求，补齐后按新坐标回传', async () => {
    api.publicApi.mockResolvedValue({ result: legacy });
    render(<Harness />);
    await screen.findByText('asc-0');
    fireEvent.click(screen.getByText('清空纬度'));
    expect(screen.getByRole('alert')).toHaveTextContent('请填写完整出生时间、时区和地点');
    expect(api.publicApi).not.toHaveBeenCalled();
    expect(screen.getByTestId('settings')).toHaveTextContent('"latitude":""');
    fireEvent.click(screen.getByText('填写纬度'));
    await waitFor(() => expect(api.publicApi).toHaveBeenCalledTimes(1));
    expect(api.publicApi.mock.calls[0][2].params.latitude).toBe(30);
    await waitFor(() => expect(screen.getByTestId('settings')).toHaveTextContent('"latitude":30'));
  });
});
