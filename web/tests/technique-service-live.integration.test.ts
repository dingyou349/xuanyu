// @vitest-environment jsdom
/** Explicit artifact-backed integration: no network or expectations are fabricated. */
import { describe, expect, it, vi } from 'vitest';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve, basename } from 'node:path';
import { gunzipSync } from 'node:zlib';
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

const recordings = process.env.HOROSA_SKILL_PILOT_RECORDINGS;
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
