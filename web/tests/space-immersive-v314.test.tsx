import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { SpaceChart } from '../src/SpaceChart';
import { TechniqueVisibility } from '../src/pages/technique/TechniqueVisibility';

const result = { center: 'geo', jd: 2447892.5, eps: 23.44,
  bodies: [{ id: 'Sun', lon: 280, lat: 0, dist: 1 }], orbits: {} };

describe('三维星盘页内展开', () => {
  it('保留明细页签与画布，通过按钮或 Esc 退出并恢复焦点', () => {
    const view = render(<SpaceChart result={result} controls={<div>盘面参数</div>} />);
    const tabs = within(screen.getByRole('tablist', { name: '3D 星盘页签' }));
    fireEvent.click(tabs.getByRole('tab', { name: '相位' }));
    const enter = screen.getByRole('button', { name: '展开 3D 星盘' });
    fireEvent.click(enter);
    expect(view.container.querySelector('.space-chart')).toHaveClass('is-immersive');
    expect(screen.queryByRole('tablist', { name: '3D 星盘页签' })).toBeNull();
    expect(screen.getByRole('button', { name: '退出 3D 星盘展开' })).toHaveFocus();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(view.container.querySelector('.space-chart')).not.toHaveClass('is-immersive');
    expect(screen.getByRole('tab', { name: '相位' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('button', { name: '展开 3D 星盘' })).toHaveFocus();
  });

  it('只在画布双击切换，工具栏双击不触发', () => {
    const view = render(<SpaceChart result={result} />);
    fireEvent.doubleClick(screen.getByRole('toolbar', { name: '3D观测控制' }));
    expect(view.container.querySelector('.space-chart')).not.toHaveClass('is-immersive');
    fireEvent.doubleClick(screen.getByLabelText('3D 星盘画布'));
    expect(screen.getByRole('button', { name: '退出 3D 星盘展开' })).toBeVisible();
    fireEvent.doubleClick(screen.getByLabelText('3D 星盘画布'));
    expect(screen.getByRole('button', { name: '展开 3D 星盘' })).toBeVisible();
  });

  it('离开工作台时收起展开状态，不把焦点带回隐藏页面', () => {
    const view = render(<TechniqueVisibility.Provider value><SpaceChart result={result} /></TechniqueVisibility.Provider>);
    fireEvent.click(screen.getByRole('button', { name: '展开 3D 星盘' }));
    view.rerender(<TechniqueVisibility.Provider value={false}><SpaceChart result={result} /></TechniqueVisibility.Provider>);
    expect(view.container.querySelector('.space-chart')).not.toHaveClass('is-immersive');
    view.rerender(<TechniqueVisibility.Provider value><SpaceChart result={result} /></TechniqueVisibility.Provider>);
    expect(screen.getByRole('button', { name: '展开 3D 星盘' })).not.toHaveFocus();
  });
});
