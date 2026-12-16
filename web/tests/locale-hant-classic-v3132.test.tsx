import { render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import * as converter from '../src/locale/scriptConvert/hantConverter.js';
import { Locale } from 'opencc-js/cn2t';
import { applyScriptMode, __resetScriptModeForTest, __setConverterForTest } from '../src/locale/scriptMode.js';
import XuanShiSearch from '../src/xuanshi/XuanShiSearch';
import * as dataService from '../src/xuanshi/dataService';
import oracle from './fixtures/hant-classic-v3132-oracle.json';

afterEach(async () => {
  await applyScriptMode('hans');
  __resetScriptModeForTest();
  vi.restoreAllMocks();
});

describe('3.13.2 玄史古籍繁体', () => {
  it.each(oracle.cases)('与 3.13.2 转换器一致：$input', ({ input, classic, general }) => {
    expect(converter.toHantClassic(input)).toBe(classic);
    // The frozen 1.3.1 oracle stays intact. OpenCC 1.4.2 adds this complete
    // ST phrase, preserving the book title's 里 instead of the generic 裡.
    const wordDelta = input === '太平里与邻里步里客谈'
      ? { before: '太平裡與鄰里步裡客談', after: '太平裡與鄰里步里客談' } : null;
    if (wordDelta) expect(general).toBe(wordDelta.before);
    expect(converter.toHant(input)).toBe(wordDelta?.after ?? general);
  });

  it('OpenCC 1.4.2 的通用差异来自完整词条，旧古籍金标继续保留', () => {
    expect(Locale.from.cn.flat().some(dict => typeof dict === 'string' && dict.split('|').includes('步里客谈 步里客談'))).toBe(true);
  });

  it('保留古人姓名和里坊，只把明确的词义转成範与裡', () => {
    const classic = (converter as any).toHantClassic;
    expect(classic('范晔居昭国里，问范曰')).toBe('范曄居昭國里，問范曰');
    expect(classic('范文正公，能大师范阳人')).toBe('范文正公，能大師范陽人');
    expect(classic('洪范九畴，心里和这里')).toBe('洪範九疇，心裡和這裡');
    expect(converter.toHant('时间范围')).toBe('時間範圍');
    expect(converter.toHant('核验里和十神里，见克便忧')).toBe('核驗裡和十神裡，見剋便憂');
  });

  it('古籍富文本保留结构，动态原文转换且切回简体', async () => {
    __resetScriptModeForTest();
    __setConverterForTest(converter.toHant, undefined, converter);
    const view = render(<article className="xuanyu-script-classic"><strong>范晔</strong><span>居昭国里</span><em>洪范九畴</em><input aria-label="原文编辑" defaultValue="范晔" /></article>);
    await applyScriptMode('hant');
    expect(view.container.querySelector('strong')).toHaveTextContent('范曄');
    expect(view.container.querySelector('span')).toHaveTextContent('居昭國里');
    expect(view.container.querySelector('em')).toHaveTextContent('洪範九疇');
    expect(screen.getByLabelText('原文編輯')).toHaveValue('范晔');
    const added = document.createElement('p');
    added.textContent = '范明友居太平国里';
    view.container.querySelector('article')!.appendChild(added);
    await waitFor(() => expect(added).toHaveTextContent('范明友居太平國里'));
    await applyScriptMode('hans');
    expect(view.container.querySelector('strong')).toHaveTextContent('范晔');
    expect(view.container.querySelector('em')).toHaveTextContent('洪范九畴');
    expect(added).toHaveTextContent('范明友居太平国里');
    expect(view.container.querySelector('article')?.children).toHaveLength(5);
  });

  it('搜索实际原文使用古籍口径，白话与界面仍用通用口径，切回可还原', async () => {
    vi.spyOn(dataService, 'fetchEvents').mockResolvedValue({ items: [
      { event_id: 'a', title: '古籍', original_text: '问范曰，居昭国里' },
      { event_id: 'b', title: '译文', original_text: '问范曰', modern_text: '问范曰' },
    ], total: 2 } as any);
    vi.spyOn(dataService, 'fetchCelestial').mockResolvedValue({ events: [{ event_id: 'c', omen: '天象', original: '范晔居太平里' }], total: 1 } as any);
    vi.spyOn(dataService, 'fetchFigures').mockResolvedValue({ items: [], total: 0 } as any);
    for (const name of ['fetchTechniques', 'fetchDynasties', 'fetchCelestialTerms', 'fetchStories'] as const) vi.spyOn(dataService, name).mockResolvedValue([] as any);
    __resetScriptModeForTest();
    __setConverterForTest(converter.toHant, undefined, converter);
    render(<><p>问范曰</p><XuanShiSearch ui={{ search: { q: '范' } }} /></>);
    await screen.findByText('问范曰，居昭国里');
    await screen.findByText('范晔居太平里');
    await applyScriptMode('hant');
    await waitFor(() => expect(screen.getByText('問范曰，居昭國里')).toBeInTheDocument());
    expect(screen.getByText('范曄居太平里')).toBeInTheDocument();
    expect(screen.getAllByText('問範曰')).toHaveLength(2);
    await applyScriptMode('hans');
    expect(screen.getByText('问范曰，居昭国里')).toBeInTheDocument();
    expect(screen.getByText('范晔居太平里')).toBeInTheDocument();
  });
});
