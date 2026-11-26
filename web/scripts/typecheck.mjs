import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const webDir = fileURLToPath(new URL('..', import.meta.url));
const nativePackage = createRequire(import.meta.url).resolve('@typescript/native/package.json');
const compiler = path.join(path.dirname(nativePackage), 'bin', 'tsc');
const cache = path.join(webDir, 'node_modules', '.cache', 'horosa-typecheck.tsbuildinfo');
const nodeOptions = process.env.NODE_OPTIONS ?? '';
const hasHeapLimit = /(?:^|\s)--max[-_]old[-_]space[-_]size(?:=|\s|$)/i.test(nodeOptions);
const result = spawnSync(process.execPath, [
  ...(hasHeapLimit ? [] : ['--max-old-space-size=8192']),
  compiler,
  '--noEmit',
  '--incremental',
  '--tsBuildInfoFile', cache,
  ...process.argv.slice(2),
], { cwd: webDir, stdio: 'inherit' });

if (result.error) console.error(`Unable to start TypeScript: ${result.error.message}`);
process.exitCode = result.status ?? 1;
