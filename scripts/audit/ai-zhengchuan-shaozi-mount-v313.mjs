// Compare native Shaozi mount text against independently generated reference text.
import { readFileSync } from 'node:fs';
import { buildZhengChuanSnapshotText } from '../../web/src/ai/original/shusuan/zhengchuanSnapshot.js';
const fixture = JSON.parse(readFileSync(new URL('../../web/tests/fixtures/ai-zhengchuan-mount-v313-oracle.json', import.meta.url), 'utf8'));
for (const [index, item] of fixture.cases.filter(c => c.request).entries()) {
  const response = await fetch('http://127.0.0.1:8090/api/v1/chart-rpc', { method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ action: 'shusuan/shaozi-natal', payload: { params: item.request } }),
    signal: AbortSignal.timeout(30000) });
  const raw = await response.json(), result = raw.Result;
  if (!response.ok || raw.ResultCode !== 0 || !result?.reading || !result?.verses) throw Error(`case ${index + 1}: missing native response`);
  const verses = Object.fromEntries(Object.values(result.verses).filter(v => v?.num != null && v?.text).map(v => [String(v.num), v.text]));
  const actual = buildZhengChuanSnapshotText(result.reading, verses);
  if (actual !== item.expected) {
    const a = actual.split('\n'), b = item.expected.split('\n');
    const differences = [];
    for (let i = 0; i < Math.max(a.length, b.length); i++) if (a[i] !== b[i]) differences.push(`line ${i + 1}: reference=${b[i] || ''}; native=${a[i] || ''}`);
    console.error(`case ${index + 1}: ${differences.length} differing lines\n${differences.slice(0, 8).join('\n')}`);
    process.exitCode = 1;
  } else console.log(`case ${index + 1}: complete mount text matched`);
}
