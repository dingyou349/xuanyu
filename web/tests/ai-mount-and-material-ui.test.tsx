import { useState, type ComponentProps } from 'react';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AiAdvancedPanel } from '../src/ai/AiAdvancedPanel';
import { AiCommandTextarea } from '../src/ai/AiCommandTextarea';
import { AiMaterialsPanel } from '../src/ai/AiMaterialsPanel';
import { AiReadOnlyToolsDialog } from '../src/ai/AiReadOnlyToolsDialog';
import { AiTechniqueMountSettingsDrawer } from '../src/ai/AiTechniqueMountSettingsDrawer';
import { buildAiSendContext } from '../src/ai/aiSendContext';
import { DEFAULT_ADVANCED_SETTINGS, loadMaterials, sanitizeAdvancedSettings, saveBundles, saveMaterials, type AiLocalMaterial } from '../src/ai/aiWorkspaceStore';
import { buildComposerMentionCandidates, findComposerMentionQuery, insertComposerMention, mentionToken, resolvePromptMentions } from '../src/ai/composerMentions';
import { budgetMountSource, detectSnapshotSourceMismatch } from '../src/ai/mountBudget';
import type { ReadOnlyToolData } from '../src/ai/readOnlyTools';
import { extractSnapshotSections, filterTechniqueContent, hasCustomTechniqueContent, listTechniqueSectionChoices, resetTechniqueSections, setAllTechniqueSections, toggleTechniqueSection } from '../src/ai/techniqueContentSettings';

describe('挂载字符预算设置', () => {
  it('留空按模型自动计算，用户可设置并清空预算', () => {
    const onChangeSettings = vi.fn();
    const { rerender } = render(<AiAdvancedPanel settings={DEFAULT_ADVANCED_SETTINGS} onChangeSettings={onChangeSettings} />);
    const input = screen.getByLabelText('命盘技法字符预算');
    expect(input).toHaveValue(null);
    fireEvent.change(input, { target: { value: '90000' } });
    expect(onChangeSettings).toHaveBeenLastCalledWith(expect.objectContaining({ mountBudgetChars: 90000 }));
    rerender(<AiAdvancedPanel settings={{ ...DEFAULT_ADVANCED_SETTINGS, mountBudgetChars: 90000 } as typeof DEFAULT_ADVANCED_SETTINGS} onChangeSettings={onChangeSettings} />);
    fireEvent.change(input, { target: { value: '' } });
    expect(onChangeSettings).toHaveBeenLastCalledWith(expect.objectContaining({ mountBudgetChars: null }));
  });

  it('保存设置并用于实际构建，未知模型也可按用户预算发送更多内容', () => {
    const settings = sanitizeAdvancedSettings({ ...DEFAULT_ADVANCED_SETTINGS, mountBudgetChars: 90000 });
    expect((settings as typeof settings & { mountBudgetChars: number }).mountBudgetChars).toBe(90000);
    const source = '盘'.repeat(60000);
    const result = buildAiSendContext({ userPrompt: '请分析', techniqueText: source, materials: [], template: null, conversationMessages: [], settings, model: 'unknown-local-model' });
    expect(result.sourceText).toBe(source);
    expect(result.messages[0].content).toContain(source);
  });

  it('进阶设置默认启用 90% 自动精简早期对话，支持修改阈值与关闭开关', () => {
    const onChangeSettings = vi.fn();
    render(<AiAdvancedPanel settings={DEFAULT_ADVANCED_SETTINGS} onChangeSettings={onChangeSettings} />);
    const toggle = screen.getByRole('checkbox', { name: '自动精简早期对话' });
    expect(toggle).toBeChecked();
    const threshold = screen.getByLabelText('自动精简阈值');
    expect(threshold).toHaveValue(90);
    fireEvent.change(threshold, { target: { value: '85' } });
    expect(onChangeSettings).toHaveBeenLastCalledWith(expect.objectContaining({ autoCompactThresholdPercent: 85 }));
    fireEvent.click(toggle);
    expect(onChangeSettings).toHaveBeenLastCalledWith(expect.objectContaining({ autoCompactEnabled: false }));
  });
});

describe('参考端四大挂载增强能力', () => {
  beforeEach(() => { localStorage.clear(); resetTechniqueSections('bazi'); resetTechniqueSections('ziwei'); });

  it('方向一：支持静态与动态分段抽取、勾选过滤与单技法二级设置抽屉', () => {
    const ziweiSample = '[起盘信息]\n公历：1990-05-18 10:00\n\n[命宫与主星]\n命宫 天同\n\n[大限流年]\n2026 流年午宫';
    expect(extractSnapshotSections(ziweiSample)).toEqual(['起盘信息', '命宫与主星', '大限流年']);
    toggleTechniqueSection('ziwei', '大限流年', false);
    expect(hasCustomTechniqueContent('ziwei')).toBe(true);
    const filtered = filterTechniqueContent('ziwei', ziweiSample);
    expect(filtered).toContain('[命宫与主星]'); expect(filtered).not.toContain('2026 流年午宫');
    const drawerProps = { target: { key: 'ziwei', title: '紫微斗数', content: ziweiSample }, activeChart: { id: 'c1', name: '测试盘', kind: 'astrology', params: { date: '1990-05-18', time: '10:00:00' } } as any, partnerChart: null, disabled: false, onClose: () => {} };
    const { rerender } = render(<AiTechniqueMountSettingsDrawer {...drawerProps} />);
    expect(screen.getByText('紫微斗数 · 挂载设置')).toBeTruthy(); expect(screen.getByText('已纳入 2 / 3 段')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '全选' }));
    rerender(<AiTechniqueMountSettingsDrawer {...drawerProps} />);
    expect(listTechniqueSectionChoices('ziwei', ziweiSample).selected).toEqual(['起盘信息', '命宫与主星', '大限流年']);
    setAllTechniqueSections('bazi', ['起盘信息', '四柱与三元'], false);
    expect(hasCustomTechniqueContent('bazi')).toBe(true);
    resetTechniqueSections('bazi'); expect(hasCustomTechniqueContent('bazi')).toBe(false);
  });

  it('方向二：mountBudget 返回逐层裁剪/未纳入统计，且能精准识别错盘快照', () => {
    const bigA = `[段一]\n${'甲'.repeat(1200)}\n\n[段二]\n${'乙'.repeat(1200)}`, bigB = `[段一]\n${'丙'.repeat(1200)}`;
    const res = budgetMountSource({ prefix: '命主档案', layers: [{ key: 'bazi', title: '八字', content: bigA }, { key: 'ziwei', title: '紫微斗数', content: bigB }] }, '', 1600);
    expect(res.layerStats.bazi).toBeTruthy(); expect(res.layerStats.bazi.rawChars).toBe(bigA.length);
    expect(res.layerStats.bazi.clipped || res.layerStats.bazi.dropped).toBe(true);
    expect(res.layerStats.ziwei.dropped || res.layerStats.ziwei.clipped).toBe(true);
    expect(detectSnapshotSourceMismatch('[起盘信息]\n公历：1990-05-18 10:00\n', { params: { date: '1990-05-18', time: '10:00:00' } })).toBe('match');
    expect(detectSnapshotSourceMismatch('[起盘信息]\n公历：1988-01-01 08:00\n', { params: { date: '1990-05-18', time: '10:00:00' } })).toBe('mismatch');
    expect(detectSnapshotSourceMismatch('无起盘时间纯理论文本', { params: { date: '1990-05-18' } })).toBe('unknown');
  });

  it('方向四：@ 引用支持拼音首字母、@技法名/ 分段精确补全、灰显原因与发送解析', () => {
    expect(findComposerMentionQuery('请帮我看 @bz/', 9)).toEqual({ start: 5, query: 'bz/' });
    expect(findComposerMentionQuery('test@example.com', 16)).toBeNull();
    const baziDisabled = buildComposerMentionCandidates('bazi', { hasSource: false }).items.find(i => i.key === 'bazi');
    expect(baziDisabled?.available).toBe(false); expect(baziDisabled?.why).toContain('先挂载案例');
    const baziSections = buildComposerMentionCandidates('bz/', { hasSource: true, isCase: false });
    expect(baziSections.items.length).toBeGreaterThan(3);
    expect(baziSections.items.every(i => i.kind === 'section' && i.key === 'bazi')).toBe(true);
    expect(baziSections.items.some(i => i.section === '四柱与三元')).toBe(true);
    const token = mentionToken(baziSections.items.find(i => i.section === '四柱与三元')!);
    expect(token).toBe('@[技法段:八字/四柱与三元]');
    const inserted = insertComposerMention('重点看 @bz/', 4, 8, token);
    expect(inserted.text).toBe('重点看 @[技法段:八字/四柱与三元] ');
    const resolved = resolvePromptMentions(inserted.text, { hasSource: true, isCase: false, previewLayers: [{ key: 'bazi', title: '八字', content: '[四柱与三元]\n庚午 辛巳 癸未 丁巳\n\n[大运]\n壬午' }] });
    expect(resolved.cleanedPrompt.trim()).toBe('重点看 八字/四柱与三元');
    expect(resolved.techniqueKeysToMount).toContain('bazi');
    expect(resolved.focusedSections[0]?.excerpt).toContain('庚午 辛巳 癸未 丁巳');
    let latest = '@bz/';
    render(<AiCommandTextarea value={latest} onChange={next => { latest = next; }} onSend={() => {}} disabled={false} context={{ hasChart: true, hasSource: true }} mentionContext={{ hasSource: true, isCase: false, selectedTechniques: ['bazi'] }} />);
    expect(screen.getByRole('listbox', { name: '引用案例、技法与分段' })).toBeTruthy();
    fireEvent.click(screen.getByRole('option', { name: /八字 \/ 四柱与三元/ }));
    expect(latest).toContain('@[技法段:八字/四柱与三元]');
  });
});

describe('AI 本机资料去重与组合引用保护', () => {
  const initialMaterials: AiLocalMaterial[] = [
    { id: 'new', name: '最新资料', content: '相同正文', folderId: null, enabled: true, createdAt: 3, updatedAt: 3 },
    { id: 'referenced', name: '组合引用', content: '相同正文', folderId: null, enabled: false, createdAt: 2, updatedAt: 2 },
    { id: 'old', name: '更早副本', content: '相同正文', folderId: null, enabled: false, createdAt: 1, updatedAt: 1 },
    { id: 'different', name: '不同资料', content: '不相同的正文', folderId: null, enabled: false, createdAt: 1, updatedAt: 1 },
  ];
  const saveBundle = (materialIds: string[]) => expect(saveBundles([{ id: 'bundle', name: '已保存组合', materialIds, templateId: null, techniqueKeys: [], mode: 'platform', systemPrompt: '', settings: DEFAULT_ADVANCED_SETTINGS, createdAt: 10 }])).toBe(true);
  function Harness() {
    const [materials, setMaterials] = useState(initialMaterials);
    return <AiMaterialsPanel materials={materials} folders={[]} onChangeMaterials={next => { saveMaterials(next); setMaterials(next); }} onChangeFolders={() => {}} />;
  }
  beforeEach(() => { localStorage.clear(); expect(saveMaterials(initialMaterials)).toBe(true); });

  it('资料启用状态可通过关联标签切换并保存', () => {
    render(<Harness />);
    const checkbox = screen.getByRole('checkbox', { name: '启用资料 最新资料' });
    expect(checkbox).toBeChecked();
    fireEvent.click(within(checkbox.closest('label')!).getByText('已启用'));
    expect(checkbox).not.toBeChecked();
    expect(loadMaterials().find(m => m.id === 'new')?.enabled).toBe(false);
    expect(screen.getByRole('checkbox', { name: '启用资料 组合引用' })).not.toBeChecked();
  });

  it('去重需要确认，并保留被已保存组合引用的副本', () => {
    saveBundle(['referenced']); render(<Harness />);
    fireEvent.click(screen.getByRole('button', { name: '去重' })); expect(screen.getByText(/将删除 1 份/)).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: '取消去重' })); expect(screen.getByText('更早副本')).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: '去重' })); fireEvent.click(screen.getByRole('button', { name: '确认删除重复资料' }));
    expect(screen.queryByText('更早副本')).toBeNull(); expect(screen.getByText('最新资料')).toBeVisible();
    expect(screen.getByText('组合引用')).toBeVisible(); expect(screen.getByText('不同资料')).toBeVisible();
  });

  it('确认前组合引用发生变化时重新检查，不删除新引用的资料', () => {
    render(<Harness />);
    fireEvent.click(screen.getByRole('button', { name: '去重' })); expect(screen.getByText(/将删除 2 份/)).toBeVisible();
    saveBundle(['old']); fireEvent.click(screen.getByRole('button', { name: '确认删除重复资料' }));
    expect(screen.getByText('更早副本')).toBeVisible(); expect(screen.getByText('组合引用')).toBeVisible(); expect(screen.getByText(/资料或组合已变化/)).toBeVisible();
  });

  it('另一窗口修改资料后，不用过期页面的内容覆盖本机资料', () => {
    render(<Harness />);
    fireEvent.click(screen.getByRole('button', { name: '去重' })); expect(screen.getByText(/将删除 2 份/)).toBeVisible();
    expect(saveMaterials([...initialMaterials, { id: 'other-window', name: '另一窗口的新资料', content: '新内容', folderId: null, enabled: false, createdAt: 5, updatedAt: 5 }])).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: '确认删除重复资料' }));
    expect(screen.getByText('更早副本')).toBeVisible(); expect(screen.getByText(/资料或组合已变化/)).toBeVisible();
  });
});

describe('AI 只读资料工具对话审批与预算', () => {
  const baseSource = { sourceText: '', sourceEnabled: false, materialsText: '整篇资料正文', materialsEnabled: true, records: [] };
  const action = (id: string, name: string, args: unknown = {}) => `\`\`\`xuanyu-action\n${JSON.stringify({ __xuanyuType: 'action', __schema: 1, calls: [{ id, name, args }] })}\n\`\`\``;
  const snapshot = (text: string): ReadOnlyToolData => ({ tool: 'search_materials', label: '资料检索', content: JSON.stringify({ hits: [{ text }] }) });
  const renderDialog = (props: Partial<ComponentProps<typeof AiReadOnlyToolsDialog>> & { request: any }) =>
    render(<AiReadOnlyToolsDialog goal="分析资料" source={baseSource} model="测试模型" contextBlocked={false} isCurrent={() => true} onComplete={vi.fn()} onClose={vi.fn()} {...props} />);

  it('检索快照逐轮预览后才发送，下一轮累计预算', async () => {
    const request = vi.fn().mockResolvedValueOnce(action('s1', 'search_materials', { query: '星盘' })).mockResolvedValueOnce(action('s2', 'search_materials', { query: '行星' })).mockResolvedValueOnce('资料结论');
    const first = snapshot('合成片段一'), second = snapshot('合成片段二');
    const load = vi.fn().mockResolvedValueOnce([first]).mockResolvedValueOnce([second]);
    renderDialog({ request, loadMaterialData: load });
    fireEvent.click(screen.getByRole('button', { name: '开始只读工具对话' }));
    const dialog = await screen.findByRole('dialog', { name: '只读工具对话' });
    await within(dialog).findByText(first.content);
    expect(request).toHaveBeenCalledTimes(1); expect(JSON.stringify(request.mock.calls[0][0])).not.toContain('合成片段一');
    const preview = JSON.parse(within(dialog).getByLabelText('本轮完整消息').textContent || '[]');
    fireEvent.click(within(dialog).getByRole('button', { name: '批准并继续' }));
    await within(dialog).findByText(second.content);
    expect(request.mock.calls[1][0]).toEqual(preview);
    expect(load.mock.calls[1][1]).toBe(JSON.stringify(first.content).length - 2);
    expect(JSON.stringify(request.mock.calls[1][0])).not.toContain('合成片段二');
    fireEvent.click(within(dialog).getByRole('button', { name: '批准并继续' }));
    await within(dialog).findByText('资料结论'); expect(JSON.stringify(request.mock.calls[2][0])).toContain('合成片段二');
  });

  it('已检索后不能再追加整篇资料，避免绕过字符预算', async () => {
    const request = vi.fn().mockResolvedValueOnce(action('s1', 'search_materials', { query: '星盘' })).mockResolvedValueOnce(action('s2', 'read_enabled_materials'));
    const load = vi.fn().mockResolvedValue([snapshot('已批准片段')]);
    renderDialog({ request, loadMaterialData: load });
    fireEvent.click(screen.getByRole('button', { name: '开始只读工具对话' }));
    await screen.findByText(snapshot('已批准片段').content);
    fireEvent.click(screen.getByRole('button', { name: '批准并继续' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('预算');
    expect(JSON.stringify(request.mock.calls)).not.toContain('整篇资料正文');
  });

  it('整篇资料含转义字符时，预览与发送均按实际编码长度遵守预算', async () => {
    const request = vi.fn().mockResolvedValueOnce(action('m1', 'read_enabled_materials')).mockResolvedValueOnce('完成');
    renderDialog({ source: { ...baseSource, materialsText: `资料开头${'"\\'.repeat(300)}资料结尾` }, request, materialBudgetChars: 100 });
    fireEvent.click(screen.getByRole('button', { name: '开始只读工具对话' }));
    await screen.findByRole('button', { name: '批准并继续' });
    const preview = JSON.parse(screen.getByLabelText('本轮完整消息').textContent || '[]');
    const envelope = JSON.parse(preview.at(-1).content.replace('[[__XUANYU_TOOL_RESULTS__]]', ''));
    expect(envelope.results[0].content).toContain('已截断');
    expect(JSON.stringify(envelope.results[0].content).length - 2).toBeLessThanOrEqual(100);
    expect(envelope.results[0].content).not.toContain('资料结尾');
    fireEvent.click(screen.getByRole('button', { name: '批准并继续' }));
    await screen.findByText('完成'); expect(request.mock.calls[1][0]).toEqual(preview);
  });

  it('即使检索结果超出预算，界面也不会允许批准发送', async () => {
    const request = vi.fn().mockResolvedValueOnce(action('s1', 'search_materials', { query: '星盘' }));
    renderDialog({ request, loadMaterialData: vi.fn().mockResolvedValue([snapshot('星盘' + '"\\'.repeat(100))]), materialBudgetChars: 100 });
    fireEvent.click(screen.getByRole('button', { name: '开始只读工具对话' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('预算');
    expect(screen.queryByRole('button', { name: '批准并继续' })).toBeNull(); expect(request).toHaveBeenCalledTimes(1);
  });

  it('检索期间资料或账号变化，迟到片段不会展示或发送', async () => {
    let current = true, finish!: (value: ReadOnlyToolData[]) => void;
    const request = vi.fn().mockResolvedValueOnce(action('s1', 'search_materials', { query: '星盘' }));
    const load = vi.fn(() => new Promise<ReadOnlyToolData[]>(resolve => { finish = resolve; }));
    renderDialog({ isCurrent: () => current, request, loadMaterialData: load });
    fireEvent.click(screen.getByRole('button', { name: '开始只读工具对话' }));
    await waitFor(() => expect(load).toHaveBeenCalledOnce());
    current = false; await act(async () => finish([snapshot('旧资料片段')]));
    expect(screen.queryByText(snapshot('旧资料片段').content)).toBeNull();
    expect(screen.getByRole('alert')).toHaveTextContent('已变化'); expect(request).toHaveBeenCalledTimes(1);
  });

  it('停止检索后迟到的片段不会展示或发送', async () => {
    let finish!: (value: ReadOnlyToolData[]) => void;
    const request = vi.fn().mockResolvedValueOnce(action('s1', 'search_materials', { query: '星盘' }));
    const load = vi.fn(() => new Promise<ReadOnlyToolData[]>(resolve => { finish = resolve; }));
    renderDialog({ request, loadMaterialData: load });
    fireEvent.click(screen.getByRole('button', { name: '开始只读工具对话' }));
    await waitFor(() => expect(load).toHaveBeenCalledOnce());
    fireEvent.click(screen.getByRole('button', { name: '停止' }));
    await act(async () => finish([snapshot('迟到资料')]));
    expect(screen.queryByText(snapshot('迟到资料').content)).toBeNull();
    expect(screen.queryByRole('button', { name: '批准并继续' })).toBeNull(); expect(request).toHaveBeenCalledTimes(1);
  });
});
