import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AiPromptComposer, type AiPromptComposerProps } from '../src/ai/AiPromptComposer';
import { AiAdvancedPanel } from '../src/ai/AiAdvancedPanel';
import { AiMountReferences } from '../src/ai/AiMountReferences';
import { AiResumeDialog } from '../src/ai/AiResumeDialog';
import { DEFAULT_ADVANCED_SETTINGS } from '../src/ai/aiWorkspaceStore';
import { AiTechniqueSelector } from '../src/ai/AiTechniqueSelector';
import { MobileTechniquesPage } from '../src/MobileTechniquesPage';
import { TarotSidebarSettings } from '../src/renderers/tarot/TarotSidebarSettings';
import { originalDefaults, sourceDeck } from '../src/renderers/tarot/starqueNativeContract';
import { UranianPeopleSelect } from '../src/renderers/germany/UranianPeopleSelect';
import { TarotLensStage } from '../src/renderers/tarot/TarotLensStage';
import { TarotCardsStage } from '../src/renderers/tarot/TarotCardsStage';

afterEach(() => vi.unstubAllGlobals());

describe('shared UI interaction semantics', () => {
  it('changes the resume preference from its associated label', () => {
    function Fixture() {
      const [enabled, setEnabled] = useState(false);
      return <AiResumeDialog open sessions={[]} activeId={null} autoResume={enabled} notice=""
        onAutoResumeChange={setEnabled} onClose={vi.fn()} onSelect={vi.fn()} />;
    }
    render(<Fixture />);
    const checkbox = screen.getByRole('checkbox', { name: '启动时继续上次选择' });
    expect(checkbox).not.toBeChecked();
    fireEvent.click(screen.getByText('启动时继续上次选择'));
    expect(checkbox).toBeChecked();
  });

  it('updates AI advanced settings from the associated checkbox label', () => {
    function Fixture() {
      const [settings, setSettings] = useState({ ...DEFAULT_ADVANCED_SETTINGS, jsonOutput: false });
      return <AiAdvancedPanel settings={settings} onChangeSettings={setSettings} />;
    }
    render(<Fixture />);
    const checkbox = screen.getByRole('checkbox', { name: 'JSON 输出模式' });
    expect(checkbox).not.toBeChecked();
    fireEvent.click(screen.getByText('JSON 输出模式'));
    expect(checkbox).toBeChecked();
  });

  it('keeps reference selection controlled, keyboard operable, and disabled when requested', () => {
    function Fixture({ disabled }: { disabled: boolean }) {
      const [selected, setSelected] = useState<string[]>([]);
      return <AiMountReferences materials={[{ id: 'm', name: '资料甲' } as any]} bundles={[{ id: 'b', name: '组合乙' } as any]}
        selected={new Set(selected)} prompt="" disabled={disabled} missing={[]} onChange={setSelected}
        onPromptChange={vi.fn()} onPromptBlur={vi.fn()} onOpenLibrary={vi.fn()} />;
    }
    const view = render(<Fixture disabled={false} />);
    const material = screen.getByRole('checkbox', { name: '资料 资料甲' });
    fireEvent.click(screen.getByText('资料甲'));
    expect(material).toBeChecked();
    const bundle = screen.getByRole('checkbox', { name: '组合 组合乙' });
    bundle.focus();
    fireEvent.keyDown(bundle, { key: ' ' });
    fireEvent.keyUp(bundle, { key: ' ' });
    expect(bundle).toBeChecked();
    view.rerender(<Fixture disabled />);
    expect(material).toHaveAttribute('aria-disabled', 'true');
    fireEvent.click(material);
    expect(material).toBeChecked();
  });
  it('associates an archive row with its checkbox and toggles only once', () => {
    const toggle = vi.fn();
    const props: AiPromptComposerProps = { sources: [{ id: 'a', name: '测试存档', kind: 'astrology',
      params: { date: '2000-01-01', time: '12:00:00', zone: '+08:00', latitude: 30, longitude: 120, gender: 'male' },
      coreVersion: 'test', calculatedAt: '2026-01-01' }], ids: [], onToggleSource: toggle,
      busy: false, isJobActive: false, parent: null, onPreparePreview: vi.fn(), preview: null, consent: false, onSetConsent: vi.fn(),
      question: '', onSetQuestion: vi.fn(), template: 'general', onSetTemplate: vi.fn(), isStreaming: false,
      onSendStreamChat: vi.fn(), canSubmit: false, onSubmit: vi.fn(), mode: 'inspector-full' };
    render(<AiPromptComposer {...props} />);
    const caption = screen.getByText('测试存档');
    const row = caption.closest('label');
    expect(row).not.toBeNull();
    expect(within(row!).getByRole('checkbox', { name: '测试存档' })).toBeInTheDocument();
    fireEvent.click(caption);
    expect(toggle).toHaveBeenCalledExactlyOnceWith('a');
  });

  it('associates a technique row with its checkbox and toggles only once', () => {
    const toggle = vi.fn();
    render(<AiTechniqueSelector techniqueContext={{ summary: '', fullText: '' }} currentChart={null} selectedTechniques={[]}
      techniqueCategory="all" setTechniqueCategory={vi.fn()} displayedTechniques={[{ key: 'fixture', name: '测试技法', category: 'western', description: '测试说明' }]}
      onToggleTechnique={toggle} onSelectAll={vi.fn()} onSelectRecommended={vi.fn()} onClearAll={vi.fn()} onLoadCurrentChart={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: '选择技法详情与扩展选项' }));
    const caption = screen.getByText('测试技法');
    const row = caption.closest('label');
    expect(row).not.toBeNull();
    expect(within(row!).getByRole('checkbox', { name: '测试技法' })).toBeInTheDocument();
    fireEvent.click(caption);
    expect(toggle).toHaveBeenCalledExactlyOnceWith('fixture');
  });

  it('names the tarot radio group and exposes the reading system disclosure as a button', () => {
    const deck = sourceDeck('rws');
    const noop = vi.fn();
    const props = { castTime: '', setCastTime: noop, stepSize: '1m', setStepSize: noop, coords: '', adjustTime: noop, handleSetNow: noop,
      school: 'rws', setSchool: noop, spreadMode: 'three', setSpreadMode: noop, cardStyle: 'symbol', setCardStyle: noop,
      allowReversed: true, setAllowReversed: noop, showAdvanced: false, setShowAdvanced: noop, hasBaseCard: false, setHasBaseCard: noop,
      hasCutCard: false, setHasCutCard: noop, majorCover: false, setMajorCover: noop, hasBlankCard: false, setHasBlankCard: noop,
      deckHasRealArt: true, native: { deck, spreadId: 'three', settings: originalDefaults(deck), changeSetting: noop, seedMode: 'birth',
        setSeedMode: noop, manualSeed: '', setManualSeed: noop, clarifier: false, setClarifier: noop, lockSeed: noop, hasSeed: true,
        geo: { lat: '', lon: '' }, setGeo: noop, zone: '+08:00', setZone: noop, openLocation: noop, confirmTime: noop } } as any;
    render(<TarotSidebarSettings {...props} />);
    expect(screen.getByRole('radiogroup', { name: '牌面渲染模式' })).toBeInTheDocument();
    const trigger = screen.getByRole('button', { name: /读法体系/ });
    expect(trigger).toHaveAttribute('aria-expanded', 'true');
    fireEvent.click(trigger);
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByText('含义体系')).not.toBeInTheDocument();
  });

  it('skips empty chapters when moving through the technique library navigation', () => {
    vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
    render(<MobileTechniquesPage modules={[]} kind="astrology" onSelectTechnique={vi.fn()} onSelectTarget={vi.fn()} />);
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: '法奇门' } });
    const nav = within(screen.getByRole('navigation', { name: '术数境界分类' }));
    const overview = nav.getByRole('button', { name: /全部/ });
    const oracle = nav.getByRole('button', { name: /易与三式/ });
    overview.focus();
    fireEvent.keyDown(overview, { key: 'ArrowRight' });
    expect(oracle).toHaveFocus();
    fireEvent.keyDown(oracle, { key: 'ArrowRight' });
    expect(overview).toHaveFocus();
  });

  it('opens the people picker as a dialog button and keeps ordered selections', () => {
    function Fixture() {
      const [selected, setSelected] = useState<string[]>([]);
      return <UranianPeopleSelect options={[{ id: 'a', label: '甲', group: '当前盘' }, { id: 'b', label: '乙', group: '命盘库' }]}
        selected={selected} onChange={setSelected} />;
    }
    render(<Fixture />);
    const trigger = screen.getByRole('button', { name: '合盘叠加' });
    fireEvent.click(trigger);
    expect(screen.getByRole('dialog', { name: '选择叠盘人' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('checkbox', { name: '乙' }));
    fireEvent.click(screen.getByRole('checkbox', { name: '甲' }));
    const removals = screen.getAllByRole('button', { name: /移除叠盘人/ });
    expect(removals.map(button => button.getAttribute('aria-label'))).toEqual(['移除叠盘人乙', '移除叠盘人甲']);
  });

  it('keeps card selection and reversal as separate keyboard controls', () => {
    const select = vi.fn(), reverse = vi.fn();
    const card = { id: 'fixture', nameZh: '测试牌', nameEn: 'Test', numeral: 'I', symbol: '✦', uprightKeywords: [], reversedKeywords: [] };
    render(<TarotCardsStage spread={[{ card, isReversed: false, positionLabel: '过去' } as any]} selectedIdx={0} setSelectedIdx={select}
      school="RWS" cardStyle="symbol" handleToggleCardOrientation={reverse} />);
    const cardButton = screen.getByRole('button', { name: '查看过去牌位：测试牌（正位）' });
    const flipButton = screen.getByRole('button', { name: '翻转测试牌正逆位，当前为正位' });
    expect(cardButton).not.toContainElement(flipButton);
    for (const key of ['Enter', ' ']) {
      expect(fireEvent.keyDown(flipButton, { key })).toBe(true);
      expect(fireEvent.keyUp(flipButton, { key })).toBe(true);
      expect(select).not.toHaveBeenCalled();
      fireEvent.click(flipButton); // Native button activation after the keyboard events.
    }
    expect(reverse).toHaveBeenCalledTimes(2);
    expect(select).not.toHaveBeenCalled();
    fireEvent.click(cardButton);
    expect(select).toHaveBeenCalledExactlyOnceWith(0);
  });

  it('moves between tarot report tabs and exposes the corresponding panel', async () => {
    const deck = sourceDeck('rws');
    function Fixture() {
      const [tab, setTab] = useState<any>('overview');
      const noop = vi.fn();
      return <TarotLensStage activeTab="overview" setActiveTab={noop} stats={{} as any} activeCardPos={{} as any} activeSchoolVariant={{}}
        school="rws" spread={[]} native={{ result: null, selectedIdx: 0, tab, setTab, settings: originalDefaults(deck), changeSetting: noop,
          clarifier: false, setClarifier: noop, exportTxt: noop, copyReport: noop }} />;
    }
    render(<Fixture />);
    const list = screen.getByRole('tablist', { name: '透镜视角切换' });
    const tabs = within(list).getAllByRole('tab');
    expect(tabs.filter(tab => tab.tabIndex === 0)).toHaveLength(1);
    for (const tab of tabs) {
      const panel = document.getElementById(tab.getAttribute('aria-controls') || '');
      expect(panel).toHaveAttribute('role', 'tabpanel');
      expect(panel).toHaveAttribute('aria-labelledby', tab.id);
    }
    tabs[0].focus();
    fireEvent.keyDown(tabs[0], { key: 'ArrowRight' });
    await waitFor(() => expect(tabs[1]).toHaveFocus());
    expect(tabs[1]).toHaveAttribute('aria-selected', 'true');
    const panel = document.getElementById(tabs[1].getAttribute('aria-controls') || '');
    expect(panel).toHaveAttribute('role', 'tabpanel');
    expect(panel).toHaveAttribute('aria-labelledby', tabs[1].id);
  });

});
