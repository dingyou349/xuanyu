import React, { useState } from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AstroDirectBoard } from '../src/direction/AstroDirectBoard';
import { PdColumnFilter } from '../src/direction/components/PdColumnFilter';
import { PdToolbar } from '../src/direction/components/PdToolbar';
import { PdColumnModal } from '../src/direction/components/PdModals';
import { ReturnLocationPicker } from '../src/direction/ReturnLocationPicker';
import { AstroDateTimeLocationSection } from '../src/renderers/astroSettings/AstroDateTimeLocationSection';
import { DEFAULT_ASTRO_SETTINGS } from '../src/renderers/astroSettings/astroSettingsConstants';
import { DivinationTimeField } from '../src/renderers/horary/DivinationTimeField';
import { DualTabs } from '../src/renderers/relative/relativePanelCommon';

vi.mock('../src/direction/AstroPrimaryDirectionTable', () => ({ AstroPrimaryDirectionTable: () => null }));

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe('占星与推运交互的键盘访问', () => {
  it('星运侧栏使用垂直 shadcn Tabs 语义并支持方向键切换', async () => {
    const onActiveTechniqueChange = vi.fn();
    const radix = { profileKey: 'p', requestId: 1, status: 'loading', chart: null, params: {}, error: '', recalculate: async () => true } as any;
    function Fixture() {
      const [tab, setTab] = useState('jaynesprog');
      return <AstroDirectBoard radix={radix} currentTab={tab} onActiveTechniqueChange={value => { setTab(value); onActiveTechniqueChange(value); }} />;
    }
    render(<Fixture />);
    const sidebar = screen.getByRole('tablist', { name: '推运技法列表' });
    expect(sidebar).toHaveAttribute('aria-orientation', 'vertical');
    const tabs = within(sidebar).getAllByRole('tab');
    expect(tabs.length).toBeGreaterThan(20);
    expect(within(sidebar).getAllByRole('tab').filter(tab => tab.tabIndex === 0)).toHaveLength(1);
    const first = screen.getByRole('tab', { name: '赤纬推运' });
    expect(first).toHaveAttribute('aria-selected', 'true');
    act(() => first.focus());
    fireEvent.keyDown(first, { key: 'ArrowDown' });
    await waitFor(() => expect(screen.getByRole('tab', { name: '恒星推运' })).toHaveFocus());
    expect(onActiveTechniqueChange).toHaveBeenCalledExactlyOnceWith('vedicprog');
    expect(screen.getByRole('tab', { name: '恒星推运' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('tabpanel', { name: '恒星推运' })).toHaveAttribute('id', screen.getByRole('tab', { name: '恒星推运' }).getAttribute('aria-controls'));
    fireEvent.keyDown(screen.getByRole('tab', { name: '恒星推运' }), { key: 'End' });
    await waitFor(() => expect(screen.getByRole('tab', { name: '时主轮转' })).toHaveFocus());
    fireEvent.keyDown(screen.getByRole('tab', { name: '时主轮转' }), { key: 'Home' });
    await waitFor(() => expect(first).toHaveFocus());
  });

  it('窄工作台的横轨使用同一组页签并由左右键切换', async () => {
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: query === '(max-width: 900px)', addEventListener: () => {}, removeEventListener: () => {},
    }));
    const radix = { profileKey: 'p', requestId: 1, status: 'loading', chart: null, params: {}, error: '', recalculate: async () => true } as any;
    function Fixture() {
      const [tab, setTab] = useState('jaynesprog');
      return <AstroDirectBoard radix={radix} currentTab={tab} onActiveTechniqueChange={setTab} />;
    }
    render(<Fixture />);
    const list = screen.getByRole('tablist', { name: '推运技法列表' });
    expect(list).not.toHaveAttribute('aria-orientation', 'vertical');
    expect(screen.getAllByRole('tablist', { name: '推运技法列表' })).toHaveLength(1);
    const first = within(list).getByRole('tab', { name: '赤纬推运' });
    act(() => first.focus());
    fireEvent.keyDown(first, { key: 'ArrowRight' });
    await waitFor(() => expect(within(list).getByRole('tab', { name: '恒星推运' })).toHaveFocus());
    expect(within(list).getByRole('tab', { name: '恒星推运' })).toHaveAttribute('aria-selected', 'true');
  });

  it('手机以当前推运为入口，在分组抽屉中切换全部技法', async () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener: () => {}, removeEventListener: () => {} }));
    const radix = { profileKey: 'p', requestId: 1, status: 'loading', chart: null, params: {}, error: '', recalculate: async () => true } as any;
    function Fixture() {
      const [tab, setTab] = useState('jaynesprog');
      return <AstroDirectBoard radix={radix} currentTab={tab} onActiveTechniqueChange={setTab} />;
    }
    render(<Fixture />);
    expect(screen.queryByRole('tablist', { name: '推运技法列表' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /推运技法.*赤纬推运/ }));
    const drawer = screen.getByRole('dialog', { name: /全部星运推运技法/ });
    fireEvent.click(within(drawer).getByRole('button', { name: /恒星推运/ }));
    expect(await screen.findByRole('button', { name: /推运技法.*恒星推运/ })).toBeVisible();
  });

  it('全部技法抽屉接收焦点并可用 Escape 返回入口', async () => {
    const radix = { profileKey: 'p', requestId: 1, status: 'loading', chart: null, params: {}, error: '', recalculate: async () => true } as any;
    render(<AstroDirectBoard radix={radix} currentTab="primarydirect" onActiveTechniqueChange={() => {}} />);
    const trigger = screen.getByRole('button', { name: /全部技法/ });
    trigger.focus(); fireEvent.click(trigger);
    const drawer = screen.getByRole('dialog', { name: /全部星运推运技法/ });
    await waitFor(() => expect(drawer.contains(document.activeElement)).toBe(true));
    fireEvent.keyDown(document.activeElement!, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog', { name: /全部星运推运技法/ })).toBeNull());
    await waitFor(() => expect(trigger).toHaveFocus());
  });

  it('主限筛选用 Escape 应用星体草稿并回到入口', async () => {
    const applied = vi.fn();
    render(<PdColumnFilter label="迫星" options={[{ value: 'Sun', label: '太阳' }]} selected={[]} onApply={applied} />);
    const trigger = screen.getByRole('button', { name: '迫星筛选' });
    trigger.focus(); fireEvent.click(trigger);
    const popup = screen.getByRole('dialog', { name: '迫星筛选' });
    await waitFor(() => expect(popup.contains(document.activeElement)).toBe(true));
    fireEvent.click(within(popup).getByRole('checkbox', { name: '太阳' }));
    fireEvent.keyDown(document.activeElement!, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog', { name: '迫星筛选' })).toBeNull());
    expect(applied).toHaveBeenLastCalledWith(['Sun']);
    await waitFor(() => expect(trigger).toHaveFocus());
  });

  it('主限筛选在外部按钮点击之前只提交一次草稿', () => {
    const order: string[] = [];
    const applied = vi.fn((values: string[]) => order.push(`apply:${values.join(',')}`));
    render(<><PdColumnFilter label="迫星" options={[{ value: 'Sun', label: '太阳' }]} selected={[]} onApply={applied} />
      <button onClick={() => order.push('outside-click')}>外部操作</button></>);
    fireEvent.click(screen.getByRole('button', { name: '迫星筛选' }));
    fireEvent.click(within(screen.getByRole('dialog', { name: '迫星筛选' })).getByRole('checkbox', { name: '太阳' }));
    const outside = screen.getByRole('button', { name: '外部操作' });
    fireEvent.pointerDown(outside, { pointerType: 'mouse' });
    expect(applied).toHaveBeenCalledTimes(1);
    expect(applied).toHaveBeenCalledWith(['Sun']);
    fireEvent.pointerUp(outside, { pointerType: 'mouse' });
    fireEvent.click(outside);
    expect(order).toEqual(['apply:Sun', 'outside-click']);
    expect(screen.queryByRole('dialog', { name: '迫星筛选' })).toBeNull();
  });

  it('主限日期筛选年份输入有程序名称', () => {
    render(<PdColumnFilter label="日期" date selected={[]} onApply={() => {}} />);
    fireEvent.click(screen.getByRole('button', { name: '日期筛选' }));
    expect(screen.getByRole('textbox', { name: '日期筛选年份' })).toBeInTheDocument();
  });

  it('桌面显示列对话框接收焦点并可用 Escape 返回入口', async () => {
    function Fixture() {
      const [open, setOpen] = useState(false);
      return <><button className="pd-column-trigger" onClick={() => setOpen(true)}>列</button>
        <PdColumnModal isOpen={open} onClose={() => setOpen(false)} visibleCols={[]} setVisibleCols={() => {}} orbYears={1} setOrbYears={() => {}} />
      </>;
    }
    render(<Fixture />);
    const trigger = screen.getByRole('button', { name: '列' });
    trigger.focus(); fireEvent.click(trigger);
    const dialog = screen.getByRole('dialog', { name: '显示列' });
    await waitFor(() => expect(dialog.contains(document.activeElement)).toBe(true));
    fireEvent.keyDown(document.activeElement!, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog', { name: '显示列' })).toBeNull());
    await waitFor(() => expect(trigger).toHaveFocus());
  });

  it('地点搜索可通过方向键和 Enter 暂存城市坐标', async () => {
    const confirm = vi.fn();
    render(<ReturnLocationPicker isOpen initialLatitude={30} initialLongitude={120} onConfirm={confirm} onCancel={() => {}} />);
    const search = screen.getByRole('combobox', { name: '搜索城市地区' });
    fireEvent.change(search, { target: { value: '东京' } });
    await waitFor(() => expect(screen.getAllByRole('option')[0]).toHaveTextContent('东京'));
    fireEvent.keyDown(search, { key: 'ArrowDown' });
    expect(search.getAttribute('aria-activedescendant')).toBeTruthy();
    fireEvent.keyDown(search, { key: 'Enter' });
    fireEvent.click(screen.getByRole('button', { name: '确定' }));
    expect(confirm).toHaveBeenCalledWith(expect.objectContaining({ fullName: expect.stringContaining('东京'), latitude: expect.any(Number) }));
  });

  it('占断时间弹层接收焦点，Escape 返回时间入口', async () => {
    render(<DivinationTimeField label="卜卦" value={{ date: '2026-11-03', time: '21:23:43', zone: '+08:00' }} onCommit={() => {}} />);
    const trigger = screen.getByRole('button', { name: '卜卦时间' });
    trigger.focus(); fireEvent.click(trigger);
    const popup = screen.getByRole('dialog', { name: '卜卦时间编辑器' });
    await waitFor(() => expect(popup.contains(document.activeElement)).toBe(true));
    fireEvent.keyDown(document.activeElement!, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog', { name: '卜卦时间编辑器' })).toBeNull());
    await waitFor(() => expect(trigger).toHaveFocus());
  });

  // The selected person changes as keyboard focus moves.
  it('合盘双方选择以方向键切换并移动焦点', async () => {
    function Fixture() {
      const [active, setActive] = useState<'A' | 'B'>('A');
      return <DualTabs active={active} onChange={setActive} labels={['甲', '乙']} />;
    }
    render(<Fixture />);
    const group = screen.getByRole('radiogroup', { name: '双盘切换' });
    const first = within(group).getByRole('radio', { name: '甲', checked: true });
    first.focus(); fireEvent.keyDown(first, { key: 'ArrowRight' });
    const second = within(group).getByRole('radio', { name: '乙' });
    await waitFor(() => expect(second).toHaveFocus());
    expect(second).toBeChecked();
    expect(first).toHaveAttribute('tabindex', '-1');
  });

  it('主限移动数据视图以方向键切换并保留参数入口', async () => {
    const filter = vi.fn();
    function Fixture() {
      const [mode, setMode] = useState<'cards' | 'table'>('cards');
      const props = { pdPreset: 'ptolemy', pdProjection: 'horosa_legacy', pdGeometry: 'mundane',
        pdParallel: false, pdFrame: 'P', pdFramework: 'aspect', pdTimeKey: 'Ptolemy',
        pdTimeKeyCustom: null, pdType: 0, pdDirect: true, pdConverse: false, pdYears: 80,
        extCount: 0, extModalOpen: false, colModalOpen: false, dirty: false, loading: false,
        mobileViewMode: mode, setMobileViewMode: setMode, setMobileFilterOpen: filter } as any;
      return <><PdToolbar {...props} /><output data-testid="mode">{mode}</output></>;
    }
    render(<Fixture />);
    const group = screen.getByRole('radiogroup', { name: '主限移动视图' });
    const cards = within(group).getByRole('radio', { name: '卡片流', checked: true });
    cards.focus(); fireEvent.keyDown(cards, { key: 'ArrowRight' });
    const table = within(group).getByRole('radio', { name: '数据表' });
    await waitFor(() => expect(table).toHaveFocus());
    expect(table).toBeChecked();
    expect(screen.getByTestId('mode')).toHaveTextContent('table');
    fireEvent.click(screen.getByRole('button', { name: '参数' }));
    expect(filter).toHaveBeenCalledWith(true);
  });

  it('命盘单盘和多盘选择有可访问的组名', () => {
    const noop = () => {};
    render(<AstroDateTimeLocationSection settings={DEFAULT_ASTRO_SETTINGS} updateSetting={noop} dateTime="2000-01-01 12:00:00"
      onDateTimeChange={noop} cityName="北京" onChooseLocation={noop} lat={39.9}
      lon={116.4} onStepTime={noop} onSetNow={noop} onTriggerRecalc={noop} />);
    expect(screen.getByRole('radiogroup', { name: '命盘模式' })).toBeInTheDocument();
  });
});
