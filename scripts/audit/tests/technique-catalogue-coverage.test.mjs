import assert from 'node:assert/strict';
import { test } from 'node:test';
import { classifyTechniqueCatalogue, compareCatalogueOracles } from '../lib/technique-catalogue-coverage.mjs';

const catalogue = [
  { id: 'auxchart', label: '辅盘', children: ['龙盘'] },
  { id: 'aianalysis', label: 'AI分析', children: [] },
];
const scenarios = { draconic: { label: '龙盘', family: 'auxchart' } };
const widths = [1440, 390];
const records = widths.flatMap(width => ['first', 'revisit', 'profile-change'].map(phase =>
  ({ kind: 'draconic', width, phase, succeeded: 2 })));

test('catalogue gate requires every applicable phase at both widths', () => {
  const complete = classifyTechniqueCatalogue(catalogue, scenarios, records, widths, 2, true);
  assert.equal(complete.resultEntries, 1);
  assert.equal(complete.toolEntries, 1);
  assert.deepEqual(complete.errors, []);
  assert.deepEqual(complete.entries[0].children[0].firstResultWidths, widths);
  assert.match(complete.entries[1].reason, /模型/);
  const missing = classifyTechniqueCatalogue(catalogue, scenarios, records.slice(0, -1), widths, 2, true);
  assert.deepEqual(missing.errors, ['结果回归缺少 龙盘 / 390px / profile-change']);
  const independent = { draconic: { ...scenarios.draconic, independentInput: true } };
  assert.deepEqual(classifyTechniqueCatalogue(catalogue, independent, records.slice(0, -1), widths, 2, true).errors, []);
});

test('catalogue gate rejects newly added, duplicated and orphaned leaves', () => {
  const undiscovered = [{ id: 'auxchart', label: '辅盘', children: ['新技法', '龙盘', '龙盘'] }];
  const result = classifyTechniqueCatalogue(undiscovered, { ...scenarios, bazi: { label: '八字' } }, [], widths, 2, false);
  assert.deepEqual(result.errors, ['技法入口需要唯一分类：新技法', '入口重复覆盖：龙盘', '计时场景没有对应入口：bazi']);
});

test('lists catalogue scenarios missing a visible reference oracle and rejects stray keys', () => {
  const { entries } = classifyTechniqueCatalogue([
    ...catalogue, { id: 'bazi', label: '八字', children: [] },
  ], { ...scenarios, bazi: { label: '八字' } }, [], widths, 2, false);
  assert.deepEqual(compareCatalogueOracles(entries, ['draconic', 'draconic', 'obsolete']), {
    registered: 1, missing: [{ scenario: 'bazi', label: '八字' }], unknown: ['obsolete'],
  });
});
