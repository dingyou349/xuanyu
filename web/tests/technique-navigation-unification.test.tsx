import { useState } from 'react';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { TechniquePage } from '../src/pages/technique/TechniquePage';
import { TECHNIQUE_MENU } from '../src/design/techniqueMenu';

afterEach(() => vi.unstubAllGlobals());

function ResultDraft() {
  const [value, setValue] = useState('');
  return <label>判读草稿<input value={value} onChange={event => setValue(event.target.value)} /></label>;
}

describe('各工作台共享的技法页签', () => {
  it.each(['auxchart', 'relativechart', 'shusuan', 'mingother', 'cnyibu', 'calendar', 'cntradition', 'zeri'])(
    '%s 的当前页签关联真实结果面板，切换后保留同一份结果草稿', async menuId => {
      const menu = TECHNIQUE_MENU.find(item => item.id === menuId)!;
      const tabs = menu.subtabs!.map(tab => ({ id: tab.id, label: tab.label }));
      const changed = vi.fn();
      function Fixture() {
        const [active, setActive] = useState(tabs[0].id);
        return <TechniquePage kind={menu.kind ?? 'astrology'} label={menu.label} mode="natal" step="result"
          input={<div>出生资料</div>} result={<ResultDraft />} subTabs={tabs}
          activeSubtab={active} onSelectSubtab={value => { changed(value); setActive(value); }} />;
      }
      render(<Fixture />);
      const list = screen.getByRole('tablist', { name: `${menu.label}子技法` });
      expect(list.closest('[data-workbench-rail]')).toHaveAttribute('data-workbench-rail', 'right');
      const first = within(list).getByRole('tab', { name: tabs[0].label });
      const panel = screen.getByRole('tabpanel', { name: tabs[0].label });
      expect(panel).toContainElement(screen.getByRole('textbox', { name: '判读草稿' }));
      expect(first).toHaveAttribute('aria-controls', panel.id);
      expect(within(list).getAllByRole('tab').filter(tab => tab.tabIndex === 0)).toHaveLength(1);
      fireEvent.change(screen.getByRole('textbox', { name: '判读草稿' }), { target: { value: '保留这段判读' } });
      act(() => first.focus());
      fireEvent.keyDown(first, { key: 'ArrowDown' });
      const next = within(list).getByRole('tab', { name: tabs[1].label });
      await waitFor(() => expect(next).toHaveFocus());
      expect(changed).toHaveBeenCalledExactlyOnceWith(tabs[1].id);
      expect(next).toHaveAttribute('aria-selected', 'true');
      const currentPanel = screen.getByRole('tabpanel', { name: tabs[1].label });
      expect(currentPanel).toBe(panel);
      expect(currentPanel).toContainElement(screen.getByRole('textbox', { name: '判读草稿' }));
      expect(screen.getByRole('textbox', { name: '判读草稿' })).toHaveValue('保留这段判读');
      expect(screen.getAllByRole('tabpanel')).toHaveLength(1);
    },
  );

  it('由右侧栏切为手机横轨时保留当前项和结果节点', () => {
    const listeners = new Set<() => void>();
    let compact = false;
    vi.stubGlobal('matchMedia', (media: string) => ({
      media, get matches() { return compact; },
      addEventListener: (_event: string, callback: () => void) => listeners.add(callback),
      removeEventListener: (_event: string, callback: () => void) => listeners.delete(callback),
    }));
    render(<TechniquePage kind="germany" label="辅盘" mode="natal" step="result" input={null}
      result={<ResultDraft />} subTabs={[{ id: 'map', label: '占星地图' }, { id: 'harmonic', label: '调波盘' }]}
      activeSubtab="harmonic" onSelectSubtab={() => {}} />);
    const panel = screen.getByRole('tabpanel', { name: '调波盘' });
    const input = screen.getByRole('textbox', { name: '判读草稿' });
    fireEvent.change(input, { target: { value: '手机继续编辑' } });
    act(() => { compact = true; listeners.forEach(callback => callback()); });
    expect(screen.getByRole('tablist', { name: '辅盘子技法' })).not.toHaveAttribute('aria-orientation', 'vertical');
    expect(screen.getByRole('tabpanel', { name: '调波盘' })).toBe(panel);
    expect(screen.getByRole('textbox', { name: '判读草稿' })).toBe(input);
    expect(input).toHaveValue('手机继续编辑');
    expect(screen.getByRole('tab', { name: '调波盘' })).toHaveAttribute('aria-selected', 'true');
  });
});
