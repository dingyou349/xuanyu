import React from 'react';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { VedicEastChart } from '../src/renderers/vedic/VedicEastChart';
import { VedicNorthChart } from '../src/renderers/vedic/VedicNorthChart';
import { VedicSouthChart } from '../src/renderers/vedic/VedicSouthChart';
import { INDIA_LAGNA_REF_OPTIONS } from '../src/renderers/vedic/vedicConstants';

const referenceObjects = [
  { id: 'Asc', lon: 10.25 },
  { id: 'Sun', lon: 42 },
  { id: 'Moon', lon: 70 },
  { id: 'Mercury', lon: 95 },
  { id: 'North Node', lon: 179 },
];
const chartObj = { chart: {
  // Mercury is deliberately hidden from the displayed planets.
  objects: referenceObjects.filter(item => item.id !== 'Mercury'),
  houses: [
    { id: 'House1', lon: 10.25 },
    { id: 'House2', lon: 45.5 },
    { id: 'House3', lon: 95 }, // its cusp is in Cancer, not the third displayed sign
    { id: 'House4', sign: 'Cancer', signlon: 12.5 },
  ],
} };
const charts = [['东印', VedicEastChart], ['北印', VedicNorthChart], ['南印', VedicSouthChart]] as const;

function firstHouseSign(container: HTMLElement, name: string) {
  if (name === '南印') {
    return container.querySelector('[data-india-asc] .horosa-india-square-sign-symbol')?.getAttribute('data-zodiac-sign');
  }
  const first = [...container.querySelectorAll('.horosa-india-outer-house-tag')]
    .find(tag => tag.firstElementChild?.textContent === '1');
  return first?.nextElementSibling?.querySelector('[data-zodiac-sign]')?.getAttribute('data-zodiac-sign');
}

function houseCusp(container: HTMLElement, name: string, number: number) {
  if (name === '南印') {
    const cell = [...container.querySelectorAll('.horosa-india-square-cell')]
      .find(item => item.querySelector('.horosa-india-square-roman')?.textContent === String(number));
    return cell?.querySelector('.horosa-india-square-cusp')?.textContent || '';
  }
  const tag = [...container.querySelectorAll('.horosa-india-outer-house-tag')]
    .find(item => item.firstElementChild?.textContent === String(number));
  return tag?.children[1]?.textContent || '';
}

afterEach(cleanup);

describe('印度盘显示选项与参考端', () => {
  it('第一宫参照提供七政、两交点及十二宫', () => {
    expect(INDIA_LAGNA_REF_OPTIONS.map(option => option.value)).toEqual([
      'asc', 'Sun', 'Moon', 'Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn',
      'North Node', 'South Node', ...Array.from({ length: 12 }, (_, i) => `house${i + 1}`),
    ]);
  });

  it.each(charts)('%s 第一宫参照使用完整星体、宫位并兼容旧值', (name, Chart) => {
    const { container, rerender } = render(<Chart chartObj={chartObj} referenceObjects={referenceObjects} lagnaRef="Mercury" />);
    expect(firstHouseSign(container, name)).toBe('Cancer');
    rerender(<Chart chartObj={chartObj} referenceObjects={referenceObjects} lagnaRef="house12" />);
    expect(firstHouseSign(container, name)).toBe('Pisces');
    rerender(<Chart chartObj={chartObj} referenceObjects={referenceObjects} lagnaRef="North Node" />);
    expect(firstHouseSign(container, name)).toBe('Virgo');
    rerender(<Chart chartObj={chartObj} referenceObjects={referenceObjects} lagnaRef="sun" />);
    expect(firstHouseSign(container, name)).toBe('Taurus');
  });

  it.each(charts)('%s 的全部 22 种第一宫参照按对应星座布盘', (name, Chart) => {
    const completeObjects = [
      ...referenceObjects, { id: 'Venus', lon: 120 }, { id: 'Mars', lon: 150 },
      { id: 'Jupiter', lon: 180 }, { id: 'Saturn', lon: 210 }, { id: 'South Node', lon: 359 },
    ];
    const expected = new Map<string, string>([
      ['asc', 'Aries'], ['Sun', 'Taurus'], ['Moon', 'Gemini'], ['Mercury', 'Cancer'], ['Venus', 'Leo'],
      ['Mars', 'Virgo'], ['Jupiter', 'Libra'], ['Saturn', 'Scorpio'], ['North Node', 'Virgo'], ['South Node', 'Pisces'],
      ...['Aries', 'Taurus', 'Gemini', 'Cancer', 'Leo', 'Virgo', 'Libra', 'Scorpio', 'Sagittarius', 'Capricorn', 'Aquarius', 'Pisces']
        .map((sign, index): [string, string] => [`house${index + 1}`, sign]),
    ]);
    const { container, rerender } = render(<Chart chartObj={chartObj} referenceObjects={completeObjects} />);
    for (const [lagnaRef, sign] of expected) {
      rerender(<Chart chartObj={chartObj} referenceObjects={completeObjects} lagnaRef={lagnaRef} />);
      expect(firstHouseSign(container, name), lagnaRef).toBe(sign);
    }
  });

  it.each(charts)('%s 显示真实宫头度数并省略不匹配或缺失的数据', (name, Chart) => {
    const { container, rerender } = render(<Chart chartObj={chartObj} referenceObjects={referenceObjects} degreeDisplayMode="full" />);
    expect(houseCusp(container, name, 1)).toBe('10°15′');
    expect(houseCusp(container, name, 2)).toBe('15°30′');
    expect(houseCusp(container, name, 3)).toBe('');
    expect(houseCusp(container, name, 4)).toBe('12°30′');
    expect(houseCusp(container, name, 5)).toBe('');
    rerender(<Chart chartObj={chartObj} referenceObjects={referenceObjects} degreeDisplayMode="degree" />);
    expect(houseCusp(container, name, 1)).toBe('10°');
  });

  it.each(charts)('%s 符号模式使用星体字形而不是星座字形', (_name, Chart) => {
    const { rerender } = render(<Chart chartObj={chartObj} planetGlyphMode="glyph" onPlanetClick={() => {}} />);
    const sun = screen.getByRole('button', { name: '太阳 12°，相映照见' });
    expect(sun).toHaveTextContent('A'); // reference ywastrochart slot for Sun
    expect(sun.querySelector('[style*="ywastrochart"]')).not.toBeNull();
    rerender(<Chart chartObj={chartObj} planetGlyphMode="text" onPlanetClick={() => {}} />);
    expect(sun).toHaveTextContent('Su');
  });

  it.each(charts)('%s 按流派切换后端数据对应的相映高亮', (_name, Chart) => {
    const withAspects = { ...chartObj, jyotish: {
      grahaDrishti: [{ giver: 'Sun', targetSign: 'Leo' }],
      jaimini: { rasiDrishti: [{ sign: 'Taurus', aspects: ['Aquarius'] }] },
      kp: { significators: { Sun: { ranked: [5] } }, cuspalSubLords: [{ house: 5, cuspLon: 242 }] },
      engine: { chartnum: 1 },
      nadi: { exchanges: [{ a: 'Sun', b: 'Venus', aSign: 'Taurus', bSign: 'Libra' }] },
    } };
    const { container, rerender } = render(<Chart chartObj={withAspects} referenceObjects={referenceObjects} aspectSourceId="Sun" aspectParadigm="graha" />);
    const signs = () => [...container.querySelectorAll('[data-india-aspected-sign]')]
      .map(node => Number(node.getAttribute('data-india-aspected-sign'))).sort((a, b) => a - b);
    expect(signs()).toEqual([5]); // Leo from Graha Drishti, not a fabricated opposite sign
    rerender(<Chart chartObj={withAspects} referenceObjects={referenceObjects} aspectSourceId="Sun" aspectParadigm="rasi" />);
    expect(signs()).toEqual([11]);
    rerender(<Chart chartObj={withAspects} referenceObjects={referenceObjects} aspectSourceId="Sun" aspectParadigm="kp" />);
    expect(signs()).toEqual([9]); // D1 KP cusp at 242°
    rerender(<Chart chartObj={withAspects} referenceObjects={referenceObjects} aspectSourceId="Sun" aspectParadigm="nadi" />);
    expect(signs()).toEqual([2, 7]);
    rerender(<Chart chartObj={withAspects} referenceObjects={referenceObjects} aspectSourceId="Sun" aspectParadigm="tajika" />);
    expect(signs()).toEqual([4]); // Sun and Mercury are 53° apart, within their Tajika orb
    rerender(<Chart chartObj={{ ...chartObj, jyotish: undefined }} referenceObjects={referenceObjects} aspectSourceId="Sun" />);
    expect(signs()).toEqual([]);
  });

  it.each(charts)('%s 可叠加原生 Bhrigu Bindu 所在星座', (_name, Chart) => {
    const overlayPoint = { signNumber: 4, label: 'BB', title: 'Bhrigu Bindu 巨蟹 5.0°' };
    const { container, rerender } = render(<Chart chartObj={chartObj} overlayPoint={overlayPoint} />);
    expect(screen.getByTitle('Bhrigu Bindu 巨蟹 5.0°')).toHaveTextContent('BB');
    expect(container.querySelector('[data-india-overlay-sign="4"]')).toBeInTheDocument();
    rerender(<Chart chartObj={chartObj} />);
    expect(screen.queryByTitle('Bhrigu Bindu 巨蟹 5.0°')).toBeNull();
  });
});
