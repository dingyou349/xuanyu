// Regenerate only the 3.13.2 four-pillar god arrays for the existing UI
// oracle. Usage: node scripts/ai-oracle/generate-bazi-natal-gods-v3132.mjs
// <path-to-Horosa-Web-App-comprehensively-improved-Windows>
//
// The birth chart, dates and all unrelated expected fields remain in the
// historical UI oracle. This executes the unmodified tagged upstream module,
// rather than computing the expected arrays with this project's Rust code.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const upstream = process.argv[2];
if (!upstream) throw new Error('Pass the path to the upstream Windows repository');
const revision = 'af88b0de95796e3b3024ca9f7709bd5312a96f7e';
const sourcePath = 'local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c/astrostudyui/src/utils/baziShenShaLocal.js';
const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');
const source = execFileSync('git', ['show', `${revision}:${sourcePath}`], { cwd: upstream });
const sourceHash = sha256(source);
// Git's canonical LF blob differs in bytes from the CRLF checkout verified by
// zeri-original-source-parity.test.ts; the executable text is equivalent.
if (sourceHash !== '53fd9c1ec3806ecaa386237fb73401add847774d87ae9c42ae5a1b0016d4f282') {
  throw new Error(`Unexpected upstream source SHA-256: ${sourceHash}`);
}

const oracleUrl = new URL('../../web/src-tauri/test-data/bazi-ui-oracle.json', import.meta.url);
const oracleBytes = readFileSync(oracleUrl);
const oracleHash = sha256(oracleBytes);
if (oracleHash !== '8f29141b6021ed5ae39d60253262c0a7a526e83b5f86345298877a72279768fe') {
  throw new Error(`Unexpected historical UI oracle SHA-256: ${oracleHash}`);
}
const oracle = JSON.parse(oracleBytes);
const unpack = (index) => {
  const node = oracle.nodes[index];
  if (Object.hasOwn(node, 'atom')) return node.atom;
  if (node.array) return node.array.map(unpack);
  return Object.fromEntries(node.object.map(([key, value]) => [key, unpack(value)]));
};
const { calcFourPillarShenSha } = await import(`data:text/javascript;base64,${source.toString('base64')}`);
// Preserve the historical non-god fields and derive only the four natal
// lists from the independently executed tagged 3.13.2 source.
const rows = oracle.cases.filter((row) => row.expectedRef != null);
if (new Set(rows.map((row) => row.id)).size !== rows.length) throw new Error('Duplicate UI case ID');
const cases = Object.fromEntries(rows.map((row) => {
  const id = row.id;
  const four = unpack(row.expectedRef).bazi.fourColumns;
  // The upstream UI's buildLocalNongliLite defaults the key position to 年.
  const pos = ['日', '年日'].includes(row.params.godKeyPos) ? row.params.godKeyPos : '年';
  return [id, calcFourPillarShenSha(four, pos, { tianyiSchool: row.params.tianyiSchool })];
}));
const result = {
  source: { revision, file: sourcePath, sha256: sourceHash, function: 'calcFourPillarShenSha' },
  input: { file: 'web/src-tauri/test-data/bazi-ui-oracle.json', sha256: oracleHash },
  cases,
};
const output = new URL('../../rust/horosa-bazi/test-data/bazi-natal-gods-v3132.json', import.meta.url);
const serialized = [
  '{',
  '  "source": ' + JSON.stringify(result.source) + ',',
  '  "input": ' + JSON.stringify(result.input) + ',',
  '  "cases": {',
];
const entries = Object.entries(cases);
for (const [index, [id, gods]] of entries.entries()) {
  serialized.push('    ' + JSON.stringify(id) + ': ' + JSON.stringify(gods) + (index + 1 < entries.length ? ',' : ''));
}
serialized.push('  }', '}', '');
writeFileSync(output, serialized.join('\n'), 'utf8');
console.log(`Wrote ${rows.length} upstream cases to ${fileURLToPath(output)}`);
