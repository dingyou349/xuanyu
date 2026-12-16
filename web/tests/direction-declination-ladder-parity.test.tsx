import { describe, it, expect } from 'vitest';
import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { AstroDeclinationLadder } from '../src/direction/AstroDeclinationLadder';
import { AstroDeclinationOriginalPanel } from '../src/direction/AstroDeclinationOriginalPanel';

describe('AstroDeclinationLadder & AstroDeclinationOriginalPanel 像素级对齐测试', () => {
  it('AstroDeclinationLadder 正确渲染赤纬图脊柱、出界线、赤道及平行/反平行连线', () => {
    const natalDecls = [
      { id: 'Saturn', decl: 22.2 },
      { id: 'Jupiter', decl: 6.2 },
      { id: 'Mars', decl: -4.9 },
      { id: 'Moon', decl: -20.5 },
      { id: 'Venus', decl: -23.7 }, // OOB 出界
      { id: 'Sun', decl: -25.7 }, // OOB 出界
    ];
    const progDecls = [
      { id: 'Saturn', decl: 22.3 },
      { id: 'Jupiter', decl: 5.6 },
      { id: 'Mars', decl: 0.9 },
      { id: 'Moon', decl: -20.5 },
      { id: 'Venus', decl: -21.9 },
      { id: 'Sun', decl: -23.4 },
    ];
    const parallels = [
      { a: 'Moon', b: 'Moon', type: 'parallel' as const, orb: 0.0 },
      { a: 'Saturn', b: 'Saturn', type: 'parallel' as const, orb: 0.1 },
      { a: 'Mars', b: 'Jupiter', type: 'contraparallel' as const, orb: 0.7 },
    ];

    const { container } = render(
      <AstroDeclinationLadder
        natalDeclinations={natalDecls}
        progressedDeclinations={progDecls}
        parallels={parallels}
        height={560}
      />
    );

    expect(screen.getByText('赤纬图')).toBeInTheDocument();
    expect(screen.getByText('本命')).toBeInTheDocument();
    expect(screen.getByText('推运')).toBeInTheDocument();
    expect(screen.getByText('出界 +23°26′')).toBeInTheDocument();
    expect(screen.getByText('出界 −23°26′')).toBeInTheDocument();
    expect(screen.getByText('赤道 0°')).toBeInTheDocument();
    expect(screen.getByText('朱砂＝出界 ±23°26′')).toBeInTheDocument();

    // 检查平行/反平行线是否绘制
    const svgLines = container.querySelectorAll('svg line');
    expect(svgLines.length).toBeGreaterThan(10);
  });

  it('AstroDeclinationOriginalPanel 渲染右栏控制与推运法子页签', () => {
    const mockChart = {
      params: {
        date: '2000/01/01',
        time: '12:00:00',
        zone: '+08:00',
        lat: '39N54',
        lon: '116E28',
      },
      chart: {
        objects: [{ id: 'Sun', lon: 280.0, lat: 0.0 }],
      },
    };

    render(<AstroDeclinationOriginalPanel chart={mockChart} />);

    // 标题与控制项（仅选择小推运时显示月长算法）
    expect(screen.getByRole('region', {name: '赤纬推运控制'})).toBeInTheDocument();
    expect(screen.getByRole('button', {name: '赤纬推运目标时间'})).toBeInTheDocument();
    expect(screen.queryByRole('combobox', {name: '月长算法'})).toBeNull();
    expect(screen.getByRole('button', {name: '确定'})).toBeInTheDocument();

    // 三个方法子页签
    expect(screen.getByRole('radio', { name: '二次推运' })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: '三次推运' })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: '小推运' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('radio', { name: '小推运' }));
    expect(screen.getByRole('combobox', {name: '月长算法'})).toBeInTheDocument();

    // 点击切换子页签
    fireEvent.click(screen.getByRole('radio', { name: '三次推运' }));
    expect(screen.getByRole('radio', { name: '三次推运' })).toHaveAttribute('aria-checked', 'true');
    expect(screen.queryByRole('combobox', {name: '月长算法'})).toBeNull();
  });

  it('AstroDeclinationLadder 支持高亮联动与交互回调', () => {
    const natalDecls = [{ id: 'Sun', decl: 12.0 }, { id: 'Moon', decl: -15.0 }];
    const progDecls = [{ id: 'Sun', decl: 12.1 }, { id: 'Mars', decl: 5.0 }];
    const parallels = [{ a: 'Sun', b: 'Sun', type: 'parallel' as const, orb: 0.1 }];
    const selected: Array<{ side: 'natal' | 'prog'; id: string }> = [];

    render(
      <AstroDeclinationLadder
        natalDeclinations={natalDecls}
        progressedDeclinations={progDecls}
        parallels={parallels}
        highlight={{ point: { side: 'prog', id: 'Sun' } }}
        onPointSelect={(pt) => selected.push(pt)}
      />
    );

    const buttons = screen.getAllByRole('button');
    const progSun = buttons.find((b) => b.getAttribute('title')?.includes('推运赤纬') && b.getAttribute('title')?.includes('太阳'));
    const natalMoon = buttons.find((b) => b.getAttribute('title')?.includes('本命赤纬') && b.getAttribute('title')?.includes('月亮'));
    expect(progSun).toHaveClass('is-highlighted');
    expect(progSun).toHaveAttribute('aria-pressed', 'true');
    expect(natalMoon).toHaveClass('is-dimmed');

    fireEvent.click(progSun!);
    expect(selected).toEqual([{ side: 'prog', id: 'Sun' }]);
  });
});
