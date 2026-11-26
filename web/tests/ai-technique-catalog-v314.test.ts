import { describe, expect, it } from 'vitest';
import {
  ANALYSIS_CASE_TECHNIQUES, ANALYSIS_CHART_TECHNIQUES, ANALYSIS_TECHNIQUE_LABELS,
  ORIGINAL_MOUNTABLE_TECHNIQUES, TIME_CASTABLE_DIVINATION,
} from '../src/ai/originalTechniqueRegistry';
import { SUPPORTED_TECHNIQUES, ORIGINAL_COVERED_BY_CORE } from '../src/aiTechniqueContext';
import reference from './fixtures/ai-technique-catalog-v314.json';

describe('pinned v3.14 AI technique catalogue', () => {
  it('matches every reference label and all chart, case and time-castable entries in reference order', () => {
    expect(ANALYSIS_TECHNIQUE_LABELS).toEqual(reference.labels);
    expect(ANALYSIS_CHART_TECHNIQUES).toEqual(reference.chart);
    expect(ANALYSIS_CASE_TECHNIQUES).toEqual(reference.case);
    expect(TIME_CASTABLE_DIVINATION).toEqual(reference.timeCastable);
    expect(ORIGINAL_MOUNTABLE_TECHNIQUES).toEqual([...new Set([...reference.chart, ...reference.case])]);
  });

  it('exposes every reference entry through the AI picker and preserves export-only exclusions', () => {
    const available = new Set(SUPPORTED_TECHNIQUES.flatMap(item => [item.key, item.originalKey]).filter(Boolean));
    for (const key of new Set([...reference.chart, ...reference.case])) {
      expect(available.has(key) || Object.hasOwn(ORIGINAL_COVERED_BY_CORE, key), key).toBe(true);
    }
    // The reference deliberately excludes these workbench-only, annual or
    // random sources. A label alone must not attach them to a natal record.
    for (const key of ['locastro', 'otherbu', 'fengshui', 'jieqi']) {
      expect(ORIGINAL_MOUNTABLE_TECHNIQUES).not.toContain(key);
    }
  });
});
