import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { gunzipSync, gzipSync } from 'node:zlib';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import reference from './fixtures/ai-technique-catalog-v314.json';
import { buildAiSendContext } from '../src/ai/aiSendContext';
import { DEFAULT_ADVANCED_SETTINGS } from '../src/ai/aiWorkspaceStore';
import type { MountBudgetSource } from '../src/ai/mountBudget';
import type { QuickMountDraft } from '../src/ai/quickMount';
import type { AshtakootaSide } from '../src/platform/relative/ashtakoota';
import { withRelocationReferenceClock } from './support/relocationV314';

const base = process.env.XUANYU_MOUNT_TEST_URL;
const v315 = process.env.XUANYU_AI_REFERENCE_VERSION === 'v3.15.0';
const expectedCommit = v315 ? 'b4c252f0d8aa7844c2983baf4bc727f72e2670fc' : reference.source.commit;
const version = v315 ? 'v3.15.0' : 'v3.14.0';
const referenceFile = process.env.XUANYU_AI_MOUNT_REFERENCE ?? resolve(process.cwd(),
  `tests/fixtures/ai-mount-bodies-${v315 ? 'v315' : 'v314'}.json.gz`);
if (process.env.XUANYU_AI_MOUNT_REFERENCE && !base) throw Error('AI mount verification requires a local calculation gateway');
type SavedCaseInput = Parameters<typeof import('./support/aiMountSavedReference').buildSavedReferenceCandidate>[0]['candidateInput'];
type ReferenceBody = { scope: 'chart' | 'case'; key: string; status: string; content: string; bodySha256: string;
  saved?: { withoutRecord: string; candidateInput: SavedCaseInput } };
type ReferenceBirth = { birth?: string; divTime?: string; zone: string; gpsLat: number; gpsLon: number; gender: number;
  name?: string; pos?: string; lat?: string; lon?: string; params?: Record<string, unknown> };
type ReferencePair = { self: ReferencePartner; partner: ReferencePartner; maleSide: AshtakootaSide; defaultMaleSide: AshtakootaSide };
type ReferencePartner = Omit<QuickMountDraft, 'gender' | 'cityName'> & { gender: number } & Record<string, unknown>;
type ReferenceVariant = ReferenceBody & { id: string; candidateInput?: SavedCaseInput | ReferencePair;
  profile?: ReferenceBirth; settings?: Record<string, unknown> };
type ReferenceCapture = { version: number; provenance: { commit: string; clock: string; httpArchiveSha256: string };
  profile: { chart: ReferenceBirth; case: ReferenceBirth }; bodies: ReferenceBody[]; variants: ReferenceVariant[] };
const digest = (body: string) => createHash('sha256').update(body).digest('hex');
const captured: ReferenceCapture | null = base ? JSON.parse(gunzipSync(readFileSync(referenceFile)).toString('utf8')) : null;
const recordedBodies = new Map(captured?.bodies.map(row => [`${row.scope}/${row.key}`, row]));
const additionalFile = process.env.XUANYU_AI_MOUNT_BOUNDARIES;
const additional: ReferenceCapture | null = base && v315 && additionalFile
  ? JSON.parse(gunzipSync(readFileSync(additionalFile)).toString('utf8')) : null;
const comparison: Array<Record<string, unknown>> = [];
if (captured) {
  const expectedKeys = [...reference.chart.map(key => `chart/${key}`), ...reference.case.map(key => `case/${key}`)];
  if (additional && (additional.version !== 2 || additional.provenance.commit !== expectedCommit ||
      additional.bodies.length !== 0 || additional.provenance.clock !== captured.provenance.clock ||
      !/^[a-f0-9]{64}$/.test(additional.provenance.httpArchiveSha256))) {
    throw Error('The v3.15 supplementary recording has invalid provenance');
  }
  const variants = [...captured.variants, ...(additional?.variants ?? [])];
  if (captured.version !== 2 || captured.provenance.commit !== expectedCommit ||
      !Number.isFinite(Date.parse(captured.provenance.clock)) || !/^[a-f0-9]{64}$/.test(captured.provenance.httpArchiveSha256) ||
      JSON.stringify([...recordedBodies.keys()]) !== JSON.stringify(expectedKeys) ||
      captured.bodies.length !== expectedKeys.length ||
      !Array.isArray(captured.variants) ||
      new Set(variants.map(row => row.id)).size !== variants.length ||
      [...captured.bodies, ...variants].some(row => row.status !== 'ready' || !row.content || digest(row.content) !== row.bodySha256)) {
    throw Error(`Reference AI mount recording is incomplete or does not match the ${version} catalogue`);
  }
}
let prepareSingle: typeof import('../src/ai/pairComputation').prepareSingleTechniqueResults;
let preparePair: typeof import('../src/ai/pairComputation').preparePairTechniqueResults;
let prepareCase: typeof import('../src/ai/caseTechniqueComputation').prepareCaseTechniqueResults;
let buildContext: typeof import('../src/ai/pairContext').buildSingleTechniqueContext;
let buildQuickMountSource: typeof import('../src/ai/quickMount').buildQuickMountSource;
let streamChatCompletion: typeof import('../src/aiModelService').streamChatCompletion;
let source: ReturnType<typeof buildQuickMountSource>;
let event: ReturnType<typeof buildQuickMountSource>;
let aliases: Record<string, string>;
const savedOnly = new Set(['guice', 'tongshefa', 'suzhan', 'tianxing', 'qimenzeri', 'geomancy', 'tarot', 'lingqi']);

function quickFromProfile(scope: 'chart' | 'case', profile: ReferenceBirth, id: string) {
  const moment = (scope === 'chart' ? profile.birth : profile.divTime)!;
  const chart = buildQuickMountSource(scope === 'chart' ? 'natal' : 'event', {
    date: moment.slice(0, -9), time: moment.slice(-8), zone: profile.zone, latitude: profile.gpsLat, longitude: profile.gpsLon,
    cityName: profile.pos ?? '', name: profile.name ?? '合成目录验收', gender: profile.gender === 0 ? 'female' : 'male',
  }, id);
  if (scope === 'chart') {
    Object.assign(chart.params, { hsys: 1, zodiacal: 0, ...(profile.lat ? { lat: profile.lat } : {}),
      ...(profile.lon ? { lon: profile.lon } : {}), ...profile.params });
    chart.settings = { relocation: { relocLat: '51n30', relocLon: '0w07' } };
  }
  return chart;
}

function verifyReferenceBody(expected: ReferenceBody & { id?: string }, status: string, content: string) {
  const { scope, key, id } = expected;
  const label = id ? `${scope}/${key}/${id}` : `${scope}/${key}`;
  const a = expected.content.split('\n');
  const b = content.split('\n');
  const first = a.findIndex((line, i) => line !== b[i]);
  const line = first >= 0 ? first : a.length < b.length ? a.length : -1;
  const result = {
    scope, key, id, referenceStatus: expected.status, candidateStatus: status, content,
    identical: expected.content === content && expected.status === 'ready' && status === 'ready',
    line: line < 0 ? null : line + 1, expected: a[line]?.slice(0, 180), actual: b[line]?.slice(0, 180),
    lineCounts: [a.length, b.length],
  };
  comparison.push(result);
  expect(status, `${label} needs a complete candidate result`).toBe('ready');
  expect(result.identical, `${label}, line ${line + 1}: ${JSON.stringify(result.expected)} / ${JSON.stringify(result.actual)}`).toBe(true);
  return result;
}

function checkReady(value: any, label: string) {
  expect(value?.status, `${label}: ${value?.content}`).toBe('ready');
  expect(value?.partial, `${label}: ${value?.content}`).not.toBe(true);
  expect(value?.content.trim().length, label).toBeGreaterThan(80);
  expect(value?.content, label).not.toMatch(/\bundefined\b|\bNaN\b/);
}

async function checkRequest(context: { fullText: string; budgetSource?: MountBudgetSource }, key: string, bodies: string[]) {
  const request = buildAiSendContext({
    userPrompt: '核对当前挂载', techniqueText: context.fullText, techniqueSource: context.budgetSource,
    materials: [], template: null, conversationMessages: [],
    settings: { ...DEFAULT_ADVANCED_SETTINGS, mountBudgetChars: 120_000 },
  });
  expect(request.sourceBudget?.omitted, key).toEqual([]);
  expect(request.messages[0]?.content, key).toContain(request.sourceText);
  if (request.sourceBudget?.clipped.length) {
    const metadata = request.sourceBudget;
    expect(metadata.rawChars, key).toBeGreaterThan(metadata.budgetChars);
    const sourceLayers = context.budgetSource!.layers;
    sourceLayers.forEach((layer, i) => {
      const header = `【${layer.title}】\n`;
      const start = request.sourceText.indexOf(header);
      expect(start, layer.title).toBeGreaterThanOrEqual(0);
      const next = sourceLayers[i + 1];
      const end = next ? request.sourceText.indexOf(`\n\n【${next.title}】\n`, start + header.length) : request.sourceText.length;
      const body = request.sourceText.slice(start + header.length, end);
      if (metadata.clipped.includes(layer.title)) {
        const marker = body.lastIndexOf('\n...[已裁剪');
        expect(marker, layer.title).toBeGreaterThan(0);
        expect(layer.content.startsWith(body.slice(0, marker)), layer.title).toBe(true);
      } else {
        expect(body === layer.content, layer.title).toBe(true);
      }
    });
  } else {
    for (const body of bodies) expect(request.sourceText.includes(body), `${key} 正文进入实际请求`).toBe(true);
  }
  const dispatched: unknown[] = [];
  const transport = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
    const url = new URL(input instanceof Request ? input.url : String(input), window.location.href);
    if (url.origin !== base) throw Error(`Mount send attempted to leave the test gateway: ${url.origin}`);
    if (url.pathname.endsWith('/ai/mode')) return Response.json({ mode: 'legacy', paused: false });
    if (!url.pathname.endsWith('/ai/chat/stream')) throw Error(`Unexpected endpoint while sending mount: ${url.pathname}`);
    dispatched.push(JSON.parse(String(init?.body)).messages);
    return new Response('data: {"choices":[{"delta":{"content":"验收"}}]}\n\ndata: [DONE]\n\n',
      { headers: { 'Content-Type': 'text/event-stream' } });
  });
  try {
    await streamChatCompletion({ mode: 'server', accessToken: 'synthetic-mount-acceptance', messages: request.messages, onChunk() {} });
  } finally {
    transport.mockRestore();
  }
  expect(dispatched, `${key} 实际发送序列`).toEqual([request.messages]);
  return { sentChars: request.sourceText.length, sentSha256: digest(request.sourceText), clipped: request.sourceBudget?.clipped ?? [] };
}

describe.runIf(Boolean(base))(`${version} entire AI catalogue through the real web gateway`, () => {
  beforeAll(async () => {
    if (!captured) throw Error(`The ${version} recording is required`);
    // Keep reference export clocks stable while native requests use real timers.
    vi.useFakeTimers({ toFake: ['Date'] });
    const clock = captured.provenance.clock;
    vi.setSystemTime(new Date(clock));
    if (v315) {
      // The reference backend was also frozen. Use the native details
      // endpoint's explicit target inputs for the same one-year window.
      const fetch = globalThis.fetch.bind(globalThis);
      vi.stubGlobal('fetch', (url: RequestInfo | URL, init?: RequestInit) =>
        fetch(url, withRelocationReferenceClock(url, init, clock)));
    }
    window.XUANYU_API_BASE_URL = base;
    localStorage.clear();
    sessionStorage.clear();
    ({ prepareSingleTechniqueResults: prepareSingle, preparePairTechniqueResults: preparePair } = await import('../src/ai/pairComputation'));
    ({ prepareCaseTechniqueResults: prepareCase } = await import('../src/ai/caseTechniqueComputation'));
    ({ buildSingleTechniqueContext: buildContext } = await import('../src/ai/pairContext'));
    ({ ORIGINAL_COVERED_BY_CORE: aliases } = await import('../src/aiTechniqueContext'));
    ({ streamChatCompletion } = await import('../src/aiModelService'));
    ({ buildQuickMountSource } = await import('../src/ai/quickMount'));
    source = quickFromProfile('chart', captured.profile.chart, 'synthetic-catalogue-natal');
    event = quickFromProfile('case', captured.profile.case, 'synthetic-catalogue-event');
  }, 60_000);

  afterAll(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    delete window.XUANYU_API_BASE_URL;
    if (process.env.XUANYU_AI_MOUNT_NO_REPORT === '1' || (v315 && process.env.XUANYU_AI_MOUNT_REPORT !== '1')) return;
    const directory = resolve(process.cwd(), '../target/reference-ai-mount');
    mkdirSync(directory, { recursive: true });
    writeFileSync(resolve(directory, v315 ? 'comparison-v315.json.gz' : 'comparison.json.gz'),
      gzipSync(JSON.stringify({ commit: expectedCommit, comparison })));
  });

  it.each(reference.chart)('chart %s computes a complete source-bound context', async originalKey => {
    const key = aliases[originalKey] || originalKey;
    const expected = recordedBodies.get(`chart/${originalKey}`)!;
    if (key === 'relative') {
      const partner = { ...source, id: 'synthetic-catalogue-partner', name: '合成对方',
        params: { ...source.params, date: '1991-02-03', time: '04:05:06' } };
      const result = await preparePair(source, partner, [key]);
      expect(result.relationships.length).toBeGreaterThan(0);
      for (const section of result.relationships) checkReady(section, section.title);
      const sections = result.relationships.map(section => section.content);
      const row = verifyReferenceBody(expected, 'ready', sections.join('\n\n'));
      const { buildPairTechniqueContext } = await import('../src/ai/pairContext');
      Object.assign(row, await checkRequest(buildPairTechniqueContext(source, partner, [key], { computed: result }), key, sections));
      return;
    }
    const result = await prepareSingle(source, [key]);
    const entry = result.self[key];
    const context = buildContext(source, [key], { computed: result });
    const content = context.layers.find(layer => layer.key === key)?.content ?? '';
    const row = verifyReferenceBody(expected, entry?.status ?? 'missing', content);
    checkReady(entry, originalKey);
    expect(context.missingTechniques, originalKey).toEqual([]);
    expect(context.techniquesUsed, originalKey).toHaveLength(1);
    Object.assign(row, await checkRequest(context, key, [content]));
  }, 120_000);

  it.each(reference.case)('case %s honors its time-cast or saved-result source', async originalKey => {
    const key = aliases[originalKey] || originalKey;
    const expected = recordedBodies.get(`case/${originalKey}`)!;
    const saved = expected.saved;
    if (savedOnly.has(originalKey) && !(v315 && originalKey === 'guice')) {
      const unavailable = await prepareCase(event, [key]);
      expect(unavailable.self[key], originalKey).toBeUndefined();
      const context = buildContext(event, [key], { computed: unavailable, snapshots: [] });
      expect(context.techniquesUsed, originalKey).toEqual([]);
      expect(context.missingTechniques, originalKey).toHaveLength(1);
      expect(context.budgetSource?.layers.every(layer => layer.content.length > 0)).toBe(true);
      expect(saved?.withoutRecord, originalKey).toBe('missing');
    }
    if (v315 && originalKey === 'guice') {
      expect(saved?.withoutRecord).toBe('ready');
      const recast = await prepareCase(event, [key]);
      checkReady(recast.self[key], 'guice timepoint');
    }
    const subject = saved
      ? await (await import('./support/aiMountSavedReference')).buildSavedReferenceCandidate({ key: originalKey, candidateInput: saved.candidateInput })
      : event;
    const result = await prepareCase(subject, [key]);
    const entry = result.self[key];
    const context = buildContext(subject, [key], { computed: result, snapshots: [] });
    const content = context.layers.find(layer => layer.key === key)?.content ?? '';
    const row = verifyReferenceBody(expected, entry?.status ?? 'missing', content);
    checkReady(entry, originalKey);
    expect(context.missingTechniques, originalKey).toEqual([]);
    expect(context.techniquesUsed, originalKey).toHaveLength(1);
    Object.assign(row, await checkRequest(context, key, [content]));
  }, 120_000);

  for (const variant of [...(captured?.variants ?? []), ...(additional?.variants ?? [])]) {
    it(`boundary ${variant.id} computes and sends recorded ${variant.scope}/${variant.key}`, async () => {
      const key = aliases[variant.key] || variant.key;
      if (variant.scope === 'chart' && key === 'relative') {
        const { buildPairTechniqueContext } = await import('../src/ai/pairContext');
        const { partnerFromChartParams } = await import('../src/platform/relative/relativeMobile');
        const { rememberAshtakootaSide } = await import('../src/platform/relative/ashtakoota');
        const input = variant.candidateInput as ReferencePair;
        const chart = (p: ReferencePartner, id: string) => {
          const source = buildQuickMountSource('natal', { ...p, cityName: '', gender: p.gender === 0 ? 'female' : 'male' }, id);
          source.params = { ...p, ...source.params, gender: source.params.gender ?? (p.gender === 0 ? 'female' : 'male') };
          return source;
        };
        const a = chart(input.self, 'synthetic-pair-boundary-a'), b = chart(input.partner, 'synthetic-pair-boundary-b');
        const pair = { a: partnerFromChartParams(a.params)!, b: partnerFromChartParams(b.params)! };
        rememberAshtakootaSide(pair, input.maleSide, input.defaultMaleSide);
        try {
          const result = await preparePair(a, b, [key]);
          const sections = result.relationships.map(piece => piece.content);
          const row = verifyReferenceBody(variant, result.relationships.every(piece => piece.status === 'ready') ? 'ready' : 'missing', sections.join('\n\n'));
          const context = buildPairTechniqueContext(a, b, [key], { computed: result });
          expect(buildPairTechniqueContext(b, a, [key], { computed: result }).budgetSource?.layers.some(
            layer => layer.key.startsWith('relationship:'))).toBe(false);
          Object.assign(row, await checkRequest(context, variant.id, sections));
        } finally {
          rememberAshtakootaSide(pair, input.defaultMaleSide, input.defaultMaleSide);
        }
        return;
      }
      const subject = variant.profile ? quickFromProfile(variant.scope, variant.profile, `synthetic-${variant.id}`)
        : await (await import('./support/aiMountSavedReference')).buildSavedReferenceCandidate({
          key: variant.key, candidateInput: variant.candidateInput as SavedCaseInput,
        });
      if (variant.settings) subject.settings = { ...subject.settings, [key]: variant.settings };
      const result = variant.scope === 'chart' ? await prepareSingle(subject, [key]) : await prepareCase(subject, [key]);
      const context = buildContext(subject, [key], { computed: result, snapshots: [] });
      const content = context.layers.find(layer => layer.key === key)?.content ?? '';
      const entry = result.self[key];
      const row = verifyReferenceBody(variant, entry?.status ?? 'missing', content);
      checkReady(entry, variant.id);
      expect(context.missingTechniques).toEqual([]);
      const other = variant.id === 'guice-timepoint-baseline'
        ? { ...event, params: { ...event.params, date: '2020-06-05', time: '03:17:29', latitude: 39.9, longitude: 116.4 } }
        : variant.scope === 'chart' ? source : event;
      const switched = buildContext(other, [key], { computed: result, snapshots: [], includeMountedSnapshots: false });
      expect(switched.budgetSource?.layers.every(layer => layer.content !== content)).toBe(true);
      Object.assign(row, await checkRequest(context, variant.id, [content]));
    }, 120_000);
  }
});
