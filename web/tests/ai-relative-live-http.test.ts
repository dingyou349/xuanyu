import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import catalogue from './fixtures/ai-technique-catalog-v314.json';

const base = process.env.HOROSA_MOUNT_TEST_URL;
const fullReference = process.env.HOROSA_AI_MOUNT_REFERENCE;
const cases: any[] = JSON.parse(gunzipSync(readFileSync('tests/fixtures/ai-relative-mount-v314-oracle.json.gz')).toString('utf8')).cases;
const byId = (id: string) => cases.find(item => item.id === id);
const digest = (text: string) => createHash('sha256').update(text).digest('hex');
let computeRelativeMount: typeof import('../src/ai/relativeMountComputation').computeRelativeMount;

describe.runIf(Boolean(base))('3.14 双盘合盘实际网页网关挂载', () => {
  beforeAll(async () => {
    window.HOROSA_API_BASE_URL = base;
    ({ computeRelativeMount } = await import('../src/ai/relativeMountComputation'));
  });
  afterEach(() => localStorage.clear());
  afterAll(() => { delete window.HOROSA_API_BASE_URL; });

  it.each(['default', 'sidereal'])('%s 的比较、组合、影响与评分正文均与参考一致', async suffix => {
    const parts = ['compare', 'composite', 'influence', 'score'].map(kind => byId(`${kind}-${suffix}`));
    const { inner, outer, relative: _relative, ...settings } = parts[0].params;
    const expected = parts.map((item, index) => index ? item.expected.slice(item.expected.indexOf('\n[') + 1) : item.expected).join('\n\n');
    const actual = await computeRelativeMount({ ...inner, ...settings, name: '合成甲' }, { ...outer, name: '合成乙' }, 'relative');
    expect(actual.missing).toEqual([]);
    const [koota] = actual.sections.slice(4);
    expect(koota).toMatchObject({ name: '八重合', status: 'ready', content: expect.stringMatching(/^\[八重合\]\n/) });
    expect(actual.content).toBe(`${expected}\n\n${koota!.content}`);
  }, 120_000);

  it.runIf(Boolean(fullReference))('完整合盘逐字匹配 3.14 双盘挂载录制', async () => {
    const captured = JSON.parse(gunzipSync(readFileSync(fullReference!)).toString('utf8'));
    expect(captured.provenance.commit).toBe(catalogue.source.commit);
    const want = captured.bodies.find((row: any) => row.scope === 'chart' && row.key === 'relative');
    expect(want.status).toBe('ready');
    expect(digest(want.content)).toBe(want.bodySha256);
    const input = (person: { birth: string; zone: string; gpsLat: number; gpsLon: number; gender: number; name: string }) => ({
      date: person.birth.slice(0, -9), time: person.birth.slice(-8), zone: person.zone,
      lat: person.gpsLat, lon: person.gpsLon, name: person.name, gender: person.gender,
    });
    const actual = await computeRelativeMount({ ...input(captured.profile.chart), hsys: 1, zodiacal: 0 },
      input(want.meta.partner), 'relative');
    expect(actual.missing).toEqual([]);
    const lines = actual.content.split('\n');
    const referenceLines = want.content.split('\n');
    const first = referenceLines.findIndex((line: string, i: number) => line !== lines[i]);
    expect(digest(actual.content), `reference ${referenceLines.length} lines / candidate ${lines.length} lines, first difference ${first + 1}`)
      .toBe(want.bodySha256);
    expect(actual.sections.map(section => section.contextContent ?? section.content).join('\n\n')).toBe(actual.content);
  }, 120_000);

  it.each([
    ['composite-whole-family', '福点整宫回落'],
    ['composite-polar', '极区回落'],
  ])('%s（%s）的组合盘全文与参考一致', async (id) => {
    const item = byId(id);
    const { inner, outer, relative: _relative, ...settings } = item.params;
    const actual = await computeRelativeMount({ ...inner, ...settings, name: '合成甲' }, { ...outer, name: '合成乙' }, 'composite');
    expect(actual.missing).toEqual([]);
    expect(actual.content).toBe(item.expected);
  }, 120_000);
});
