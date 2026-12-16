import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AIPanel } from '../src/AIPanel';
import { pairComputationSignature } from '../src/ai/pairContext';
import { getDefaultCustomConfig, saveStoredCustomConfig, setStoredAiMode, streamChatCompletion } from '../src/aiModelService';
import { closeAiTechniqueDetails, openAiTechniqueDetails } from './helpers/aiWorkspaceNavigation';

const { prepareAnnual, preparePair, getLocal, listLocal } = vi.hoisted(() => ({ prepareAnnual: vi.fn(), preparePair: vi.fn(), getLocal: vi.fn(), listLocal: vi.fn() }));
vi.mock('../src/archive/repository', () => ({ archiveRepository: { getLocal, listLocal } }));
vi.mock('../src/ai/annualContext', async (original) => ({ ...await original<typeof import('../src/ai/annualContext')>(), prepareAnnualContext: prepareAnnual }));
vi.mock('../src/ai/pairComputation', async (original) => ({ ...await original<typeof import('../src/ai/pairComputation')>(), preparePairTechniqueResults: preparePair }));
vi.mock('../src/aiModelService', async (original) => ({ ...await original<typeof import('../src/aiModelService')>(), streamChatCompletion: vi.fn(async () => '流年回答') }));

const self = { id: 'self', kind: 'astrology', name: '张三', params: { date: '1990-05-18', time: '10:00:00', zone: '+08:00', latitude: 31, longitude: 121 }, result: { objects: {} } };
const partner = { ...self, id: 'partner', name: '李四', params: { ...self.params, date: '1992-03-07' } };
const input = () => screen.getByRole('textbox', { name: '输入研判问题' });
function send(text: string) { fireEvent.change(input(), { target: { value: text } }); fireEvent.click(screen.getByRole('button', { name: '发送消息' })); }

beforeEach(() => {
  localStorage.clear(); vi.clearAllMocks();
  setStoredAiMode('custom');
  saveStoredCustomConfig(getDefaultCustomConfig());
  listLocal.mockResolvedValue([{ id: 'partner', name: '李四', recordType: 'chart', chart: { kind: 'astrology', params: partner.params } }]);
  getLocal.mockResolvedValue({ id: 'partner', name: '李四', recordType: 'chart', chart: partner });
  preparePair.mockImplementation(async (a,b,keys) => ({ signature: pairComputationSignature(a,b,keys), self: {}, partner: {}, relationships: [] }));
  prepareAnnual.mockImplementation(async (_chart, year) => ({ text: `真实八字与紫微目标年 ${year} 独立结果`, readyYears: 2 }));
});

describe('/流年 单次上下文', () => {
  it('核对实际发送的流年时点和技法片段，刷新后仍能打开', async () => {
    localStorage.setItem('xuanyu.ai.mode', 'custom');
    localStorage.setItem('xuanyu.ai.custom_config', JSON.stringify({
      ...getDefaultCustomConfig(), endpoint: 'https://annual-fixture.test/v1', model: 'annual-fixture',
    }));
    prepareAnnual.mockResolvedValueOnce({ text: '【流年请求】目标年 2027\n\n【紫微斗数】\n[流年]\n目标年：2027（丁未）\n流年命宫：迁移宫', readyYears: 1 });
    vi.mocked(streamChatCompletion).mockImplementationOnce(async request => {
      request.beforeDispatch?.();
      const marker = request.messages[0].content.match(/【依据:[a-f0-9]+-[0-9]+】 紫微斗数/)?.[0].split(' ')[0];
      expect(marker).toBeDefined();
      return `可从迁移宫核对 ${marker}。`;
    });
    const initial = render(<AIPanel currentChart={self as any} />);
    send('/流年 2027');
    await screen.findByRole('link', { name: '依据 1' });
    initial.unmount();
    render(<AIPanel currentChart={partner as any} />);
    fireEvent.click(await screen.findByRole('link', { name: '依据 1' }));
    expect(await screen.findByRole('dialog', { name: '回答依据' })).toHaveTextContent('本机排盘结果 · 紫微斗数');
    expect(screen.getByText(/目标年：2027（丁未）/)).toHaveTextContent('流年命宫：迁移宫');
  });
  it('只为这一轮挂载指定年份的八字和紫微，保留会话技法与已挂对方', async () => {
    render(<AIPanel session={null} currentChart={self as any} />);
    const d1 = await openAiTechniqueDetails(false);
    await within(within(d1).getByLabelText('合盘对方')).findByRole('option', { name: /李四/ });
    fireEvent.change(within(d1).getByLabelText('合盘对方'), { target: { value: 'local:partner' } });
    await closeAiTechniqueDetails();
    fireEvent.change(input(), { target: { value: '/流年 2027年' } });
    await waitFor(() => expect(screen.getByRole('button', { name: '发送消息' })).not.toBeDisabled());
    fireEvent.click(screen.getByRole('button', { name: '发送消息' }));
    await waitFor(() => expect(streamChatCompletion).toHaveBeenCalledTimes(1));
    expect(prepareAnnual).toHaveBeenCalledWith(expect.objectContaining({ id: 'self' }), 2027, expect.any(AbortSignal));
    const payload = JSON.stringify(vi.mocked(streamChatCompletion).mock.calls[0][0].messages);
    expect(payload).toContain('真实八字与紫微目标年 2027 独立结果');
    expect(payload).not.toContain('本人「张三」与对方「李四」');
    expect(await screen.findByText('本轮关联：本人 张三')).toBeVisible();
    const d2 = await openAiTechniqueDetails(false);
    expect(within(d2).getByLabelText('合盘对方')).toHaveValue('local:partner');
    expect(within(d2).getByText(/已勾选 4 门/)).toBeVisible();
  });

  it('年份不合法或目标年没有任何真实结果时不发送', async () => {
    render(<AIPanel session={null} currentChart={self as any} />);
    send('/流年 不明年份');
    await screen.findByText(/请输入.*年份/);
    expect(prepareAnnual).not.toHaveBeenCalled();
    prepareAnnual.mockResolvedValueOnce({ text: '超出范围，未提供', readyYears: 0 });
    send('/流年 2300');
    await screen.findByText(/没有可用的目标年流年/);
    expect(streamChatCompletion).not.toHaveBeenCalled();
  });

  it('计算过程中修改输入会取消旧请求，不发送或覆盖新问题', async () => {
    let resolve!: (value: { text: string; readyYears: number }) => void;
    prepareAnnual.mockReturnValue(new Promise(r => { resolve = r; }));
    render(<AIPanel session={null} currentChart={self as any} />);
    send('/流年 2027');
    await waitFor(() => expect(prepareAnnual).toHaveBeenCalled());
    fireEvent.change(input(), { target: { value: '另一个问题' } });
    await act(async () => { resolve({ text: '旧结果', readyYears: 2 }); });
    expect(input()).toHaveValue('另一个问题');
    expect(streamChatCompletion).not.toHaveBeenCalled();
  });

  it('引用完整存档作为本人后，用该命盘计算并发送指定年份', async () => {
    render(<AIPanel session={null} currentChart={self as any} />);
    const d1 = await openAiTechniqueDetails(false);
    await within(within(d1).getByLabelText('本人命盘')).findByRole('option', { name: /李四/ });
    await closeAiTechniqueDetails();
    send('/流年 @[命盘:李四#local:partner] 2027');
    await waitFor(() => expect(streamChatCompletion).toHaveBeenCalledTimes(1));
    expect(getLocal).toHaveBeenCalledWith('partner');
    expect(prepareAnnual).toHaveBeenCalledWith(expect.objectContaining({ id: 'partner', name: '李四' }), 2027, expect.any(AbortSignal));
    expect(await screen.findByText('本轮关联：本人 李四')).toBeVisible();
    const payload = JSON.stringify(vi.mocked(streamChatCompletion).mock.calls[0][0].messages);
    expect(payload).toContain('李四');
    expect(payload).toContain('2027');
    const d2 = await openAiTechniqueDetails(false);
    expect(within(d2).getByLabelText('本人命盘')).toHaveValue('local:partner');
  });

  it('引用已挂载的对方时切换本人并解除重复的对方挂载', async () => {
    render(<AIPanel session={null} currentChart={self as any} />);
    const d1 = await openAiTechniqueDetails(false);
    await within(within(d1).getByLabelText('合盘对方')).findByRole('option', { name: /李四/ });
    fireEvent.change(within(d1).getByLabelText('合盘对方'), { target: { value: 'local:partner' } });
    await closeAiTechniqueDetails();
    send('/流年 2027 @[命盘:李四#local:partner]');
    await waitFor(() => expect(streamChatCompletion).toHaveBeenCalledTimes(1));
    const d2 = await openAiTechniqueDetails(false);
    expect(within(d2).getByLabelText('本人命盘')).toHaveValue('local:partner');
    expect(within(d2).getByLabelText('合盘对方')).toHaveValue('');
  });

  it('没有当前盘时允许引用存档，同名或找不到时保留输入且不发送', async () => {
    listLocal.mockResolvedValue([
      { id: 'partner', name: '李四', recordType: 'chart', chart: { kind: 'astrology', params: partner.params } },
      { id: 'partner-2', name: '李四', recordType: 'chart', chart: { kind: 'astrology', params: partner.params } },
    ]);
    render(<AIPanel session={null} currentChart={null} />);
    const d1 = await openAiTechniqueDetails(false);
    await within(within(d1).getByLabelText('本人命盘')).findAllByRole('option', { name: /李四/ });
    await closeAiTechniqueDetails();
    send('/流年 @[命盘:李四] 2027');
    await screen.findByText(/同名|多张/);
    expect(getLocal).not.toHaveBeenCalled();
    expect(input()).toHaveValue('/流年 @[命盘:李四] 2027');
    send('/流年 @[命盘:不存在] 2027');
    await screen.findByText(/没有找到/);
    expect(streamChatCompletion).not.toHaveBeenCalled();
    send('/流年 @[命盘:李四#local:partner] 2027');
    await waitFor(() => expect(streamChatCompletion).toHaveBeenCalledTimes(1));
    expect(prepareAnnual).toHaveBeenCalledWith(expect.objectContaining({ id: 'partner' }), 2027, expect.any(AbortSignal));
  });

  it('读取引用时修改问题不会切换本人或自动发送', async () => {
    let resolve!: (value: any) => void;
    getLocal.mockReturnValue(new Promise(r => { resolve = r; }));
    render(<AIPanel session={null} currentChart={self as any} />);
    const d1 = await openAiTechniqueDetails(false);
    await within(within(d1).getByLabelText('本人命盘')).findByRole('option', { name: /李四/ });
    await closeAiTechniqueDetails();
    send('/流年 @[命盘:李四#local:partner] 2027');
    await waitFor(() => expect(getLocal).toHaveBeenCalled());
    fireEvent.change(input(), { target: { value: '另一个问题' } });
    await act(async () => { resolve({ id: 'partner', name: '李四', recordType: 'chart', chart: partner }); });
    expect(input()).toHaveValue('另一个问题');
    expect(prepareAnnual).not.toHaveBeenCalled();
    expect(streamChatCompletion).not.toHaveBeenCalled();
    const d2 = await openAiTechniqueDetails(false);
    expect(within(d2).getByLabelText('本人命盘')).toHaveValue('current');
  });

  it('存档读取失败或引用多个命盘时保留本人和输入', async () => {
    getLocal.mockRejectedValueOnce(new Error('存档暂不可用'));
    render(<AIPanel session={null} currentChart={self as any} />);
    const d1 = await openAiTechniqueDetails(false);
    await within(within(d1).getByLabelText('本人命盘')).findByRole('option', { name: /李四/ });
    await closeAiTechniqueDetails();
    send('/流年 @[命盘:李四#local:partner] 2027');
    await screen.findByText(/存档暂不可用/);
    expect(input()).toHaveValue('/流年 @[命盘:李四#local:partner] 2027');
    send('/流年 @[命盘:李四#local:partner] @[命盘:张三] 2027');
    await screen.findByText(/只能引用一张/);
    expect(streamChatCompletion).not.toHaveBeenCalled();
    const d2 = await openAiTechniqueDetails(false);
    expect(within(d2).getByLabelText('本人命盘')).toHaveValue('current');
  });

  it('星运盘锁定时不通过引用切换本人', async () => {
    render(<AIPanel session={null} currentChart={self as any} requiredSourceSignature="locked" />);
    const d1 = await openAiTechniqueDetails(false);
    await within(within(d1).getByLabelText('本人命盘')).findByRole('option', { name: /李四/ });
    await closeAiTechniqueDetails();
    send('/流年 @[命盘:李四#local:partner] 2027');
    await screen.findByText(/已锁定，无法切换/);
    expect(getLocal).not.toHaveBeenCalled();
    expect(streamChatCompletion).not.toHaveBeenCalled();
  });
});
