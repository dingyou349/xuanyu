import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { runTechniqueGate } from '../reference-test-workflow/adapters/technique-replay.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const args = process.argv.slice(2);
if (args.length !== 4 || args[0] !== '--plan' || args[2] !== '--output') throw Error('Usage: --plan PLAN.json --output NEW_DIRECTORY');
const directory = path.resolve(root, args[3]), relative = path.relative(root, directory);
if (!relative || relative.startsWith('..') || path.isAbsolute(relative) || relative.split(path.sep)[0] === '.data') throw Error('Output directory must be inside workspace outside user data');
mkdirSync(directory);
const plan = JSON.parse(readFileSync(path.resolve(root, args[1]), 'utf8'));
const result = await runTechniqueGate({ root, outputDir: directory, plan });
writeFileSync(path.join(directory, 'report.json'), JSON.stringify(result, null, 2) + '\n', { flag: 'wx' });
console.log(JSON.stringify({ status: result.status, counts: result.counts, issues: result.diagnostics?.length ?? null }));
if (result.status !== 'passed') process.exitCode = 1;
