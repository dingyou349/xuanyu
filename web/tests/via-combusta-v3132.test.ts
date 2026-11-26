import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { buildFacts } from '../src/renderers/astroClassical/chartFacts.js';
import * as HoraryMoon from '../src/platform/horary/moon.js';
import * as HoraryRadicality from '../src/platform/horary/radicality.js';
import { runHorary } from '../src/platform/horary/horaryEngine.js';
import { horaryJudgeOpts } from '../src/platform/horary/horarySchools.js';
import * as ElectionMoon from '../src/platform/election/moon.js';
import * as ElectionRadicality from '../src/platform/election/radicality.js';
import { lillyConsiderations, rameseyMoonImpediments } from '../src/platform/election/considerations.js';
import { evalHardFlags } from '../src/platform/election/hardFlags.js';
import { runElection } from '../src/platform/election/electionEngine.js';

const oracle = JSON.parse(readFileSync(path.resolve('tests/fixtures/horary-original-source-oracle.json'), 'utf8'));
function chartAt(lon: number) {
  const chart = structuredClone(oracle.inputs[0].result);
  const moon = chart.chart.objects.find((p: any) => p.id === 'Moon');
  Object.assign(moon, { lon, sign: 'Scorpio', signlon: lon - 210, house: 'House3' });
  return chart;
}
function factsAt(lon: number) { return buildFacts(chartAt(lon)); }

describe('3.13.2 燃烧之路口径', () => {
  it.each([
    ['standard', 195, 225], ['scorpioFull', 195, 240],
    ['bothFull', 180, 240], ['narrow', 208, 217],
  ])('%s 含起不含止且归一化黄经', (variant, lo, hi) => {
    for (const api of [HoraryMoon, ElectionMoon]) {
      expect(api.isViaCombusta(lo - 0.001, variant)).toBe(false);
      expect(api.isViaCombusta(lo, variant)).toBe(true);
      expect(api.isViaCombusta(hi - 0.001, variant)).toBe(true);
      expect(api.isViaCombusta(hi, variant)).toBe(false);
      expect(api.isViaCombusta(lo + 360, variant)).toBe(true);
      expect(api.isViaCombusta(null, variant)).toBe(false);
    }
  });

  it.each([['standard', 230, false], ['scorpioFull', 230, true], ['standard', 225, false], ['bothFull', 180, true], ['narrow', 217, false]])(
    '%s %s° 在卜卦月亮、定盘和择日三处报告保持一致', (variant, lon, hit) => {
      const facts = factsAt(lon as number);
      const opts = { viaCombustaVariant: variant };
      for (const [moon, radical] of [[HoraryMoon, HoraryRadicality], [ElectionMoon, ElectionRadicality]] as const) {
        const report = moon.moonReport(facts, opts);
        expect(report.viaCombusta).toBe(hit);
        expect(report.findings.some((f: any) => f.key === 'via_combusta')).toBe(hit);
        expect(radical.considerations19(facts, opts).items.find((x: any) => x.key === 'via_combusta').hit).toBe(hit);
      }
      expect(lillyConsiderations(facts, opts).find((x: any) => x.key === 'via_combusta').hit).toBe(hit);
      expect(rameseyMoonImpediments(facts, opts).find((x: any) => x.key === 'm5_via').hit).toBe(hit);
      facts.eff = opts;
      expect(evalHardFlags(facts, null, null).some((x: any) => x.id === 'moon_via_combusta')).toBe(hit);
    },
  );

  it('择日整条判读链采用全局口径，红线、月亮和考量一致', () => {
    const chart = chartAt(230);
    for (const [variant, hit] of [['standard', false], ['scorpioFull', true]] as const) {
      const report = runElection(chart, 'marriage', null, null, { viaCombustaVariant: variant });
      expect(report.calibre.eff.viaCombustaVariant).toBe(variant);
      expect(report.hard_flags.some((f: any) => f.id === 'moon_via_combusta')).toBe(hit);
      expect(report.sections.find((s: any) => s.key === 'moon').findings.some((f: any) => f.key === 'via_combusta')).toBe(hit);
      expect(report.considerations.lilly.find((f: any) => f.key === 'via_combusta').hit).toBe(hit);
      expect(report.considerations.ramesey.find((f: any) => f.key === 'm5_via').hit).toBe(hit);
    }
  });

  it('卜卦失物的整条判读链采用当前选项', () => {
    const chart = chartAt(230);
    const standard = runHorary(chart, 'theft', horaryJudgeOpts('classical', {}, { viaCombustaVariant: 'standard' }));
    const full = runHorary(chart, 'theft', horaryJudgeOpts('classical', {}, { viaCombustaVariant: 'scorpioFull' }));
    const recover = (j: any) => (j.theft.steps || j.theft).find((s: any) => /能否找回/.test(s.label));
    expect(recover(standard).text).not.toContain('燃烧之路');
    expect(recover(full).text).toContain('燃烧之路');
    expect(recover(full).polarity).toBe('negative');
  });
});
