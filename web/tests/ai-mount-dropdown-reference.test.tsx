import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { useState } from 'react';
import { AIPanel } from '../src/AIPanel';
import { AiTechniqueMenu } from '../src/ai/AiMountToolbar';
import reference from './fixtures/ai-technique-catalog-v314.json';

vi.mock('../src/ai/pairComputation', async importOriginal => {
  const actual = await importOriginal<typeof import('../src/ai/pairComputation')>();
  const { pairComputationSignature } = await import('../src/ai/pairContext');
  return { ...actual, prepareSingleTechniqueResults: async (source: any, keys: string[]) =>
    ({ signature: pairComputationSignature(source, null, keys), self: {}, partner: {}, relationships: [] }),
    prepareSingleDirectedFigureResults: async () => ({}) };
});

const chart = { id: 'dropdown-fixture', name: '合成测试盘', kind: 'astrology',
  params: { date: '2000-01-01', time: '12:00:00', zone: '+08:00', latitude: 30, longitude: 120 }, result: {} } as any;

const open = (input: HTMLElement) => {
  fireEvent.mouseDown(input);
  fireEvent.click(input);
};
const labelsIn = (label: string) => {
  const option = screen.getByRole('option', { name: label });
  const group = option.closest('[role="group"]') as HTMLElement;
  return within(group).getAllByRole('option').map(item => item.textContent?.replace(/（即时计算暂未支持）$/, ''));
};

it('命盘下拉按 3.14 参考端目录完整展示，所有入口都可选择', () => {
  render(<AiTechniqueMenu chart={chart} disabled={false} selectedTechniques={[]} onToggleTechnique={vi.fn()} />);
  open(screen.getByRole('combobox', { name: '选择命盘技法' }));
  expect(labelsIn('星盘')).toEqual([
    '星盘', '十三分盘 / 派生盘（十二分盘·调波盘·龙盘·重置盘）', '十三分盘', '十二分盘', '调波盘', '龙盘', '变换盘', '黄道制', '重置盘', '量化盘', '巴比伦占星', '合盘',
  ]);
  expect(labelsIn('星运-主限法')).toEqual([
    '星运-主限法', '星运-主限法盘', '星运-黄道星释', '星运-法达星限', '星运-界推运', '星运-年龄推进点', '星运-小限法',
    '星运-太阳弧', '星运-太阳返照', '星运-月亮返照', '星运-流年法', '星运-十年大运', '星运-行星年龄', '星运-星历',
    '星运-回归轴', '星运-产前朔望', '星运-二次推运', '星运-恒星推运', '星运-Balbillus', '星运-三分主星', '星运-数字相位',
    '星运-月相推运', '星运-多重回归', '星运-演进推运', '星运-推运图', '星运-周日小限', '星运-双黄道',
    '星运-时主轮转', '星运-129年系统', '星运-行星弧', '星运-波斯向运', '星运-赤纬推运',
  ]);
  expect(labelsIn('印度占星')).toEqual([
    '印度占星', '七政四余', '八字', '紫微斗数', '宿占', '邵子参评数', '河洛理数', '神数正传', '一掌经', '东亚诸术', '诸方杂术', '演禽', '策天飞星',
    '七政四余（七政）', '邵子神数', '铁板神数', '鬼谷分定经', '北极神数', '南极神数', '蠢子数',
  ]);
  expect(labelsIn('皇极经世')).toEqual(['皇极经世']);
  const options = screen.getAllByRole('option');
  expect(options).toHaveLength(reference.chart.length);
  for (const option of options) expect(option).not.toHaveAttribute('aria-disabled', 'true');
});

it('已存事盘显示 3.14 参考端的全部技法', () => {
  render(<AiTechniqueMenu chart={{ ...chart, recordType: 'case' }} disabled={false} selectedTechniques={[]} onToggleTechnique={vi.fn()} />);
  open(screen.getByRole('combobox', { name: '选择事盘技法' }));
  const labels = reference.labels as Record<string, string>;
  const options = screen.getAllByRole('option');
  expect(options.map(option => option.textContent).sort()).toEqual(reference.case.map(key => labels[key]).sort());
  for (const option of options) expect(option).not.toHaveAttribute('aria-disabled', 'true');
});

it('即时起课只显示参考端的事盘目录，支持直接输入搜索', async () => {
  render(<AiTechniqueMenu chart={{ ...chart, recordType: 'case', aiSource: { namespace: 'quick' } }} disabled={false} selectedTechniques={[]} onToggleTechnique={vi.fn()} />);
  const input = screen.getByRole('combobox', { name: '选择事盘技法' });
  open(input);
  expect(labelsIn('卜卦盘')).toEqual(['卜卦盘', '择日盘']);
  expect(labelsIn('大六壬')).toEqual([
    '大六壬', '金口诀', '奇门遁甲', '太乙', '三式合一', '六爻', '皇极经世', '太玄筮法', '荆诀', '五兆',
    '神易数', '小六壬', '飞宫小奇门', '小成图', '皇极轨策', '老黄历日课', '通书择日',
  ]);
  fireEvent.change(input, { target: { value: '金口诀' } });
  await waitFor(() => expect(screen.getByRole('option', { name: '金口诀' })).toBeVisible());
  expect(screen.queryByRole('option', { name: '大六壬' })).toBeNull();
});

it('搜索后选择仍可连续多选，Escape 只收起列表', async () => {
  function Example() {
    const [selected, setSelected] = useState<string[]>([]);
    return <AiTechniqueMenu chart={chart} disabled={false} selectedTechniques={selected}
      onToggleTechnique={key => setSelected(previous => previous.includes(key) ? previous.filter(item => item !== key) : [...previous, key])} />;
  }
  render(<Example />);
  const input = screen.getByRole('combobox', { name: '选择命盘技法' });
  open(input);
  fireEvent.change(input, { target: { value: '星历' } });
  fireEvent.click(screen.getByRole('option', { name: '星运-星历' }));
  await waitFor(() => expect(input).toHaveAttribute('aria-expanded', 'true'));
  expect(input).toHaveValue('');
  expect(screen.getByRole('option', { name: '星运-星历' })).toHaveAttribute('aria-selected', 'true');
  fireEvent.click(screen.getByRole('option', { name: '八字' }));
  expect(screen.getByRole('option', { name: '八字' })).toHaveAttribute('aria-selected', 'true');
  fireEvent.keyDown(input, { key: 'Escape' });
  await waitFor(() => expect(input).toHaveAttribute('aria-expanded', 'false'));
  expect(input.closest('.ai-mount-technique-input-group')).toHaveAttribute('title', '星运-星历、八字');
});

it('关闭后重新打开显示完整目录，不保留上次搜索', async () => {
  render(<AiTechniqueMenu chart={chart} disabled={false} selectedTechniques={[]} onToggleTechnique={vi.fn()} />);
  const input = screen.getByRole('combobox', { name: '选择命盘技法' });
  open(input);
  fireEvent.change(input, { target: { value: '星历' } });
  expect(screen.queryByRole('option', { name: '八字' })).toBeNull();
  fireEvent.keyDown(input, { key: 'Escape' });
  await waitFor(() => expect(input).toHaveAttribute('aria-expanded', 'false'));
  open(input);
  expect(input).toHaveValue('');
  await waitFor(() => expect(screen.getByRole('option', { name: '八字' })).toBeVisible());
});

it('高级设置和主栏使用同一份目录与挂载状态', async () => {
  render(<AIPanel currentChart={chart} />);
  fireEvent.click(screen.getByLabelText('打开技法与命盘设置'));
  const advanced = screen.getByRole('dialog', { name: '技法与排盘设置' });
  open(within(advanced).getByRole('combobox', { name: '选择命盘技法' }));
  expect(screen.getByRole('option', { name: '星盘' })).toHaveAttribute('aria-selected', 'true');
  expect(screen.getByRole('option', { name: '星运-演进推运' })).not.toHaveAttribute('aria-disabled', 'true');
  fireEvent.click(screen.getByRole('option', { name: '星运-星历' }));
  fireEvent.keyDown(document, { key: 'Escape' });
  fireEvent.click(within(advanced).getByRole('button', { name: '完成' }));
  const bar = screen.getByRole('region', { name: '案例与技法选择' });
  open(within(bar).getByRole('combobox', { name: '选择命盘技法' }));
  await waitFor(() => expect(screen.getByRole('option', { name: '星运-星历' })).toHaveAttribute('aria-selected', 'true'));
});

it('技法详情使用参考端名称，细分扩展保留所属技法和可区分的名称', async () => {
  render(<AIPanel currentChart={chart} />);
  fireEvent.click(screen.getByLabelText('打开技法与命盘设置'));
  const advanced = screen.getByRole('dialog', { name: '技法与排盘设置' });
  fireEvent.click(within(advanced).getByRole('button', { name: '选择技法详情与扩展选项' }));
  const list = within(advanced).getByRole('group', { name: '技法详情与扩展选项' });
  for (const name of ['星盘', '八字', '紫微斗数', '印度占星', '星运-法达星限', '星运-小限法',
    '星运-太阳返照', '星运-黄道星释', '六爻', '奇门遁甲', '太乙', '金口诀', '七政四余']) {
    expect(within(list).getByRole('checkbox', { name })).toBeVisible();
  }
  for (const name of ['星盘（相位格局与出入相）', '星盘（古典尊贵力量 (Dignities)）',
    '八字（大运交运与流年）', '紫微斗数（生年四化与流年运化）',
    '印度占星（吠陀二十七月宿 (Nakshatras)）', '印度占星（维姆绍塔里达夏限运 (Vimshottari Dasha)）']) {
    expect(within(list).getByRole('checkbox', { name })).toBeVisible();
  }
  expect(within(list).getByRole('checkbox', { name: '星盘' })).toBeChecked();
  expect(within(advanced).getByRole('button', { name: '卸载技法 星盘' })).toBeVisible();
  fireEvent.click(within(list).getByRole('checkbox', { name: '星运-法达星限' }));
  expect(within(list).getByRole('checkbox', { name: '星运-法达星限' })).toBeChecked();
  fireEvent.click(within(advanced).getByRole('button', { name: '选择技法详情与扩展选项' }));
  fireEvent.click(within(advanced).getByRole('button', { name: '完成' }));
  const bar = screen.getByRole('region', { name: '案例与技法选择' });
  open(within(bar).getByRole('combobox', { name: '选择命盘技法' }));
  await waitFor(() => expect(screen.getByRole('option', { name: '星运-法达星限' })).toHaveAttribute('aria-selected', 'true'));
});

it('参考目录以外的已有选择仍可见、可移除，不会因打开下拉而丢失', async () => {
  function Example() {
    const [selected, setSelected] = useState(['aspects', 'natal']);
    return <AiTechniqueMenu chart={chart} disabled={false} selectedTechniques={selected}
      onToggleTechnique={key => setSelected(previous => previous.includes(key) ? previous.filter(item => item !== key) : [...previous, key])}
      onClearTechniques={() => setSelected([])} />;
  }
  render(<Example />);
  expect(screen.getByText('星盘（相位格局与出入相）')).toBeVisible();
  const input = screen.getByRole('combobox', { name: '选择命盘技法' });
  open(input);
  expect(screen.queryByRole('option', { name: '星盘（相位格局与出入相）' })).toBeNull();
  expect(screen.getByRole('option', { name: '星盘' })).toHaveAttribute('aria-selected', 'true');
  fireEvent.keyDown(input, { key: 'Escape' });
  await waitFor(() => expect(screen.getByRole('button', { name: '移除技法 星盘（相位格局与出入相）' })).toBeVisible());
  fireEvent.click(screen.getByRole('button', { name: '移除技法 星盘（相位格局与出入相）' }));
  expect(screen.getByText('星盘')).toBeVisible();
});
