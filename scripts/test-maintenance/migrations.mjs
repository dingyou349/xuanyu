import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const testPath = /^web\/tests\/.+\.test\.(?:ts|tsx)$/;
const safePath = (value) => typeof value === 'string' && testPath.test(value) &&
  !value.includes('\\') && !value.split('/').some(part => !part || part === '.' || part === '..') &&
  !/(?:\.browser|-browser)\.test\.ts$/.test(value);

export function migrationIndex(manifest) {
  if (manifest?.version !== 1 || !Array.isArray(manifest.groups)) throw new Error('测试迁移清单格式无效。');
  const index = new Map(), targets = new Set();
  for (const group of manifest.groups) {
    if (!safePath(group.target) || !['unit', 'ui'].includes(group.environment) || !Array.isArray(group.sections) || !group.sections.length || targets.has(group.target)) {
      throw new Error('测试迁移目标无效或重复。');
    }
    targets.add(group.target);
    const sections = new Set();
    for (const entry of group.sections) {
      if (!safePath(entry.from) || entry.from === group.target || index.has(entry.from) || typeof entry.section !== 'string' ||
          !entry.section.trim() || sections.has(entry.section)) throw new Error('测试迁移来源或分段无效、重复。');
      sections.add(entry.section);
      index.set(entry.from, { target: group.target, section: entry.section });
    }
  }
  for (const file of index.keys()) resolveMigratedFile(file, index);
  return index;
}

export function readSuiteMigrations(root) {
  const path = join(root, 'scripts/test-maintenance/suite-migrations.json');
  return existsSync(path) ? migrationIndex(JSON.parse(readFileSync(path, 'utf8'))) : new Map();
}

export function resolveMigratedFile(file, index = new Map()) {
  const seen = new Set();
  while (index.has(file)) {
    if (seen.has(file)) throw new Error('测试迁移清单包含循环。');
    seen.add(file);
    file = index.get(file).target;
  }
  return file;
}

export function testAliases(file, index) {
  return [file, ...[...index.keys()].filter((old) => resolveMigratedFile(old, index) === file)];
}

export function migrationCoverage(from, index) {
  if (!index.has(from)) return null;
  const sections = [], seen = new Set();
  let file = from;
  while (index.has(file)) {
    if (seen.has(file)) throw new Error('测试迁移清单包含循环。');
    seen.add(file);
    const migration = index.get(file);
    sections.unshift(migration.section);
    file = migration.target;
  }
  return { from, target: file, prefix: `${sections.join(' ')} ` };
}

export const validMigrationCoverage = (value) => value && safePath(value.from) && safePath(value.target) && value.from !== value.target &&
  typeof value.prefix === 'string' && value.prefix.trim().length > 0 && value.prefix.endsWith(' ') && value.prefix.length <= 1000;

// A merged suite can supply evidence for manual review of a file-level legacy
// issue. This never resolves an issue by itself or infers an individual pass.
export function legacyCoveragePass(issue, events, coverage, fingerprint) {
  if (issue.kind !== 'legacy' || !fingerprint || !validMigrationCoverage(coverage) || coverage.from !== issue.file) return null;
  const { target, prefix } = coverage;
  const run = [...events].sort((a, b) => a.at?.localeCompare(b.at) || a.id.localeCompare(b.id)).reverse()
    .find(event => event.kind === 'run' && event.suite === issue.suite && event.suites.some(suite => suite.file === target));
  if (!run?.context.reliable || run.context.after !== fingerprint || !run.suites.some(suite => suite.file === target && suite.status === 'passed' && suite.executed > 0)) return null;
  const cases = run.observations.filter(item => item.file === target && item.kind === 'case' && item.name.startsWith(prefix));
  return cases.length && cases.every(item => item.status === 'passed' && !item.ambiguous) ? run.id : null;
}

export function migratedLegacyPass(issue, events, index, fingerprint) {
  return legacyCoveragePass(issue, events, migrationCoverage(issue.file, index), fingerprint);
}
