import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { expect, it } from 'vitest';
import { writeStudioViewMode } from '../src/hooks/useStudioPreferences';
import { AuxiliaryChartBoard } from '../src/renderers/auxiliary/AuxiliaryChartBoard';
import { SynastryBoard } from '../src/renderers/relative/SynastryBoard';

it('辅盘独立入口的十四子盘与工具页签同样关联实际内容', async () => {
  writeStudioViewMode('auxiliary', 'pro');
  render(<AuxiliaryChartBoard chart={{ kind: 'germany', result: {
    positions: [{ id: 'Sun', lon: 45 }, { id: 'Moon', lon: 135 }],
    midpoints: [{ idA: 'Sun', idB: 'Moon', lon: 90, sign: 'Cancer', signlon: 0 }],
  } }} />);
  const list = screen.getByRole('tablist', { name: '辅盘技法列表' });
  expect(within(list).getAllByRole('tab')).toHaveLength(14);
  expect(within(list).getByRole('tab', { name: '变换盘' })).toBeInTheDocument();
  expect(within(list).getByRole('tab', { name: '黄道制' })).toBeInTheDocument();
  const current = within(list).getByRole('tab', { name: '调波盘' });
  const panel = screen.getByRole('tabpanel', { name: '调波盘' });
  expect(panel).toContainElement(screen.getByRole('group', { name: '太阳 / 月亮' }));
  expect(current).toHaveAttribute('aria-controls', panel.id);
  act(() => current.focus());
  fireEvent.keyDown(current, { key: 'Home' });
  await waitFor(() => expect(within(list).getByRole('tab', { name: '量化盘' })).toHaveFocus());
  expect(screen.getByRole('tabpanel', { name: '量化盘' })).toContainElement(screen.getByRole('group', { name: '太阳 / 月亮' }));
  const tools = screen.getByRole('tablist', { name: '辅盘工具' });
  fireEvent.click(within(tools).getByRole('tab', { name: '图形星历' }));
  expect(screen.getByRole('tabpanel', { name: '图形星历' })).toHaveTextContent('缺少真实本命盘');
});

it('合盘独立入口用相同页签切换真实轮盘与缺资料状态', () => {
  render(<SynastryBoard chart={{ result: {
    inner: { positions: [{ id: 'Sun', lon: 45 }, { id: 'Moon', lon: 120 }] },
    outer: { positions: [{ id: 'Sun', lon: 48 }, { id: 'Mars', lon: 122 }] },
  } }} />);
  const list = screen.getByRole('tablist', { name: '合盘技法列表' });
  expect(within(list).getAllByRole('tab')).toHaveLength(7);
  expect(within(list).getByRole('tab', { name: '八重合' })).toBeInTheDocument();
  const panel = screen.getByRole('tabpanel', { name: '比较盘' });
  expect(panel).toContainElement(screen.getByRole('img', { name: '合盘星图轮盘' }));
  expect(within(list).getByRole('tab', { name: '比较盘' })).toHaveAttribute('aria-controls', panel.id);
  fireEvent.click(within(list).getByRole('tab', { name: '组合盘' }));
  expect(screen.getByRole('tabpanel', { name: '组合盘' })).toContainElement(screen.getByRole('alert'));
  expect(screen.getByRole('alert')).toHaveTextContent('暂无数据：请先补充两张完整出生档案（日期、时间、时区与经纬度）。');
  expect(screen.getByRole('tab', { name: '组合盘' })).toHaveAttribute('aria-selected', 'true');
});
