import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';

export const HERE = path.dirname(fileURLToPath(import.meta.url));
export const ROOT = path.resolve(HERE, '..', '..');
export const GOLD_DIR = 'rust/server-rs/tests/goldens';
export const GOLD_ROOT = path.join(ROOT, GOLD_DIR);
export const ORACLE_REL = 'web/src-tauri/test-data/lingqi-original-oracle.json';
export const SPEC_REL = 'scripts/conclusion-assertions/spec.json';

export const LINGQI_PATHS = [
  'oracle.seededCases[0].expected.counts',
  'oracle.structuralCases[0].counts',
  'oracle.structuralCases[0].expectedGuaName',
  'oracle.structuralCases[0].expectedGuaYao',
  'oracle.structuralCases[0].expected.layers[0].xing',
  'oracle.timeCases[0].expectedSeed',
];

export const readUtf8 = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
export const loadSpec = () => JSON.parse(readUtf8(SPEC_REL));
export const loadOracle = () => JSON.parse(readUtf8(ORACLE_REL));
export const loadGolden = (kind) =>
  JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(GOLD_ROOT, `${kind}.json.gz`))).toString('utf8'));

export const sha256 = (text) => createHash('sha256').update(text, 'utf8').digest('hex');

export function resolveRelPath(root, relPath) {
  let cur = root;
  for (const seg of relPath.split('.')) {
    if (cur == null) return { ok: false };
    const m = seg.match(/^(.*?)(?:\[(\d+)\])?$/);
    const name = m[1];
    const idx = m[2];
    if (name) {
      if (typeof cur !== 'object' || !(name in cur)) return { ok: false };
      cur = cur[name];
    }
    if (idx !== undefined) {
      if (!Array.isArray(cur) || Number(idx) >= cur.length) return { ok: false };
      cur = cur[Number(idx)];
    }
  }
  return { ok: true, v: cur };
}

export const resolveDotPath = (root, p) => resolveRelPath(root, p.split('.').slice(1).join('.'));

export const countDistinct = (cases, relPath) => {
  const seen = new Set();
  for (const c of cases) {
    const r = resolveRelPath(c.response.result, relPath);
    if (r.ok) seen.add(JSON.stringify(r.v));
  }
  return seen.size;
};

export const displayValue = (v) => {
  let s;
  if (typeof v === 'number') s = Number.isInteger(v) ? String(v) : String(Math.round(v * 1e6) / 1e6);
  else if (typeof v === 'string') s = v.replace(/\s+/g, ' ').trim();
  else s = JSON.stringify(v);
  if (s.length > 46) s = s.slice(0, 46) + '…';
  return s.split('|').join('\\|');
};
