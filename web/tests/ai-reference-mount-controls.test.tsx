import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import { AIPanel } from '../src/AIPanel';
import { AiTechniqueMenu } from '../src/ai/AiMountToolbar';

const { listLocal, getLocal } = vi.hoisted(() => ({ listLocal: vi.fn(), getLocal: vi.fn() }));
vi.mock('../src/archive/repository', () => ({ archiveRepository: { listLocal, getLocal } }));
// This suite checks selection and source synchronization, not calculation engines.
vi.mock('../src/ai/pairComputation', async importOriginal => {
  const actual = await importOriginal<typeof import('../src/ai/pairComputation')>();
  const { pairComputationSignature } = await import('../src/ai/pairContext');
  return { ...actual, prepareSingleTechniqueResults: async (chart: any, keys: string[]) =>
    ({ signature: pairComputationSignature(chart, null, keys), self: {}, partner: {}, relationships: [] }) };
});
vi.mock('../src/ai/caseTechniqueComputation', async importOriginal => {
  const actual = await importOriginal<typeof import('../src/ai/caseTechniqueComputation')>();
  const { pairComputationSignature } = await import('../src/ai/pairContext');
  return { ...actual, prepareCaseTechniqueResults: async (chart: any, keys: string[]) =>
    ({ signature: pairComputationSignature(chart, null, keys), self: {}, partner: {}, relationships: [] }) };
});

const current = { id: 'current', name: '当前测试盘', kind: 'astrology',
  params: { date: '2001-02-03', time: '04:05:06', zone: '+08:00', latitude: 30, longitude: 120, gender: 'male' }, result: {} } as any;

const openTechniqueMenu = (input: HTMLElement) => {
  fireEvent.mouseDown(input);
  fireEvent.click(input);
};
const techniqueSummary = (input: HTMLElement) => input.closest('.ai-mount-technique-input-group') as HTMLElement;

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  vi.resetAllMocks();
  listLocal.mockResolvedValue([]);
});

it('直接选择起课时间并按事盘分类多选技法，选择同步到挂载设置', async () => {
  render(<AIPanel currentChart={current} />);
  const bar = screen.getByRole('region', { name: '案例与技法选择' });
  fireEvent.click(within(bar).getByLabelText('选择案例'));
  fireEvent.click(await screen.findByRole('option', { name: /起课时间（此刻 \/ 自定义）/ }));
  const technique = await within(bar).findByLabelText('选择事盘技法');
  openTechniqueMenu(technique);
  expect(await screen.findByRole('option', { name: '金口诀' })).toBeVisible();
  expect(screen.getByText('占卜术数')).toBeVisible();
  expect(screen.queryByRole('option', { name: '八字' })).toBeNull();
  fireEvent.click(screen.getByRole('option', { name: '金口诀' }));
  await waitFor(() => expect(techniqueSummary(technique)).toHaveAttribute('title', expect.stringContaining('金口诀')));
  fireEvent.keyDown(technique, { key: 'Escape' });
  fireEvent.click(within(bar).getByRole('button', { name: /挂载设置/ }));
  const sheet = await screen.findByRole('dialog', { name: '挂载设置' });
  expect(within(sheet).getByRole('region', { name: '起课时间' })).toBeVisible();
  expect(within(sheet).getByRole('button', { name: '保存为事盘' })).toBeVisible();
  expect(within(sheet).getByRole('region', { name: '本轮挂载上下文预览' })).toBeVisible();
  const sheetTechnique = within(sheet).getByLabelText('选择事盘技法');
  openTechniqueMenu(sheetTechnique);
  expect(await screen.findByRole('option', { name: '金口诀' })).toHaveAttribute('aria-selected', 'true');
  fireEvent.click(screen.getByRole('option', { name: '奇门遁甲' }));
  fireEvent.keyDown(sheetTechnique, { key: 'Escape' });
  fireEvent.click(within(sheet).getByRole('button', { name: '完成' }));
  await waitFor(() => expect(techniqueSummary(technique)).toHaveAttribute('title', expect.stringContaining('奇门遁甲')));
});

it('案例下拉可搜索并加载所选存档，然后解除挂载', async () => {
  const saved = { id: 'saved', name: '测试案例甲', recordType: 'case', kind: 'guazhan',
    chart: { kind: 'guazhan', params: current.params, result: {} }, settings: {} };
  listLocal.mockResolvedValue([saved]);
  getLocal.mockResolvedValue(saved);
  render(<AIPanel currentChart={current} />);
  const bar = screen.getByRole('region', { name: '案例与技法选择' });
  fireEvent.click(within(bar).getByLabelText('选择案例'));
  const search = screen.getByLabelText('搜索案例');
  fireEvent.change(search, { target: { value: '测试案例甲' } });
  const popup = search.closest('[data-slot="combobox-content"]') as HTMLElement;
  fireEvent.click(await within(popup).findByRole('option', { name: /测试案例甲/ }));
  await waitFor(() => expect(within(bar).getByLabelText('选择案例')).toHaveTextContent('测试案例甲'));
  expect(getLocal).toHaveBeenCalledWith('saved');
  fireEvent.click(within(bar).getByLabelText('选择案例'));
  fireEvent.click(await screen.findByRole('option', { name: /不挂载案例/ }));
  await waitFor(() => expect(within(bar).queryByLabelText('选择事盘技法')).toBeNull());
  expect(screen.getByText('当前为通用国学问答模式')).toBeVisible();
});

it('加载档案失败时，收起的详情区外仍显示错误并保留原选择', async () => {
  listLocal.mockResolvedValue([{ id: 'bad', name: '损坏的存档', recordType: 'case', chart: { params: {} } }]);
  getLocal.mockRejectedValue(new Error('读取失败'));
  render(<AIPanel currentChart={current} />);
  const bar = screen.getByRole('region', { name: '案例与技法选择' });
  fireEvent.click(within(bar).getByLabelText('选择案例'));
  const search = screen.getByLabelText('搜索案例');
  const popup = search.closest('[data-slot="combobox-content"]') as HTMLElement;
  fireEvent.click(await within(popup).findByRole('option', { name: /损坏的存档/ }));
  expect(await screen.findByRole('alert')).toHaveTextContent('读取失败');
  expect(within(bar).getByLabelText('选择案例')).toHaveTextContent('当前测试盘');
});

it('没有已有盘时可使用参考端默认地点起课，并编辑刚才选定的时间', async () => {
  render(<AIPanel />);
  const bar = screen.getByRole('region', { name: '案例与技法选择' });
  fireEvent.click(within(bar).getByLabelText('选择案例'));
  fireEvent.click(await screen.findByRole('option', { name: /起课时间（此刻 \/ 自定义）/ }));
  expect(await within(bar).findByLabelText('选择事盘技法')).toBeVisible();
  expect(within(bar).getByText(/默认地点（福州）/)).toBeVisible();
  fireEvent.click(within(bar).getByRole('button', { name: '编辑时间' }));
  const form = screen.getByRole('region', { name: '起课时间' });
  expect(within(form).getByLabelText('日期')).not.toHaveValue('');
  expect(within(form).getByLabelText('时间')).not.toHaveValue('');
  expect(within(form).getByLabelText('经度')).toHaveValue('119.31516153077507');
  expect(within(form).getByLabelText('纬度')).toHaveValue('26.076417371316914');
  fireEvent.change(within(form).getByLabelText('时间'), { target: { value: '12:34:56' } });
  expect(screen.getByRole('button', { name: '保存为事盘' })).toBeDisabled();
  fireEvent.click(within(bar).getByRole('button', { name: /挂载设置/ }));
  const sheet = await screen.findByRole('dialog', { name: '挂载设置' });
  expect(within(sheet).getByRole('button', { name: '保存为事盘' })).toBeDisabled();
  expect(within(sheet).getByText(/外部时间编辑尚未挂载/)).toBeVisible();
  fireEvent.click(within(sheet).getByRole('button', { name: '完成' }));
  fireEvent.click(within(form).getByRole('button', { name: '挂载此时间' }));
  expect(screen.getByRole('button', { name: '保存为事盘' })).toBeEnabled();
  fireEvent.click(within(bar).getByRole('button', { name: '编辑时间' }));
  expect(screen.getByRole('region', { name: '起课时间' })).toContainElement(screen.getByDisplayValue('12:34:56'));
});

it('挂载设置内编辑起课时间后，同步更新案例与上下文', async () => {
  render(<AIPanel />);
  const bar = screen.getByRole('region', { name: '案例与技法选择' });
  fireEvent.click(within(bar).getByLabelText('选择案例'));
  fireEvent.click(await screen.findByRole('option', { name: /起课时间（此刻 \/ 自定义）/ }));
  fireEvent.click(within(bar).getByRole('button', { name: /挂载设置/ }));
  const sheet = await screen.findByRole('dialog', { name: '挂载设置' });
  const form = within(sheet).getByRole('region', { name: '起课时间' });
  const save = within(sheet).getByRole('button', { name: '保存为事盘' });
  expect(save).toBeEnabled();
  fireEvent.change(within(form).getByLabelText('时间'), { target: { value: '10:20:30' } });
  expect(save).toBeDisabled();
  expect(within(sheet).getByText(/请先挂载修改后的时间/)).toBeVisible();
  fireEvent.click(within(form).getByRole('button', { name: '挂载此时间' }));
  expect(save).toBeEnabled();
  expect(await within(sheet).findByDisplayValue('10:20:30')).toBeVisible();
  await waitFor(() => expect(within(sheet).getByRole('region', { name: '本轮挂载上下文预览' })).toHaveTextContent('10:20:30'));
  fireEvent.click(within(sheet).getByRole('button', { name: '完成' }));
  expect(within(bar).getByText(/10:20:30/)).toBeVisible();
});

it('挂载面板仍可进入完整技法与任务设置', async () => {
  render(<AIPanel currentChart={current} />);
  const bar = screen.getByRole('region', { name: '案例与技法选择' });
  fireEvent.click(within(bar).getByRole('button', { name: /挂载设置/ }));
  const sheet = await screen.findByRole('dialog', { name: '挂载设置' });
  fireEvent.click(within(sheet).getByRole('button', { name: '更多技法与任务设置' }));
  const advanced = await screen.findByRole('dialog', { name: '技法与排盘设置' });
  expect(within(advanced).getByRole('button', { name: '选择技法详情与扩展选项' })).toBeVisible();
});

it('命盘与事盘显示对应的技法目录，未实现的即时计算有明确提示', async () => {
  render(<AIPanel currentChart={current} />);
  const bar = screen.getByRole('region', { name: '案例与技法选择' });
  openTechniqueMenu(within(bar).getByLabelText('选择命盘技法'));
  expect(await screen.findByRole('option', { name: '八字' })).toBeVisible();
  expect(screen.queryByRole('option', { name: '卜卦盘' })).toBeNull();
  fireEvent.keyDown(document, { key: 'Escape' });
  fireEvent.click(within(bar).getByLabelText('选择案例'));
  fireEvent.click(await screen.findByRole('option', { name: /起课时间（此刻 \/ 自定义）/ }));
  openTechniqueMenu(await within(bar).findByLabelText('选择事盘技法'));
  expect(screen.getByRole('option', { name: '六爻' })).toBeEnabled();
  expect(screen.getByRole('option', { name: '小六壬' })).toBeEnabled();
  expect(screen.getByRole('option', { name: '小成图' })).toBeEnabled();
  expect(screen.getByRole('option', { name: '飞宫小奇门' })).toBeEnabled();
  expect(screen.getByRole('option', { name: '老黄历日课' })).toBeEnabled();
  expect(screen.getByRole('option', { name: '通书择日' })).toBeEnabled();
});

it('已保存事盘的技法分组沿用参考端的术数域', async () => {
  render(<AiTechniqueMenu chart={{ ...current, recordType: 'case' }} disabled={false} selectedTechniques={[]} onToggleTechnique={() => {}} />);
  openTechniqueMenu(screen.getByLabelText('选择事盘技法'));
  const groupFor = async (name: string) => (await screen.findByRole('option', { name })).closest('[role="group"]') as HTMLElement;
  expect(await groupFor('天星择日')).toHaveTextContent('西方占星');
  expect(await groupFor('世俗盘')).toHaveTextContent('西方占星');
  expect(await groupFor('宿占')).toHaveTextContent('中式命理');
  expect(await groupFor('大六壬')).toHaveTextContent('占卜术数');
});

it('果老和坚七政按参考端独立选择，互不改变挂载状态', async () => {
  render(<AIPanel currentChart={current} />);
  const bar = screen.getByRole('region', { name: '案例与技法选择' });
  openTechniqueMenu(within(bar).getByLabelText('选择命盘技法'));
  const first = await screen.findByRole('option', { name: '七政四余' });
  const second = screen.getByRole('option', { name: '七政四余（七政）' });
  fireEvent.click(first);
  expect(first).toHaveAttribute('aria-selected', 'true');
  expect(second).toHaveAttribute('aria-selected', 'false');
  fireEvent.click(second);
  expect(first).toHaveAttribute('aria-selected', 'true');
  expect(second).toHaveAttribute('aria-selected', 'true');
  fireEvent.click(first);
  expect(first).toHaveAttribute('aria-selected', 'false');
  expect(second).toHaveAttribute('aria-selected', 'true');
});

it('技法选择可一键清空并同步挂载面板', async () => {
  render(<AIPanel currentChart={current} />);
  const bar = screen.getByRole('region', { name: '案例与技法选择' });
  fireEvent.click(within(bar).getByRole('button', { name: '清空技法' }));
  expect(techniqueSummary(within(bar).getByLabelText('选择命盘技法'))).toHaveAttribute('title', '选择命盘技法');
  fireEvent.click(within(bar).getByRole('button', { name: /挂载设置/ }));
  const sheet = await screen.findByRole('dialog', { name: '挂载设置' });
  expect(techniqueSummary(within(sheet).getByLabelText('选择命盘技法'))).toHaveAttribute('title', '选择命盘技法');
});

it('一键挂载当前可按起课时间计算的式法，并与分析页同步', async () => {
  render(<AIPanel currentChart={current} />);
  const bar = screen.getByRole('region', { name: '案例与技法选择' });
  fireEvent.click(within(bar).getByLabelText('选择案例'));
  fireEvent.click(await screen.findByRole('option', { name: /起课时间（此刻 \/ 自定义）/ }));
  fireEvent.click(within(bar).getByRole('button', { name: /挂载设置/ }));
  const sheet = await screen.findByRole('dialog', { name: '挂载设置' });
  const button = within(sheet).getByRole('button', { name: '一键挂载可计算式法' });
  expect(button).toBeEnabled();
  expect(button).toHaveAttribute('title', expect.stringContaining('六爻'));
  expect(button).toHaveAttribute('title', expect.stringContaining('老黄历日课'));
  expect(button).toHaveAttribute('title', expect.stringContaining('通书择日'));
  expect(button).toHaveAttribute('title', expect.stringContaining('飞宫小奇门'));
  expect(button).toHaveAttribute('title', expect.stringContaining('皇极轨策'));
  expect(within(sheet).getByText(/临时起课可直接计算/)).toHaveTextContent('六爻');
  fireEvent.click(button);
  const sheetMenu = within(sheet).getByLabelText('选择事盘技法');
  for (const label of ['大六壬', '金口诀', '太乙', '六爻', '小六壬', '小成图', '飞宫小奇门', '卜卦盘', '择日盘', '老黄历日课', '通书择日']) expect(techniqueSummary(sheetMenu)).toHaveAttribute('title', expect.stringContaining(label));
  expect(techniqueSummary(sheetMenu)).not.toHaveAttribute('title', expect.stringContaining('奇门遁甲'));
  openTechniqueMenu(sheetMenu);
  expect(await screen.findByRole('option', { name: '大六壬' })).toHaveAttribute('aria-selected', 'true');
  expect(screen.getByRole('option', { name: '皇极轨策' })).toHaveAttribute('aria-selected', 'true');
  expect(screen.getByRole('option', { name: '奇门遁甲' })).toHaveAttribute('aria-selected', 'false');
  fireEvent.keyDown(sheetMenu, { key: 'Escape' });
  fireEvent.click(within(sheet).getByRole('button', { name: '完成' }));
  const barMenu = within(bar).getByLabelText('选择事盘技法');
  for (const label of ['大六壬', '金口诀', '太乙', '六爻', '小六壬', '小成图', '飞宫小奇门', '卜卦盘', '择日盘', '老黄历日课', '通书择日']) expect(techniqueSummary(barMenu)).toHaveAttribute('title', expect.stringContaining(label));
});

it('时间修改尚未应用时不能批量挂载旧时间', async () => {
  render(<AIPanel />);
  const bar = screen.getByRole('region', { name: '案例与技法选择' });
  fireEvent.click(within(bar).getByLabelText('选择案例'));
  fireEvent.click(await screen.findByRole('option', { name: /起课时间（此刻 \/ 自定义）/ }));
  fireEvent.click(within(bar).getByRole('button', { name: /挂载设置/ }));
  const sheet = await screen.findByRole('dialog', { name: '挂载设置' });
  const form = within(sheet).getByRole('region', { name: '起课时间' });
  const button = within(sheet).getByRole('button', { name: '一键挂载可计算式法' });
  fireEvent.change(within(form).getByLabelText('时间'), { target: { value: '10:20:30' } });
  expect(button).toBeDisabled();
  fireEvent.click(within(form).getByRole('button', { name: '挂载此时间' }));
  expect(button).toBeEnabled();
});
