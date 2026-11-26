import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';
import { compareBrowserOracle, readBrowserOracle, validateBrowserOracle } from '../lib/technique-browser-oracle.mjs';

const fixture = JSON.parse(readFileSync(new URL('../fixtures/numerology-browser-reference.json', import.meta.url), 'utf8'));

test('the pinned numerology oracle identifies nine distinct entries and rejects ambiguous fields', () => {
  assert.equal(Object.keys(validateBrowserOracle(fixture).cases).length, 9);
  const invalid = structuredClone(fixture);
  invalid.cases.tieban.fields.push({ label: '铁板号码', expected: '0865' });
  assert.throws(() => validateBrowserOracle(invalid), /Duplicate browser oracle fields for tieban/);
  invalid.cases.tieban.fields[0].selector = '.algorithm';
  assert.throws(() => validateBrowserOracle(invalid), /Invalid browser oracle fields for tieban/);
});

test('browser readings preserve leading zeroes and report each missing or changed field', () => {
  const fields = fixture.cases.tieban.fields;
  assert.deepEqual(compareBrowserOracle(fields, ['扣入法', '865', null]), [
    { field: '算法', expected: '扣入法', actual: '扣入法', passed: true },
    { field: '铁板号码', expected: '0865', actual: '865', passed: false },
    { field: '坤集条文号', expected: '1865', actual: null, passed: false },
  ]);
  assert.throws(() => compareBrowserOracle(fields, ['扣入法']), /unexpected field count/);
});

test('an event oracle can pin the clock without accepting implicit time zones or rolled dates', () => {
  const clock = '2026-11-20T03:17:02.000Z';
  assert.equal(validateBrowserOracle({ ...fixture, clock }).clock, clock);
  for (const invalid of ['2026-11-20T11:17:02', '2026-02-30T03:17:02.000Z']) {
    assert.throws(() => validateBrowserOracle({ ...fixture, clock: invalid }), /UTC ISO timestamp/);
  }
});

test('fixture setup accepts visible control steps and rejects arbitrary operations', () => {
  const suite = structuredClone(fixture);
  suite.cases.tieban.setup = [
    { selector: '[role="button"]', mobileOnly: true, text: '参数' },
    { selector: 'input', label: '编号', value: '0009' },
  ];
  suite.cases.tieban.action = ['排盘'];
  assert.equal(validateBrowserOracle(suite), suite);
  for (const step of [{ selector: 'input', value: 9 }, { selector: ' ' }, { selector: 'input', callback: 'read()' },
    { selector: 'button', label: 9 }, { selector: 'button', text: ' ' }]) {
    suite.cases.tieban.setup = [step];
    assert.throws(() => validateBrowserOracle(suite), /Invalid browser oracle setup for tieban/);
  }
});

test('an ordered result sequence detects missing, duplicated and rearranged rows', () => {
  const rowDates = { selector: 'tbody td:nth-child(2)', read: 'text-sequence', expected: '2026-07-16\n2026-07-28' };
  const rank = { ...fixture, cases: { ranking: { root: 'table', fields: [rowDates] } } };
  assert.equal(validateBrowserOracle(rank), rank);
  for (const actual of [null, '2026-07-28\n2026-07-16', '2026-07-16\n2026-07-28\n2026-07-28']) {
    assert.equal(compareBrowserOracle([rowDates], [actual])[0].passed, false);
  }
});

test('a chart longitude compares the decimal display and detects an unavailable longitude', () => {
  const field = { selector: '[data-natal-point="Sun"]', read: 'svg-longitude', expected: '57.84' };
  const chart = { root: '.wheel', fields: [field] };
  validateBrowserOracle({ ...fixture, cases: { transformed: chart } });
  assert.throws(() => validateBrowserOracle({ ...fixture, cases: {
    transformed: { ...chart, fields: [{ ...field, expected: '57.8' }] },
  } }), /Invalid browser oracle fields/);

  const title = { textContent: '太阳 (Sun): 金牛座 27°50′, 第10宫, 黄经 57.84°' };
  const point = { getClientRects: () => [{}], querySelector: () => title };
  const board = { getClientRects: () => [{}], querySelectorAll: () => [point] };
  const root = { querySelectorAll: () => [board] };
  const read = () => runInNewContext(`(${readBrowserOracle})("#fixture", chart)[0]`, {
    chart, document: { querySelector: () => root }, getComputedStyle: () => ({ visibility: 'visible' }),
  });
  assert.equal(read(), '57.84');
  title.textContent = '太阳 (Sun): 盘面黄经尚未取数';
  assert.equal(read(), null);
});

test('double-wheel results compare each visible moving point at the plotted longitude', () => {
  const field = { selector: '[data-chart="小限"][data-body="Moon"]', read: 'svg-plotted-longitude', expected: '342.364240' };
  const chart = { root: '.wheel', fields: [field] };
  assert.equal(validateBrowserOracle({ ...fixture, cases: { profection: chart } }).cases.profection, chart);
  const point = { getClientRects: () => [{}], getAttribute: name => name === 'data-longitude' ? '342.364240' : null };
  const board = { getClientRects: () => [{}], querySelectorAll: () => [point] };
  const root = { querySelectorAll: () => [board] };
  const read = () => runInNewContext(`(${readBrowserOracle})("#fixture", chart)[0]`, {
    chart, document: { querySelector: () => root }, getComputedStyle: () => ({ visibility: 'visible' }),
  });
  assert.equal(read(), field.expected);
});

test('map meridians recover the longitude from the displayed projection at either aspect ratio', () => {
  const field = { selector: 'path', read: 'svg-map-meridian', expected: '-120.91' };
  const chart = { root: '.map', fields: [field] };
  validateBrowserOracle({ ...fixture, cases: { acg: chart } });
  const attrs = { width: 1325, height: 770, d: 'M217.481,697.847L217.481,619.635' };
  const point = { getClientRects: () => [{}], getAttribute: name => attrs[name], ownerSVGElement: { getAttribute: name => attrs[name] } };
  const board = { getClientRects: () => [{}], querySelectorAll: () => [point] };
  const root = { querySelectorAll: () => [board] };
  const read = () => runInNewContext(`(${readBrowserOracle})("#fixture", chart)[0]`, {
    chart, document: { querySelector: () => root }, getComputedStyle: () => ({ visibility: 'visible' }),
  });
  assert.equal(read(), '-120.91');
  Object.assign(attrs, { width: 960, height: 360, d: 'M238.178,160L238.178,250' });
  assert.equal(read(), '-120.91');
  attrs.d = 'M238.178,160L239,250';
  assert.equal(read(), null);
});

test('fixed random draws require a real action and valid random-source values', () => {
  const suite = structuredClone(fixture);
  const item = suite.cases.tieban;
  item.action = ['投掷'];
  item.randomDraws = [0, 0.0095, 0.9999];
  assert.equal(validateBrowserOracle(suite), suite);
  for (const draws of [[], [1], [-0.5], ['0.5']]) {
    item.randomDraws = draws;
    assert.throws(() => validateBrowserOracle(suite), /Invalid browser oracle random draws/);
  }
  item.randomDraws = [0];
  delete item.action;
  assert.throws(() => validateBrowserOracle(suite), /Invalid browser oracle random draws/);
});
