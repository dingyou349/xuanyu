import React from 'react';
import {afterEach, beforeEach, describe, expect, it} from 'vitest';
import {cleanup, fireEvent, render, screen, waitFor, within} from '@testing-library/react';
import {ClassicalGlobalOptions} from '../src/renderers/astroClassical/ClassicalGlobalOptions';
import {__resetClassicalGlobalsCacheForTest, classicalBackendOverridesFromPlain,
  getClassicalChartGlobals, setClassicalChartGlobal} from '../src/renderers/astroClassical/classicalChartGlobals.js';
import {relativeComparisonOptions} from '../src/platform/relative/relativeMobile';
import {buildClassicalCalibreLine} from '../src/ai/original/astro/astroAiSnapshot';

describe('3.13.2 日出 / 日没口径', () => {
  beforeEach(() => { localStorage.clear(); __resetClassicalGlobalsCacheForTest(); });
  afterEach(() => { cleanup(); localStorage.clear(); __resetClassicalGlobalsCacheForTest(); });

  it('以日心为默认，选择视日出后持久化并传入排盘、合盘和快照', () => {
    const view = render(<ClassicalGlobalOptions values={getClassicalChartGlobals()} />);
    const group = screen.getByRole('radiogroup', {name: '日出 / 日没口径'});
    expect(within(group).getByRole('radio', {name: /日心/})).toBeChecked();
    expect(classicalBackendOverridesFromPlain(getClassicalChartGlobals()).sunriseMode).toBeUndefined();
    fireEvent.click(within(group).getByRole('radio', {name: /日面上缘/}));
    expect(getClassicalChartGlobals().sunriseMode).toBe('apparent');
    view.rerender(<ClassicalGlobalOptions values={getClassicalChartGlobals()} />);
    expect(within(group).getByRole('radio', {name: /日面上缘/})).toBeChecked();
    const overrides = classicalBackendOverridesFromPlain(getClassicalChartGlobals());
    expect(overrides.sunriseMode).toBe('apparent');
    expect(relativeComparisonOptions({options: overrides}).sunriseMode).toBe('apparent');
    expect(buildClassicalCalibreLine({sunriseMode: {value: 'apparent'}})).toContain('日面上缘');
    __resetClassicalGlobalsCacheForTest();
    expect(getClassicalChartGlobals().sunriseMode).toBe('apparent');
    setClassicalChartGlobal('sunriseMode', 'center');
    expect(classicalBackendOverridesFromPlain(getClassicalChartGlobals()).sunriseMode).toBeUndefined();
  });

  it('日出选项可用方向键切换并保存', async () => {
    render(<ClassicalGlobalOptions values={getClassicalChartGlobals()} />);
    const group = screen.getByRole('radiogroup', {name: '日出 / 日没口径'});
    const first = within(group).getByRole('radio', {name: /日心/});
    first.focus();
    fireEvent.keyDown(first, {key: 'ArrowRight'});
    await waitFor(() => expect(getClassicalChartGlobals().sunriseMode).toBe('apparent'));
  });
});
