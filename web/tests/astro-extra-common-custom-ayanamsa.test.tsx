import { afterEach, expect, it } from 'vitest';
import { chartParams, natalClassicalParams } from '../src/renderers/astroClassical/AstroExtraCommon.jsx';

afterEach(() => localStorage.removeItem('horosa.astro.customAyanamsa.v1'));

it('carries explicit custom ayanamsa into natal and chart requests', () => {
  const params = { siderealAyanamsa: 'user', userAyanT0: 2451545, userAyanDeg: 23.5 };
  expect(natalClassicalParams(params)).toMatchObject({ userAyanT0: 2451545, userAyanDeg: 23.5 });
  expect(chartParams({ params })).toMatchObject({ userAyanT0: 2451545, userAyanDeg: 23.5 });
});

it('uses the selected saved custom ayanamsa when the request has no values', () => {
  localStorage.setItem('horosa.astro.customAyanamsa.v1', JSON.stringify({
    slots: [{ name: 'custom', t0: 2450000, deg: 24 }], current: 0,
  }));
  expect(natalClassicalParams({ siderealAyanamsa: 'user' }))
    .toMatchObject({ userAyanT0: 2450000, userAyanDeg: 24 });
});

it('ignores invalid saved slots before selecting a valid custom ayanamsa', () => {
  localStorage.setItem('horosa.astro.customAyanamsa.v1', JSON.stringify({
    slots: [null, { name: 'custom', t0: 2450000, deg: 24 }], current: 0,
  }));
  expect(natalClassicalParams({ siderealAyanamsa: 'user' }))
    .toMatchObject({ userAyanT0: 2450000, userAyanDeg: 24 });
});
