import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AIPanel } from '../src/AIPanel';
import { __resetAiSnapshots, registerAiSnapshot } from '../src/ai/snapshotRegistry';
import { __resetTechniqueSnapshots, saveTechniqueSnapshot } from '../src/ai/techniqueSnapshots';
import { closeAiTechniqueDetails, openAiContextPreview, openAiTechniqueDetails } from './helpers/aiWorkspaceNavigation';

const { getLocal, listLocal } = vi.hoisted(() => ({ getLocal: vi.fn(), listLocal: vi.fn() }));
vi.mock('../src/archive/repository', () => ({ archiveRepository: { getLocal, listLocal } }));

const current = { id: 'current-id', name: '当前盘', kind: 'astrology', params: { date: '2000-01-01' }, result: {} } as any;
const caseRecord = { id: 'case-id', name: '合成事盘', recordType: 'case', kind: 'guazhan', chart: { kind: 'guazhan', params: { date: '2026-01-01' }, result: { guaName: '测试卦' } }, settings: {} };
const chartRecord = { id: 'chart-id', name: '新增命盘', recordType: 'chart', kind: 'astrology', chart: { kind: 'astrology', params: { date: '2001-01-01' }, result: {} }, settings: {} };

beforeEach(() => { localStorage.clear(); __resetAiSnapshots(); __resetTechniqueSnapshots(); vi.resetAllMocks(); listLocal.mockResolvedValue([caseRecord]); getLocal.mockResolvedValue(caseRecord); });

describe('AI 档案列表与切换', () => {
  it('解除主体挂载后进入通用问答，不能悄悄回退到当前排盘', async () => {
    const view = render(<AIPanel currentChart={current} />);
    const d1 = await openAiTechniqueDetails(false, "source");
    await within(within(d1).getByLabelText('本人命盘')).findByRole('option', { name: /当前盘/ });
    fireEvent.change(within(d1).getByLabelText('本人命盘'), { target: { value: '' } });
    expect(within(d1).getByLabelText('本人命盘')).toHaveValue('');
    expect(within(d1).getByLabelText('合盘对方')).toBeDisabled();
    await closeAiTechniqueDetails();
    expect(within(screen.getByTestId('ai-send-context-preview')).getByText('未关联案例')).toBeVisible();
    fireEvent.change(screen.getByRole('textbox', { name: '输入研判问题' }), { target: { value: '解释基本概念' } });
    const preview = openAiContextPreview();
    expect(preview).not.toHaveTextContent('当前盘');
    expect(preview).not.toHaveTextContent('公历生辰');
    view.rerender(<AIPanel currentChart={{ ...current, params: { ...current.params } }} />);
    const d2 = await openAiTechniqueDetails(false, "source");
    expect(within(d2).getByLabelText('本人命盘')).toHaveValue('');
  });
  it('加载已保存事盘，主动刷新后显示新存档', async () => {
    render(<AIPanel currentChart={current} />);
    const d1 = await openAiTechniqueDetails(false, "source");
    await within(within(d1).getByLabelText('本人命盘')).findByRole('option', { name: /事盘.*合成事盘/ });
    expect(listLocal).toHaveBeenCalledWith();
    listLocal.mockResolvedValue([caseRecord, chartRecord]);
    fireEvent.click(within(d1).getByRole('button', { name: '刷新档案' }));
    await within(within(d1).getByLabelText('本人命盘')).findByRole('option', { name: /新增命盘/ });
  });

  it('父组件传入同一当前盘的新对象时，不覆盖用户选择的档案', async () => {
    const view = render(<AIPanel currentChart={current} />);
    expect(screen.getByRole('group', { name: '快捷问策入口' })).toBeVisible();
    const d1 = await openAiTechniqueDetails(false, "source");
    await within(within(d1).getByLabelText('本人命盘')).findByRole('option', { name: /合成事盘/ });
    fireEvent.change(within(d1).getByLabelText('本人命盘'), { target: { value: 'local:case-id' } });
    await waitFor(() => expect(within(d1).getByLabelText('本人命盘')).toHaveValue('local:case-id'));
    view.rerender(<AIPanel currentChart={{ ...current, params: { ...current.params } }} />);
    await waitFor(() => expect(within(d1).getByLabelText('本人命盘')).toHaveValue('local:case-id'));
    expect(within(d1).getByLabelText('本人命盘')).toHaveTextContent('合成事盘');
    fireEvent.change(within(d1).getByLabelText('本人命盘'), { target: { value: '' } });
    await closeAiTechniqueDetails();
    expect(screen.getByRole('button', { name: /先帮我说明问策的用法/ })).toBeVisible();
  });

  it('读取所选档案期间阻止发送旧盘内容', async () => {
    let resolve!: (value: unknown) => void;
    getLocal.mockReturnValue(new Promise(done => { resolve = done; }));
    render(<AIPanel currentChart={current} />);
    const input = screen.getByRole('textbox', { name: '输入研判问题' });
    const sendBtn = screen.getByRole('button', { name: '发送消息' });
    const d1 = await openAiTechniqueDetails(false, "source");
    await within(within(d1).getByLabelText('本人命盘')).findByRole('option', { name: /合成事盘/ });
    fireEvent.change(input, { target: { value: '分析所选盘' } });
    fireEvent.change(within(d1).getByLabelText('本人命盘'), { target: { value: 'local:case-id' } });
    expect(sendBtn).toBeDisabled();
    expect(sendBtn).toHaveAttribute('title', '正在读取所选档案…');
    resolve(caseRecord);
    await waitFor(() => expect(within(d1).getByLabelText('本人命盘')).toHaveValue('local:case-id'));
  });

  it('切回问策后保留草稿，允许重新读取离开前尚未载入的档案', async () => {
    let resolve!: (value: unknown) => void;
    getLocal.mockReturnValueOnce(new Promise(done => { resolve = done; }));
    const view = render(<AIPanel currentChart={current} />);
    const input = screen.getByRole('textbox', { name: '输入研判问题' });
    const sendBtn = screen.getByRole('button', { name: '发送消息' });
    const d1 = await openAiTechniqueDetails(false, "source");
    await within(within(d1).getByLabelText('本人命盘')).findByRole('option', { name: /合成事盘/ });
    fireEvent.change(input, { target: { value: '分析所选盘' } });
    fireEvent.change(within(d1).getByLabelText('本人命盘'), { target: { value: 'local:case-id' } });
    expect(sendBtn).toHaveAttribute('title', '正在读取所选档案…');
    await closeAiTechniqueDetails();

    view.rerender(<AIPanel currentChart={current} visible={false} />);
    await act(async () => { resolve(caseRecord); });
    view.rerender(<AIPanel currentChart={current} />);
    expect(screen.getByRole('textbox', { name: '输入研判问题' })).toHaveValue('分析所选盘');
    expect(screen.getByRole('button', { name: '发送消息' })).not.toHaveAttribute('title', '正在读取所选档案…');
    const d2 = await openAiTechniqueDetails(false, "source");
    const source = within(d2).getByLabelText('本人命盘');
    expect(source).toHaveValue('current');
    fireEvent.change(source, { target: { value: 'local:case-id' } });
    await waitFor(() => expect(source).toHaveValue('local:case-id'));
  });

  it('从排盘重新打开问策时使用明确传入的命盘，并保留草稿', async () => {
    const view = render(<AIPanel currentChart={current} sourceLaunchId={1} />);
    const d1 = await openAiTechniqueDetails(false, "source");
    await within(within(d1).getByLabelText('本人命盘')).findByRole('option', { name: /合成事盘/ });
    fireEvent.change(within(d1).getByLabelText('本人命盘'), { target: { value: 'local:case-id' } });
    await waitFor(() => expect(within(d1).getByLabelText('本人命盘')).toHaveValue('local:case-id'));
    await closeAiTechniqueDetails();
    fireEvent.change(screen.getByRole('textbox', { name: '输入研判问题' }), { target: { value: '保留这条草稿' } });

    view.rerender(<AIPanel currentChart={current} sourceLaunchId={2} />);
    expect(screen.getByRole('textbox', { name: '输入研判问题' })).toHaveValue('保留这条草稿');
    const d2 = await openAiTechniqueDetails(false, "source");
    expect(within(d2).getByLabelText('本人命盘')).toHaveValue('current');
  });

  it('档案切换后，未标注来源的旧技法快照不能进入发送预览', async () => {
    saveTechniqueSnapshot('indiachart', '上一盘的旧印度快照');
    registerAiSnapshot('india.chart', () => ({ id: 'india.chart', title: '旧印度面板', text: '上一盘的面板快照' }));
    listLocal.mockResolvedValue([chartRecord]); getLocal.mockResolvedValue(chartRecord);
    render(<AIPanel currentChart={current} />);
    const d1 = await openAiTechniqueDetails(false, "source");
    await within(within(d1).getByLabelText('本人命盘')).findByRole('option', { name: /新增命盘/ });
    fireEvent.change(within(d1).getByLabelText('本人命盘'), { target: { value: 'local:chart-id' } });
    await waitFor(() => expect(within(d1).getByLabelText('本人命盘')).toHaveValue('local:chart-id'));
    await closeAiTechniqueDetails();
    fireEvent.change(screen.getByRole('textbox', { name: '输入研判问题' }), { target: { value: '分析这个案例' } });
    const preview = openAiContextPreview();
    expect(preview).not.toHaveTextContent('上一盘的旧印度快照');
    expect(preview).not.toHaveTextContent('上一盘的面板快照');
  });

  it('切换到事盘时选择对应技法，缺少已存口径的卦象不能作为完整结果', async () => {
    render(<AIPanel currentChart={current} />);
    const d1 = await openAiTechniqueDetails(false, "source");
    await within(within(d1).getByLabelText('本人命盘')).findByRole('option', { name: /合成事盘/ });
    fireEvent.change(within(d1).getByLabelText('本人命盘'), { target: { value: 'local:case-id' } });
    await waitFor(() => expect(within(d1).getByLabelText('本人命盘')).toHaveValue('local:case-id'));
    await closeAiTechniqueDetails();
    fireEvent.change(screen.getByRole('textbox', { name: '输入研判问题' }), { target: { value: '分析这个案例' } });
    const preview = openAiContextPreview();
    await waitFor(() => expect(preview).toHaveTextContent('六爻事盘没有可确认的已存流派设置'));
    expect(preview).not.toHaveTextContent('测试卦');
    expect(preview).not.toHaveTextContent('东方四柱八字与十神藏干');
    const d2 = await openAiTechniqueDetails(false, "source");
    fireEvent.change(within(d2).getByLabelText('本人命盘'), { target: { value: 'current' } });
    await waitFor(() => expect(within(d2).getByText("5 门")).toBeVisible());
  });

  it('同为量化盘格式的卜卦与择日事盘切换时，按档案模块选择技法', async () => {
    const horary = { ...caseRecord, id: 'horary', name: '卜卦事盘', kind: 'germany',
      chart: { kind: 'germany', params: { date: '2001-02-03' }, result: {} },
      settings: { schema: 'divination-horary-v1', module: 'horary', extra: {} } };
    const election = { ...horary, id: 'election', name: '择日事盘',
      settings: { schema: 'divination-election-v1', module: 'election', extra: {} } };
    listLocal.mockResolvedValue([horary, election]);
    getLocal.mockImplementation(async (id: string) => id === 'horary' ? horary : election);
    render(<AIPanel currentChart={current} />);
    const d1 = await openAiTechniqueDetails(false, "source");
    await within(within(d1).getByLabelText('本人命盘')).findByRole('option', { name: /卜卦事盘/ });
    fireEvent.change(within(d1).getByLabelText('本人命盘'), { target: { value: 'local:horary' } });
    await waitFor(() => expect(within(d1).getAllByRole('button', { name: '移除技法 卜卦盘' }).length).toBeGreaterThan(0));
    fireEvent.change(within(d1).getByLabelText('本人命盘'), { target: { value: 'local:election' } });
    await waitFor(() => expect(within(d1).getAllByRole('button', { name: '移除技法 择日盘' }).length).toBeGreaterThan(0));
    expect(within(d1).queryByRole('button', { name: '移除技法 卜卦盘' })).not.toBeInTheDocument();
  });
});
