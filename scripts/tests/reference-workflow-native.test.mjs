import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
function fixture(t) {
  const cwd = mkdtempSync(join(tmpdir(), 'horosa-reference-native-'));
  t.after(() => rmSync(cwd, { recursive: true, force: true, maxRetries: 20, retryDelay: 100 }));
  return { cwd, dir(name) { const path = join(cwd, name); mkdirSync(path); return path; } };
}

test('Pester results require consistent counts, completed cases and successful process', async () => {
  const { normalizePesterReport } = await import('../reference-test-workflow/adapters/pester.mjs');
  const report = { version: 1, complete: true, counts: { collected: 3, passed: 1, failed: 1, skipped: 1, todo: 0, cancelled: 0 },
    cases: [{ name: 'ok', status: 'passed' }, { name: 'broken', status: 'failed' }, { name: 'skip', status: 'skipped' }] };
  const process = { exitCode: 1, finished: true };
  assert.equal(normalizePesterReport({ report, process }).status, 'failed');
  const allSkipped = { ...report, counts: { ...report.counts, passed: 0, failed: 0, skipped: 3 }, cases: report.cases.map(row => ({ ...row, status: 'skipped' })) };
  assert.notEqual(normalizePesterReport({ report: allSkipped, process: { exitCode: 0, finished: true } }).status, 'passed');
  assert.notEqual(normalizePesterReport({ report: { ...report, counts: { ...report.counts, collected: 4 } }, process }).status, 'passed');
  assert.notEqual(normalizePesterReport({ report: { ...report, complete: false }, process: { exitCode: 0, finished: true } }).status, 'passed');
});

test('a real Pester subprocess exposes pass, failure and skip or identifies missing Pester', { skip: process.platform !== 'win32' }, async (t) => {
  const { runPesterSuite } = await import('../reference-test-workflow/adapters/pester.mjs');
  const f = fixture(t), outputDir = f.dir('output');
  writeFileSync(join(f.cwd, 'Cases.Tests.ps1'), "Describe 'fixture' { It 'ok' { 1 | Should Be 1 }; It 'bad' { 1 | Should Be 2 }; It 'later' -Skip { } }\n");
  const result = await runPesterSuite({ root, cwd: f.cwd, outputDir, files: ['Cases.Tests.ps1'], timeoutMs: 30000 });
  if (result.status === 'blocked') { t.skip(result.reason); return; }
  assert.equal(result.status, 'failed', JSON.stringify(result));
  assert.deepEqual(result.counts, { collected: 3, passed: 1, failed: 1, skipped: 1, todo: 0, cancelled: 0 });
  assert.notEqual(result.process.exitCode, 0);
});

test('JUnit XML counts each real testcase and rejects missing, stale, truncated and all-skipped results', async (t) => {
  const { readJUnitReports } = await import('../reference-test-workflow/adapters/junit.mjs');
  const f = fixture(t), xmlDir = f.dir('xml');
  const xml = '<testsuite name="example.Cases" tests="2" failures="1" errors="0" skipped="0">' +
    '<testcase name="pass" classname="example.Cases"/><testcase name="fail" classname="example.Cases"><failure message="bad"/></testcase></testsuite>';
  writeFileSync(join(xmlDir, 'TEST-example.Cases.xml'), xml);
  const run = (name, options = {}) => readJUnitReports({ root, xmlDir, outputDir: f.dir(name), timeoutMs: 15000,
    expectedClasses: ['Cases'], notBeforeMs: 0, ...options });
  const failed = await run('failed');
  assert.equal(failed.status, 'failed', JSON.stringify(failed));
  assert.deepEqual(failed.counts, { collected: 2, passed: 1, failed: 1, skipped: 0, todo: 0, cancelled: 0 });
  assert.notEqual((await run('missing', { expectedClasses: ['Other'] })).status, 'passed');
  assert.notEqual((await run('stale', { notBeforeMs: Date.now() + 60000 })).status, 'passed');
  writeFileSync(join(xmlDir, 'TEST-example.Cases.xml'), '<testsuite');
  assert.notEqual((await run('truncated')).status, 'passed');
  writeFileSync(join(xmlDir, 'TEST-example.Cases.xml'), '<testsuite name="example.Cases" tests="1" failures="0" errors="0" skipped="1"><testcase name="skip"><skipped/></testcase></testsuite>');
  assert.notEqual((await run('skipped')).status, 'passed');
});

test('Android offline preflight requires the exact wrapper distribution cache and completed extraction', async (t) => {
  const { inspectOfflineGradle } = await import('../reference-test-workflow/adapters/junit.mjs');
  const f = fixture(t), android = f.dir('android'), gradleUserHome = f.dir('gradle-home');
  const wrapper = join(android, 'gradle/wrapper'); mkdirSync(wrapper, { recursive: true });
  const properties = join(wrapper, 'gradle-wrapper.properties');
  writeFileSync(properties, 'distributionBase=GRADLE_USER_HOME\ndistributionPath=wrapper/dists\n' +
    'distributionUrl=https\\://services.gradle.org/distributions/gradle-9.9.1-bin.zip\n' +
    'distributionSha256Sum=' + 'a'.repeat(64) + '\n');
  const check = () => inspectOfflineGradle({ android, gradleUserHome });
  assert.equal(check().ok, false);
  const other = join(gradleUserHome, 'wrapper/dists/gradle-9.9.1-bin/other');
  mkdirSync(join(other, 'gradle-9.9.1/bin'), { recursive: true });
  writeFileSync(join(other, 'gradle-9.9.1/bin/gradle'), 'fixture');
  writeFileSync(join(other, 'gradle-9.9.1-bin.zip.ok'), '');
  assert.equal(check().ok, false);
  // This is Gradle's MD5/base36 cache key for the exact distribution URL.
  const expected = join(gradleUserHome, 'wrapper/dists/gradle-9.9.1-bin/dol8b552jwt4yhd7ihm3iahwb');
  mkdirSync(join(expected, 'gradle-9.9.1/bin'), { recursive: true });
  writeFileSync(join(expected, 'gradle-9.9.1/bin/gradle'), 'fixture');
  assert.equal(check().ok, false);
  writeFileSync(join(expected, 'gradle-9.9.1-bin.zip.ok'), '');
  assert.equal(check().ok, true);
});
