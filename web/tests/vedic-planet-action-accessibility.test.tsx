import React, { useState } from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { VedicEastChart } from '../src/renderers/vedic/VedicEastChart';
import { VedicNorthChart } from '../src/renderers/vedic/VedicNorthChart';
import { VedicSouthChart } from '../src/renderers/vedic/VedicSouthChart';

const chartObj = {
  chart: { objects: [{ id: 'Sun', lon: 15 }, { id: 'Moon', lon: 70 }] },
  jyotish: { grahaDrishti: [{ giver: 'Sun', targetSign: 'Leo' }] },
};
const charts = [['东印', VedicEastChart], ['北印', VedicNorthChart], ['南印', VedicSouthChart]] as const;

afterEach(cleanup);

describe('印度盘行星操作', () => {
  it.each(charts)('%s 行星通过按钮切换受控相映源', (_name, Chart) => {
    const selected = vi.fn();
    function Fixture() {
      const [source, setSource] = useState<string | null>(null);
      return <Chart chartObj={chartObj} aspectSourceId={source} onPlanetClick={id => {
        selected(id);
        setSource(previous => previous === id ? null : id);
      }} />;
    }
    const { container } = render(<Fixture />);
    const sun = screen.getByRole('button', { name: '太阳 15°，相映照见' });
    expect(sun).toHaveAttribute('type', 'button');
    expect(sun).not.toHaveAttribute('title');
    expect(sun).toHaveAttribute('aria-pressed', 'false');
    fireEvent.click(sun);
    expect(selected).toHaveBeenLastCalledWith('Sun');
    expect(sun).toHaveAttribute('aria-pressed', 'true');
    expect(container.querySelector('[data-india-aspected-sign="5"]')).toBeInTheDocument();
    fireEvent.click(sun);
    expect(sun).toHaveAttribute('aria-pressed', 'false');
    expect(container.querySelector('[data-india-aspected-sign]')).toBeNull();
  });

  it('键盘焦点展示星体提示，Escape 可关闭且保留焦点', async () => {
    render(<VedicSouthChart chartObj={chartObj} onPlanetClick={vi.fn()} />);
    const sun = screen.getByRole('button', { name: '太阳 15°，相映照见' });
    act(() => sun.focus());
    expect(sun).toHaveFocus();
    const tooltip = await screen.findByRole('tooltip');
    expect(tooltip).toHaveTextContent('太阳 15°');
    expect(tooltip).toHaveTextContent('点击查看相映照见');
    expect(sun).toHaveAttribute('aria-describedby', tooltip.id);
    fireEvent.keyDown(sun, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('tooltip')).toBeNull());
    expect(sun).toHaveFocus();
  });

  it.each(charts)('%s 无行星回调时保持静态文本', (_name, Chart) => {
    render(<Chart chartObj={chartObj} />);
    expect(screen.queryByRole('button', { name: /太阳.*相映照见/ })).toBeNull();
    expect(screen.getByTitle('太阳 15°').tagName).toBe('SPAN');
  });
});
