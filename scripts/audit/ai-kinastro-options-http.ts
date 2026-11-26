// Compare the real native HTTP mount with recorded v3.13.2 snapshots.
import oracle from '../../web/tests/fixtures/ai-kinastro-mount-v313-oracle.json';
import { buildKinastroMountSnapshot, kinastroParams } from '../../web/src/ai/kinastroComputation';
import { allowedOptionKeysForKind, sanitizeCalculateBody } from '../../web/src/platform/calculateContractParams';

const base = process.env.KINASTRO_NATIVE_BASE || 'http://127.0.0.1:19126';
const failures: string[] = [];
for (const [index, item] of oracle.cases.entries()) {
  const params: any = kinastroParams(item.kind, { ...item.params, ...item.options, gender: item.params.gender === 'female' ? 0 : 1 });
  const options: Record<string, unknown> = {};
  for (const key of allowedOptionKeysForKind(item.kind)) if (params[key] !== undefined) options[key] = params[key];
  const request = sanitizeCalculateBody({ kind: item.kind, name: 'AI synthetic', params: { ...params, options } });
  const response = await fetch(`${base}/api/v1/charts/calculate`, { method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify(request), signal: AbortSignal.timeout(60_000) });
  const body = await response.json();
  if (!response.ok || !body.result) { failures.push(`${index} ${item.kind}: HTTP ${response.status} ${JSON.stringify(body)}`); continue; }
  try {
    const actual = (await buildKinastroMountSnapshot(item.kind, body.result, params)).replace(/^日界口径：.*\n/gm, '');
    const expected = item.snapshot.replace(/^日界口径：.*\n/gm, '');
    if (actual !== expected) {
      const a = expected.split('\n'), b = actual.split('\n');
      const line = a.findIndex((text: string, i: number) => text !== b[i]);
      failures.push(`${index} ${item.kind}: snapshot differs at line ${line + 1}; reference=${a[line]}; native=${b[line]}`);
    }
  } catch (error) { failures.push(`${index} ${item.kind}: ${String(error)}`); }
}
if (failures.length) throw Error(`${failures.length} failures:\n${failures.join('\n')}`);
console.log(`${oracle.cases.length} complete native HTTP mounts matched the recorded reference snapshots`);
