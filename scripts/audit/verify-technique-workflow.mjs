/** Invoke the normal stateful and WebView adapters for technique-only acceptance. */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { snapshotInputs } from '../reference-test-workflow/snapshot.mjs';
import { runStatefulGate } from '../reference-test-workflow/adapters/reference-stateful.mjs';
import { runDesktopWebviewGate } from '../reference-test-workflow/adapters/desktop-webview.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const [gate, output, binary, sha256, port, predictiveSource] = process.argv.slice(2);
const manifest = JSON.parse(readFileSync(join(root, 'scripts/reference-test-workflow/manifest.json')));
if (gate === 'snapshot') {
  const snapshot = await snapshotInputs({ root, roots: manifest.discoveryRoots });
  console.log(JSON.stringify(snapshot));
  process.exitCode = snapshot.sha256 ? 0 : 1;
} else {
  const outputDir = dirname(output);
  let result;
  if (gate === 'stateful' || gate === 'stateful-full') {
    const suite = manifest.suites.find(item => item.id === 'reference-stateful');
    result = await runStatefulGate({ root, outputDir, candidate: { binary, sha256 }, timeoutMs: suite.timeoutMs,
      techniquesOnly: gate === 'stateful' });
  } else if (gate === 'desktop') {
    result = await runDesktopWebviewGate({ root, toolRoot: root, outputDir, sha256, timeoutMs: 48 * 60 * 1000,
      localBuild: true, port: Number(port), predictiveSource });
  } else throw new Error('Unknown technique workflow gate: ' + gate);
  writeFileSync(output, JSON.stringify(result) + '\n', { flag: 'wx' });
  process.exitCode = result.status === 'passed' ? 0 : 1;
}
