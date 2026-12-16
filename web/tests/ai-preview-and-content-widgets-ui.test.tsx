import React from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { techniqueContentStore, filterTechniqueContent } from '../src/ai/techniqueContentSettings';
import { ArtsMountOptions } from '../src/ai/ArtsMountOptions';
import { buildSingleTechniqueContext, buildPairTechniqueContext, pairComputationSignature } from '../src/ai/pairContext';
import { eastAsiaSettingsStore, zhufangSettingsStore, setArtsFlowYear, readArtsFlowYear } from '../src/platform/eastasia/settings';
import { sourceSignature } from '../src/ai/sourceIdentity';
import { saveArtsSnapshot } from '../src/renderers/arts/artsSnapshot';
import { __resetTechniqueSnapshots, loadTechniqueSnapshot, resolveTechniqueSnapshotForChart } from '../src/ai/techniqueSnapshots';
import { buildAiExportDocument } from '../src/platform/aiExport';
import { AiChatStreamView } from '../src/ai/AiChatStreamView';
import { AiTechniqueContextPreview, type TechniquePreviewLayer } from '../src/ai/AiTechniqueSelector';
import { AiExternalConnectionPanel } from '../src/ai/AiExternalConnectionPanel';
import { AiSendContextPreview } from '../src/ai/AiSendContextPreview';
import { buildAiSendContext } from '../src/ai/aiSendContext';
import { DEFAULT_ADVANCED_SETTINGS } from '../src/ai/aiWorkspaceStore';

afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('东亚与杂占内容选择与导出', () => {
  const source: any = { kind: 'dongya', name: '内容选择验证', calculationId: 'content-arts', params: { date: '1990/01/01', time: '12:00:00', zone: '+08:00', lat: 30, lon: 120, gender: 1 }, result: {} };
  const full = '[藏历]\n日期事实\n[藏占]\n八卦事实\n[蒙古 Zurkhai]\n相位事实\n[算命学]\n三柱事实\n[九星气学]\n九星事实\n[洛书流年]\n流年事实\n[易卦星盘]\n星卦事实';
  beforeEach(() => {
    vi.spyOn(Date, 'now').mockReturnValue(Date.parse('2026-11-14T10:30:00Z'));
    localStorage.clear(); eastAsiaSettingsStore.reset(); zhufangSettingsStore.reset(); techniqueContentStore.reset(); __resetTechniqueSnapshots();
  });

  it('changes page export and cached single/pair mount text immediately while retaining full source results', () => {
    saveArtsSnapshot('dongya', source, full);
    const partner = { ...source, name: '对方', calculationId: 'content-partner' };
    const computed: any = { signature: pairComputationSignature(source, null, ['dongya']), self: { dongya: { status: 'ready', content: full } }, partner: {}, relationships: [] };
    const pair: any = { ...computed, signature: pairComputationSignature(source, partner, ['dongya']), partner: { dongya: { status: 'ready', content: full } } };
    techniqueContentStore.save({ 'dongya:藏占': false, 'dongya:易卦星盘': false });
    expect(pairComputationSignature(source, null, ['dongya'])).toBe(computed.signature);
    const exported = buildAiExportDocument({ kind: 'dongya', chart: source, requireMatchingChart: true });
    for (const text of [exported.text, buildSingleTechniqueContext(source, ['dongya'], { computed }).fullText, buildPairTechniqueContext(source, partner, ['dongya'], { computed: pair }).fullText]) {
      expect(text).toContain('日期事实'); expect(text).not.toContain('八卦事实'); expect(text).not.toContain('星卦事实');
    }
    expect(loadTechniqueSnapshot('dongya')!.content).toBe(full);
    techniqueContentStore.save({ 'dongya:藏占': true });
    expect(resolveTechniqueSnapshotForChart('dongya', source)!.content).toContain('八卦事实');
    expect(resolveTechniqueSnapshotForChart('dongya', { ...source, calculationId: 'other' })).toBeNull();
  });

  it('exposes all five calculation choices and eleven inclusion switches without storing birth or temporary flow year', () => {
    render(<ArtsMountOptions keys={['dongya', 'zhufang']} source={source} />);
    expect(screen.getAllByRole('checkbox')).toHaveLength(11);
    fireEvent.click(screen.getByRole('checkbox', { name: '纳入东亚诸术：藏占' }));
    expect(filterTechniqueContent('dongya', full)).not.toContain('八卦事实');
    act(() => { eastAsiaSettingsStore.save({ fenyeVersion: 'fajue' }); zhufangSettingsStore.save({ hdTrueNode: false, spiritQuadrant: 3 }); });
    expect(screen.getByRole('combobox', { name: '挂载·算命学藏干表' })).toHaveTextContent('法诀版');
    expect(screen.getByRole('combobox', { name: '挂载·人类图交点' })).toHaveTextContent('平交点');
    const partner = { ...source, calculationId: 'flow-partner' };
    setArtsFlowYear(sourceSignature(source), 2027); setArtsFlowYear(sourceSignature(partner), 2028);
    expect(readArtsFlowYear(sourceSignature(source))).toBe(2027); expect(readArtsFlowYear(sourceSignature(partner))).toBe(2028);
    const persisted = localStorage.getItem(techniqueContentStore.key)!;
    expect(persisted).not.toContain('1990'); expect(persisted).not.toContain('flowYear'); expect(persisted).not.toContain(sourceSignature(source));
  });

  it('can exclude every section explicitly, keeps unknown modules unchanged and never resurrects omitted text', () => {
    techniqueContentStore.save(Object.fromEntries(Object.keys(techniqueContentStore.read()).filter(k => k.startsWith('dongya:')).map(k => [k, false])));
    expect(filterTechniqueContent('dongya', full)).toMatch(/未选择.*内容/);
    expect(filterTechniqueContent('dongya', full)).not.toContain('日期事实');
    expect(filterTechniqueContent('astrology', full)).toBe(full);
  });
});

describe('3.13.2 AI 回复排版', () => {
  it('合并相邻粗体并保留代码中的星号，消息原文不变', () => {
    const raw = '**甲****乙**\n\n`**代码****原样**`\n\n```text\n**围栏****原样**\n```';
    const { container } = render(<AiChatStreamView chatMessages={[{ id: '1', role: 'assistant', content: raw, createdAt: 0 }]} isStreaming={false} streamingText="" streamingReasoning="" />);
    expect(container.querySelector('.ai-markdown-body strong')?.textContent).toBe('甲乙');
    expect(container.querySelector('.ai-markdown-body p code')?.textContent).toBe('**代码****原样**');
    expect(container.querySelector('.ai-markdown-body pre code')?.textContent?.trim()).toBe('**围栏****原样**');
    expect(raw).toContain('**甲****乙**');
  });

  it('流式半截粗体暂时闭合，完成后使用原文重新呈现', () => {
    const view = render(<AiChatStreamView chatMessages={[]} isStreaming streamingText="结论是**重点" streamingReasoning="" />);
    expect(view.container.querySelector('.streaming strong')?.textContent).toBe('重点');
    view.rerender(<AiChatStreamView chatMessages={[{ id: '2', role: 'assistant', content: '结论是**重点**和后续', createdAt: 0 }]} isStreaming={false} streamingText="" streamingReasoning="" />);
    expect(screen.getByText('重点').tagName).toBe('STRONG');
    expect(view.container.querySelector('.streaming')).toBeNull();
  });
});

describe('多技法预览', () => {
  const layers = (count: number): TechniquePreviewLayer[] => Array.from({ length: count }, (_, i) => ({
    key: `technique-${i}`, title: `技法 ${i}`, status: 'ready', content: `本盘正文 ${i}`,
  }));

  it('大量技法先显示状态并按需展开正文，结果更新后仍可查看', async () => {
    const props = { techniqueContext: { summary: '', fullText: '' }, currentChart: {} as any, selectedTechniques: layers(9).map(layer => layer.key), previewLayers: layers(9) };
    const { rerender } = render(<AiTechniqueContextPreview {...props} />);
    const region = screen.getByRole('region', { name: '本轮参考资料预览' });
    expect(within(region).getAllByText('已就绪')).toHaveLength(9);
    expect(within(region).queryByText('本盘正文 0')).not.toBeInTheDocument();
    fireEvent.click(within(region).getByText('技法 0'));
    expect(await within(region).findByText('本盘正文 0')).toBeVisible();
    expect(within(region).queryByText('本盘正文 1')).not.toBeInTheDocument();
    const next = layers(9); next[0]!.content = '本盘更新后的正文';
    rerender(<AiTechniqueContextPreview {...props} previewLayers={next} />);
    expect(within(region).getByText('本盘更新后的正文')).toBeVisible();
    fireEvent.click(within(region).getByText('技法 0'));
    await waitFor(() => expect(within(region).queryByText('本盘更新后的正文')).not.toBeInTheDocument());
    fireEvent.click(within(region).getByText('技法 0'));
    expect(await within(region).findByText('本盘更新后的正文')).toBeVisible();
  });

  it('从少量增加到大量技法时收起正文，状态仍可见', async () => {
    const { rerender } = render(<AiTechniqueContextPreview techniqueContext={{ summary: '', fullText: '' }} currentChart={{} as any} selectedTechniques={layers(8).map(layer => layer.key)} previewLayers={layers(8)} />);
    expect(screen.getByText('本盘正文 0')).toBeVisible();
    rerender(<AiTechniqueContextPreview techniqueContext={{ summary: '', fullText: '' }} currentChart={{} as any} selectedTechniques={layers(9).map(layer => layer.key)} previewLayers={layers(9)} />);
    expect(screen.queryByText('本盘正文 0')).not.toBeInTheDocument();
    expect(screen.getAllByText('已就绪')).toHaveLength(9);
  });

  it('部分结果标明缺失、保留正文并允许重试', () => {
    const retry = vi.fn();
    render(<AiTechniqueContextPreview techniqueContext={{ summary: '', fullText: '' }} currentChart={{} as any} selectedTechniques={['astrochart_like']} onRetryPreview={retry} previewLayers={[{ key: 'astrochart_like', title: '派生盘汇总', status: 'missing', partial: true, content: '已取得 4/5 项。重置盘未提供。' }]} />);
    expect(screen.getByText('部分就绪')).toBeVisible();
    expect(screen.getByText('已取得 4/5 项。重置盘未提供。')).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: '重试未完成技法' }));
    expect(retry).toHaveBeenCalledOnce();
  });
});

describe('external connection UI', () => {
  it('tests the real REST catalog with Bearer and keeps credentials out of persisted storage', async () => {
    const fetcher = vi.fn(async (_url: string, _init?: RequestInit) => Response.json({ tools: [{ name: 'list_records', title: '列出服务端命盘存档', inputSchema: { type: 'object' } }] }));
    vi.stubGlobal('fetch', fetcher);
    render(<AiExternalConnectionPanel />);
    fireEvent.change(screen.getByLabelText('服务端账号访问令牌'), { target: { value: 'only-in-memory-token' } });
    fireEvent.click(screen.getByRole('button', { name: '测试外部连接' }));
    await screen.findByText(/已连接.*1 项工具/);
    expect(fetcher.mock.calls[0]?.[0]).toBe('http://127.0.0.1:39981/api/v1/tools');
    expect((fetcher.mock.calls[0]?.[1] as RequestInit).headers).toEqual({ authorization: 'Bearer only-in-memory-token' });
    expect(screen.getByText('列出服务端命盘存档')).toBeVisible();
    expect(JSON.stringify(localStorage)).not.toContain('only-in-memory-token');
  });

  it('refuses off-device endpoint before sending credentials and clears stale successes', async () => {
    const fetcher = vi.fn(async () => Response.json({ tools: [] }));
    vi.stubGlobal('fetch', fetcher);
    render(<AiExternalConnectionPanel initialToken="test" />);
    fireEvent.change(screen.getByLabelText('外部 REST 地址'), { target: { value: 'https://example.com' } });
    fireEvent.click(screen.getByRole('button', { name: '测试外部连接' }));
    await screen.findByText(/必须为本机回环/);
    expect(fetcher).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText('外部 REST 地址'), { target: { value: 'http://127.0.0.1:39981' } });
    await act(async () => fireEvent.click(screen.getByRole('button', { name: '测试外部连接' })));
    await screen.findByText(/已连接.*0 项工具/);
    fireEvent.change(screen.getByLabelText('服务端账号访问令牌'), { target: { value: 'changed' } });
    await waitFor(() => expect(screen.queryByText(/已连接/)).toBeNull());
  });
});

describe('对话滚动跟随最新消息', () => {
  it('从空对话顶部开始，并在出现消息时跟随最新内容', () => {
    const scrollTo = vi.fn();
    vi.spyOn(Element.prototype, 'scrollHeight', 'get').mockReturnValue(600);
    const originalScrollTo = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'scrollTo');
    Object.defineProperty(HTMLElement.prototype, 'scrollTo', { configurable: true, value: scrollTo });
    try {
      const props = { chatMessages: [], isStreaming: false, streamingText: '', streamingReasoning: '' };
      const view = render(<AiChatStreamView {...props} />);
      expect(scrollTo).toHaveBeenLastCalledWith({ top: 0, behavior: 'auto' });
      view.rerender(<AiChatStreamView {...props} chatMessages={[{ id: '1', role: 'user', content: '测试问题', createdAt: 0 }]} />);
      expect(scrollTo).toHaveBeenLastCalledWith({ top: 600, behavior: 'smooth' });
      view.rerender(<AiChatStreamView {...props} />);
      expect(scrollTo).toHaveBeenLastCalledWith({ top: 0, behavior: 'auto' });
    } finally {
      if (originalScrollTo) Object.defineProperty(HTMLElement.prototype, 'scrollTo', originalScrollTo);
      else Reflect.deleteProperty(HTMLElement.prototype, 'scrollTo');
    }
  });
});

describe('发送前技法预览', () => {
  const makeContext = (techniqueText: string, sourceContextInjectionEnabled = true) => buildAiSendContext({
    userPrompt: '请分析', techniqueText, subjectFactsText: '【已开启实况】示例实况', materials: [], template: null,
    conversationMessages: [], settings: { ...DEFAULT_ADVANCED_SETTINGS, sourceContextInjectionEnabled },
  });

  it('默认显示当前技法内容的摘要，并可直接展开本轮实际来源全文', () => {
    const source = `【命盘】示例甲\n【八字】甲盘的计算结果\n${'完整正文'.repeat(150)}`;
    const context = makeContext(source);
    render(<AiSendContextPreview context={context} error={null} />);
    const preview = screen.getByTestId('ai-send-context-preview');
    expect(within(preview).getByText(/命盘.*技法.*\d+\s*字/)).toBeVisible();
    expect(within(preview).getByText(/甲盘的计算结果/)).toBeVisible();
    expect(within(preview).getByText(/本机资料 0\/0 份/)).toBeVisible();
    expect(within(preview).queryByTestId('ai-send-source-full')).toBeNull();
    fireEvent.click(within(preview).getByRole('button', { name: '查看命盘与技法全文' }));
    const full = within(preview).getByTestId('ai-send-source-full');
    expect(full).toHaveTextContent('甲盘的计算结果');
    expect(full.textContent).toBe(`${source}\n\n【已开启实况】示例实况`);
    expect(context.messages[0].content).toContain(full.textContent);
    const region = within(preview).getByRole('region', { name: '本轮命盘与技法参考资料' });
    expect(region).toHaveAttribute('tabindex', '0');
    region.focus();
    fireEvent.keyDown(region, { key: 'Escape' });
    expect(within(preview).queryByTestId('ai-send-source-full')).toBeNull();
    expect(within(preview).getByRole('button', { name: '查看命盘与技法全文' })).toHaveFocus();
  });

  it('切盘后预览随真实发送内容更新，计算中状态明确', () => {
    const { rerender } = render(<AiSendContextPreview context={makeContext('【八字】甲盘结果')} error={null} />);
    fireEvent.click(screen.getByRole('button', { name: '查看命盘与技法全文' }));
    rerender(<AiSendContextPreview context={makeContext('【紫微】乙盘结果')} error={null} pending />);
    const preview = screen.getByTestId('ai-send-context-preview');
    expect(within(preview).getByText(/命盘.*技法.*计算中/)).toBeVisible();
    expect(within(preview).getByTestId('ai-send-source-full')).toHaveTextContent('乙盘结果');
    expect(within(preview).getByTestId('ai-send-source-full')).not.toHaveTextContent('甲盘结果');
  });

  it('关闭来源注入时明确提示，且不显示被关闭的盘面内容', () => {
    render(<AiSendContextPreview context={makeContext('【八字】不应发送的内容', false)} error={null} />);
    const preview = screen.getByTestId('ai-send-context-preview');
    expect(within(preview).getByText('已关闭自动附带命盘与技法')).toBeVisible();
    expect(within(preview).queryByText(/不应发送的内容/)).toBeNull();
    expect(within(preview).queryByRole('button', { name: '查看命盘与技法全文' })).toBeNull();
  });

  it('发送预览详情可用键盘滚动，并可按 Escape 收起后返回按钮', () => {
    render(<AiSendContextPreview context={makeContext('【八字】甲盘结果')} error={null} />);
    fireEvent.click(screen.getByRole('button', { name: '详情' }));
    const details = screen.getByRole('region', { name: '发送预览详情' });
    expect(details).toHaveAttribute('tabindex', '0');
    details.focus();
    fireEvent.keyDown(details, { key: 'Escape' });
    expect(screen.queryByRole('region', { name: '发送预览详情' })).toBeNull();
    expect(screen.getByRole('button', { name: '详情' })).toHaveFocus();
  });
});
