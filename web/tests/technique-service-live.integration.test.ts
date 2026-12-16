// @vitest-environment jsdom
/** Explicit artifact-backed integration: no network or expectations are fabricated. */
import { describe, expect, it, vi } from 'vitest';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve, basename } from 'node:path';
import { gunzipSync, gzipSync } from 'node:zlib';
import { createHash } from 'node:crypto';
import mammoth from 'mammoth';
import { PDFDocument } from 'pdf-lib';
import { buildAiExportDocument, exportAiDocument } from '../src/platform/aiExport';
import { projectTechniqueText } from '../src/techniques/client';
import { validateTechniqueResult } from '../src/techniques/protocol';
import { techniqueSnapshotMeta } from '../src/techniques/chartAdapter';
import { writeTechniqueProvider } from '../src/techniques/settings';
import { saveTechniqueSnapshot } from '../src/ai/techniqueSnapshots';
import { sourceSignature } from '../src/ai/sourceIdentity';
import { techniqueContentStore } from '../src/ai/techniqueContentSettings';

const recordings = process.env.XUANYU_SKILL_PILOT_RECORDINGS;
const livePlan = process.env.XUANYU_SKILL_PILOT_PLAN;
const plan = livePlan ? JSON.parse(readFileSync(livePlan, 'utf8')) : null;
const hash = (bytes: Uint8Array) => createHash('sha256').update(bytes).digest('hex');

describe.skipIf(!plan)('selected Skill through application entry points', () => {
  it.each((plan?.cases ?? [{ id: 'unconfigured' }]) as { id: string; technique: string; input: any }[])(
    '$id records the result consumed by the application', async ({ id, technique, input }) => {
      const { publicApi } = await import('../src/api');
      const { invokeAstroPredictiveNative } = await import('../src/direction/astroPredictiveNativeRpc');
      const { RiziDayPanel } = await import('../src/renderers/calendar/RiziDayPanel');
      const { writeGlobalSettings } = await import('../src/shell/globalSettings');
      const { render, screen, fireEvent, waitFor } = await import('@testing-library/react');
      const { createElement } = await import('react');
      localStorage.clear();
      writeTechniqueProvider({ provider: 'horosa-skill', serviceOrigin: plan.origin });
      writeGlobalSettings({ dayBoundary: input.after23NewDay ? 'after23' : 'after24', lateZiHourMode: input.lateZiHourUseNextDay ? 'nextDay' : 'today' });
      const url = plan.origin + '/api/v1/techniques/run';
      const realFetch = window.fetch.bind(window);
      const http: any[] = [];
      const request = vi.spyOn(window, 'fetch').mockImplementation(async (target, init) => {
        if (String(target) !== url) throw Error('Unexpected consumer request ' + target);
        const sent = Buffer.from(String(init?.body), 'utf8');
        const response = await realFetch(target, init);
        const raw = Buffer.from(await response.clone().arrayBuffer());
        http.push({ url, status: response.status, request: JSON.parse(sent.toString('utf8')),
          response: JSON.parse(raw.toString('utf8')), requestBase64: sent.toString('base64'), responseBase64: raw.toString('base64'),
          requestSha256: hash(sent), responseSha256: hash(raw) });
        return response;
      });
      try {
        let data;
        if (technique === 'bazi' || technique === 'astrochart') {
          const chart = await publicApi<any>('/charts/calculate', 'POST', {
            kind: technique === 'bazi' ? 'bazi' : 'astrology', name: 'Skill验收', params: input,
          });
          expect(chart.coreVersion).toContain('horosa-skill');
          data = chart.result;
        } else if (technique === 'solarreturn') {
          const result = await invokeAstroPredictiveNative<{ techniqueResult?: { technique?: string }; [key: string]: unknown }>('astro_predictive_native', {
            method: 'solar_lunar_return', params: { ...input, returnType: 'solar' },
          });
          const { techniqueResult, ...chart } = result;
          expect(techniqueResult?.technique).toBe(technique);
          data = chart;
        } else {
          const view = render(createElement(RiziDayPanel, {
            defaultPersons: input.persons, defaultYear: input.year, defaultEvent: input.event,
          }));
          try {
            const waitForCase = () => waitFor(() => {
              expect(http.at(-1)?.status).toBe(200);
              expect(http.at(-1)?.request.input.selectedYmd).toBe(input.selectedYmd);
              expect(screen.getByTestId('rizi-detail')).toHaveTextContent(http.at(-1).response.data.selectedYmd);
            }, { timeout: 125_000 });
            if (input.selectedYmd) {
              const button = await screen.findByRole('button', { name: '选择吉日 ' + input.selectedYmd }, { timeout: 125_000 });
              fireEvent.click(button);
            }
            await waitForCase();
            data = http.at(-1).response.data;
            const ranking = screen.getByTestId('rizi-ranking');
            for (const row of data.result.list) expect(ranking).toHaveTextContent(row.ymd);
          } finally { view.unmount(); }
        }
        const last = http.at(-1);
        expect(http).toHaveLength(technique === 'rizi' && input.selectedYmd ? 2 : 1);
        expect(last.status).toBe(200);
        expect(last.request.input).toEqual(input);
        expect(data).toEqual(last.response.data);
        writeFileSync(resolve(recordings!, id + '.json.gz'), gzipSync(JSON.stringify({
          ...last, runId: plan.runId, technique, consumerVerified: true,
        })));
      } finally { request.mockRestore(); }
    }, 300_000);
});
function bytes(blob: Blob): Promise<Uint8Array> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(new Uint8Array(reader.result as ArrayBuffer));
    reader.onerror = () => reject(reader.error);
    reader.readAsArrayBuffer(blob);
  });
}
describe.skipIf(!recordings)('real Skill result → AI snapshot → TXT/Word/PDF', () => {
  it.each([
    ['astrochart-default', 'astrology'], ['bazi-option-1-1-1-1-0-shufa', 'bazi'],
    ['solarreturn-default', 'solarreturn'], ['rizi-2-selected', 'rizi'],
  ])('%s retains authoritative text in every export', async (name, kind) => {
    localStorage.clear();
    writeTechniqueProvider({ provider: 'horosa-skill', serviceOrigin: '' });
    const recorded = JSON.parse(gunzipSync(readFileSync(resolve(recordings!, `${name}.json.gz`))).toString('utf8'));
    const result = validateTechniqueResult(recorded.response, recorded.request);
    const body = projectTechniqueText(result);
    const chart: any = { kind: kind === 'astrology' ? kind : 'bazi', name: 'Skill验收', params: result.input,
      result: result.data, calculatedAt: result.calculatedAt, coreVersion: result.engine.sourceHash,
      ...(['astrology', 'bazi'].includes(kind) ? { techniqueResult: result } : {}) };
    saveTechniqueSnapshot(kind, body, { ...techniqueSnapshotMeta(result), sourceSignature: sourceSignature(chart) });
    if (kind === 'rizi') {
      // Full export explicitly opts into the selected-day section, off by default.
      expect(buildAiExportDocument({ kind, chart, requireMatchingChart: true }).text).not.toContain('[所选吉日·完整日课]');
      techniqueContentStore.save({ 'calendar:所选吉日·完整日课': true });
    }
    const doc = buildAiExportDocument({ kind, chart, requireMatchingChart: true });
    expect(doc.hasSnapshot).toBe(true);
    expect(doc.text).toContain(body);
    const captured: Blob[] = [];
    vi.spyOn(URL, 'createObjectURL').mockImplementation(blob => { captured.push(blob as Blob); return 'blob:pilot'; });
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    vi.stubGlobal('fetch', vi.fn(async (url: any) => {
      const filename = basename(String(url).split('?')[0]);
      const font = readFileSync(resolve('src/assets/fonts', filename));
      return { ok: true, arrayBuffer: async () => Uint8Array.from(font).buffer };
    }));
    try {
      for (const format of ['txt', 'word', 'pdf'] as const) expect(await exportAiDocument(doc, format)).toBe('download');
      expect(captured).toHaveLength(3);
      const outputs = await Promise.all(captured.map(bytes));
      expect(new TextDecoder().decode(outputs[0])).toBe(doc.text);
      const word = await mammoth.extractRawText({ buffer: Buffer.from(outputs[1]) });
      // Headings lose their bracket/diamond markers and GFM separators are
      // presentation. Values and their order must survive the real DOCX.
      const compact = (value: string) => value.replace(/^\s*\|?(?:\s*:?-{2,}:?\s*\|)+\s*$/gm, '').replace(/\s|[\[\]【】◆*#`|]/g, '');
      const expectedText = compact(body), wordText = compact(word.value);
      expect(wordText.includes(expectedText), 'DOCX must preserve source values in order after removing heading/table markup').toBe(true);
      const pdf = await PDFDocument.load(outputs[2]);
      expect(pdf.getPageCount()).toBeGreaterThan(0);
      const artifacts = outputs.map((output, index) => {
        const file = `${name}.${['txt', 'docx', 'pdf'][index]}`;
        writeFileSync(resolve(recordings!, file), output);
        return { file, bytes: output.byteLength, sha256: createHash('sha256').update(output).digest('hex') };
      });
      writeFileSync(resolve(recordings!, `${name}-exports.json`), JSON.stringify({ artifacts, pdfPages: pdf.getPageCount(), engine: result.engine }, null, 2));
    } finally { vi.unstubAllGlobals(); vi.restoreAllMocks(); }
  }, 60_000);
});
