// Verify the recorded 3.13.2 source hashes against a local upstream Git checkout.
// Usage: node scripts/audit/verify-via-combusta-v3132-source.mjs <upstream-repository>
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const upstream = process.argv[2];
if (!upstream) throw new Error('Provide the local upstream Git repository path.');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const fixture = JSON.parse(readFileSync(path.join(root, 'web/tests/fixtures/via-combusta-v3132-source-updates.json'), 'utf8'));
const git = (...args) => execFileSync('git', ['-C', upstream, ...args], { maxBuffer: 16 * 1024 * 1024 });
const tagCommit = git('rev-parse', `${fixture.sourceRelease}^{commit}`).toString('utf8').trim();
if (tagCommit !== fixture.sourceCommit) throw new Error(`${fixture.sourceRelease} resolves to ${tagCommit}, expected ${fixture.sourceCommit}`);
if (fixture.upstreamSha256LineEndings !== 'CRLF') throw new Error('Unexpected source hash line-ending convention.');
const verified = new Map();
for (const [target, entry] of Object.entries(fixture.files)) {
  const sourcePath = `${fixture.sourceRoot}${entry.source}`;
  const bytes = git('show', `${tagCommit}:${sourcePath}`);
  const normalized = bytes.toString('utf8').replace(/\r\n/g, '\n').replace(/\n/g, '\r\n');
  const actual = createHash('sha256').update(normalized, 'utf8').digest('hex');
  if (actual !== entry.upstreamSha256) throw new Error(`${target}: upstream hash ${actual} does not match ${entry.upstreamSha256}`);
  verified.set(sourcePath, actual);
}
console.log(`Verified ${Object.keys(fixture.files).length} mappings to ${verified.size} upstream files at ${tagCommit}.`);
