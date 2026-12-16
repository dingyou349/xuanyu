import React from 'react';
import { render } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import {AstroWheel} from '../src/renderers/astro/AstroWheel';
import {writeAstroWheelVisualStyle} from '../src/renderers/astro/astroWheelVisualStore';
import {AstroDualWheel} from '../src/renderers/astro/AstroDualWheel';
import {AstroDoubleWheel} from '../src/direction/components/AstroDoubleWheel';
import {AstroReturnComparisonWheel} from '../src/direction/AstroReturnComparisonWheel';
import {applyThemeCssVariables, getThemeTokens} from '../src/theme';
import {astroWheelHouseNumber} from '../src/renderers/astro/astroWheelPresentation';
import {resolveThemeCssToken} from './helpers/cssThemeTokens';

const houses = Array.from({length:12}, (_, i) => ({id:`House${i + 1}`, lon:i * 30}));
const objects = [{id:'Sun', lon:10}, {id:'Moon', lon:130}];
const aspects = {normalAsp:{Sun:{Exact:[{id:'Moon', asp:120}]}}};
const chart = {result:{chart:{objects, houses}, aspects}};

beforeEach(() => {
  localStorage.clear();
  writeAstroWheelVisualStyle('classical');
});

describe('shared Western wheel presentation', () => {
  it('uses only a supplied house or a complete, valid set of real cusps', () => {
    const incomplete=houses.slice(0,11);
    const invalid=houses.map((house,index)=>index===4?{...house,lon:NaN}:house);
    expect(astroWheelHouseNumber(undefined,65,incomplete)).toBeNull();
    expect(astroWheelHouseNumber(undefined,65,invalid)).toBeNull();
    expect(astroWheelHouseNumber('House4',65,incomplete)).toBe(4);
    expect(astroWheelHouseNumber(undefined,65,houses)).toBe(3);
  });

  it('uses natal ring, glyph and sign color in reference singles and both double-wheel renderers', () => {
    const natal = render(<AstroWheel chartData={chart}/>);
    const natalSvg = natal.container.querySelector('svg.pc-astro-svg')!;
    const rim = natalSvg.querySelector('circle')!.getAttribute('stroke');
    const glyph = natalSvg.querySelector('[data-natal-glyph="Sun"]')!;
    const signColor = glyph.getAttribute('fill');
    const vectorId = glyph.getAttribute('data-vector-planet');
    const pathCount = glyph.querySelectorAll('path').length;
    expect(vectorId).toBe('Sun');
    expect(pathCount).toBeGreaterThan(0);

    const single = render(<AstroWheel chartData={chart} settings={{referencePalette:true,
      referenceAspects:{enabled:['Asp120'], includeOuter:true}, referenceAngleLines:false,
      referencePointStyle:{colorWithSign:true, textForward:true}}}/>);
    const singleSvg = single.container.querySelector('svg.pc-astro-svg')!;
    expect(singleSvg.querySelector('circle')!.getAttribute('stroke')).toBe(rim);
    expect(singleSvg.querySelector('[data-natal-glyph="Sun"]')!.getAttribute('fill')).toBe(signColor);

    const dual = render(<AstroDualWheel innerPoints={objects} outerPoints={objects} innerHouses={houses}/>);
    const dualSvg = dual.container.querySelector('svg')!;
    expect(dualSvg.querySelector('circle')!.getAttribute('stroke')).toBe(rim);
    const dualGlyph = dualSvg.querySelector('.planet-node-inner [data-vector-planet="Sun"]')!;
    expect([dualGlyph.getAttribute('data-vector-planet'), dualGlyph.getAttribute('fill'), dualGlyph.querySelectorAll('path').length])
      .toEqual([vectorId, signColor, pathCount]);
    expect(dualSvg.querySelector('.planet-node-outer [data-vector-planet="Sun"]')!.getAttribute('fill')).toBe(signColor);

    const directed = render(<AstroDoubleWheel natalChart={chart} dirChart={chart} mode="tropical"/>);
    const directedSvg = directed.container.querySelector('svg')!;
    expect(directedSvg.querySelector('circle')!.getAttribute('stroke')).toBe(rim);
    const directedGlyph = directedSvg.querySelector('[data-chart="natal"][data-body="Sun"] [data-vector-planet="Sun"]')!;
    expect([directedGlyph.getAttribute('data-vector-planet'), directedGlyph.getAttribute('fill'), directedGlyph.querySelectorAll('path').length])
      .toEqual([vectorId, signColor, pathCount]);

    for (const referenceLayout of [false, true]) {
      const comparison = render(<AstroReturnComparisonWheel natal={chart} returned={chart}
        referenceLayout={referenceLayout} chartFlags={[1,16]} />);
      const comparisonSvg = comparison.container.querySelector('svg')!;
      expect(comparisonSvg.querySelector('circle')!.getAttribute('stroke')).toBe(rim);
      const comparisonGlyph = comparisonSvg.querySelector('[data-chart="返照"][data-body="Sun"] [data-vector-planet="Sun"]')!;
      expect([comparisonGlyph.getAttribute('data-vector-planet'), comparisonGlyph.getAttribute('fill'), comparisonGlyph.querySelectorAll('path').length])
        .toEqual([vectorId, signColor, pathCount]);
    }
  });

  it('uses the natal aspect palette while keeping comparison controls and actual longitudes', () => {
    const natal = render(<AstroWheel chartData={chart}/>);
    const aspectColor = natal.container.querySelector('[data-single-aspect] line')!.getAttribute('stroke');
    const comparison = render(<AstroReturnComparisonWheel natal={chart} returned={chart}
      referenceLayout showNatalAspects chartFlags={[1,16]} />);
    expect(comparison.container.querySelector('[data-inner-aspect] line')!.getAttribute('stroke')).toBe(aspectColor);
    expect(comparison.container.querySelector('[data-chart="返照"][data-body="Sun"]')!.getAttribute('data-longitude')).toBe('10.000000');
    comparison.rerender(<AstroReturnComparisonWheel natal={chart} returned={chart}
      referenceLayout showNatalAspects showAspectLines={false} chartFlags={[1,16]}/>);
    expect(comparison.container.querySelector('[data-inner-aspect]')).toBeNull();
  });

  it('inherits ink and paper theme changes and respects an explicit wheel theme', () => {
    const host=document.createElement('div');
    document.body.appendChild(host);
    try {
      applyThemeCssVariables('ink',host);
      const inherited=render(<AstroReturnComparisonWheel natal={chart} returned={chart}/>,{container:host});
      const rim=inherited.container.querySelector('svg circle')!;
      expect(rim.getAttribute('stroke')).toContain('--theme-ring-stroke');
      expect(host.getAttribute('data-theme')).toBe('ink');
      expect(host.getAttribute('data-horosa-appearance')).toBe('dark');
      expect(resolveThemeCssToken(host,'--theme-ring-stroke')).toBe(getThemeTokens('ink').chart.ringStroke);
      applyThemeCssVariables('paper',host);
      expect(host.getAttribute('data-theme')).toBe('paper');
      expect(host.getAttribute('data-horosa-appearance')).toBe('light');
      expect(resolveThemeCssToken(host,'--theme-ring-stroke')).toBe(getThemeTokens('paper').chart.ringStroke);
      expect(rim.getAttribute('stroke')).toContain('--theme-ring-stroke');

      const explicit=render(<AstroWheel chartData={chart} theme="ink"/>);
      expect(explicit.container.querySelector('svg circle')!.getAttribute('stroke')).toBe(getThemeTokens('ink').chart.ringStroke);
      explicit.rerender(<AstroWheel chartData={chart} theme="paper"/>);
      expect(explicit.container.querySelector('svg circle')!.getAttribute('stroke')).toBe(getThemeTokens('paper').chart.ringStroke);
    } finally {
      host.remove();
      document.body.removeAttribute('data-horosa-appearance');
    }
  });
});
