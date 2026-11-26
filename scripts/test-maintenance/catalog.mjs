import { readFileSync } from 'node:fs';
import { basename, join, relative } from 'node:path';
import { testProjects } from '../../web/vitest.projects.ts';
import { inventory } from './discovery.mjs';
import { readSuiteMigrations, resolveMigratedFile } from './migrations.mjs';
import { validateReport } from '../test-health.mjs';

const slash = (p) => p.replaceAll('\\', '/');
const domains = [
  ['ai', /^(?:ai-|aizhanxing|yizhangjing-ai)/], ['direction', /^direction-|^star-workbench/],
  ['astro', /^astro-|^zodiac-|^via-combusta/], ['acg', /^acg-/], ['bazi', /^bazi-/],
  ['qimen', /^qimen-/], ['taiyi', /^taiyi-/], ['liureng', /^liureng-/], ['liuyao', /^liuyao-/],
  ['india', /^(?:india-|vedic-|ashtakoota)/], ['relative', /^relative-/], ['archive', /^(?:archive-|harmony-archive)/],
  ['calendar', /^(?:calendar-|civil-calendar|time-stepper)/], ['design', /^(?:design-|theme-|home-|mobile-home)/],
  ['xuanshi', /^xuanshi-/], ['platform', /^(?:pc-|api\.|api-|tauri-|offline-|cloud-|boot-)/],
];
const domainOf = (file, suite) => suite === 'web' ?
  domains.find(([, match]) => match.test(basename(file)))?.[0] ?? basename(file).split(/[.-]/)[0] : suite;

function layerOf(item, source) {
  if (item.excluded) return item.excluded;
  if (/\bfrom\s*["']react(?:-dom[^"']*)?["']|@testing-library|\bimport\s*\(\s*["']react["']/.test(source)) return 'ui-behavior';
  if (/node:fs/.test(source) && !/\bfrom\s*["']\.\.\/src\//.test(source)) return 'source-contract';
  if (/oracle|golden|reference|fixture/i.test(item.file)) return 'reference-contract';
  return item.suite === 'rust' ? 'native' : item.suite === 'tools' ? 'tooling' : 'model-contract';
}

export function buildCatalog(root, { items = inventory(root).items, projects, report = null, migrations = readSuiteMigrations(root) } = {}) {
  const webProjects = projects ?? testProjects(join(root, 'web'));
  const environments = new Map(Object.entries(webProjects).flatMap(([env, files]) => files.map((file) => [`web/${file}`, env])));
  const observed = new Map();
  if (report) {
    validateReport(report);
    for (const result of report.testResults) {
      const file = slash(relative(root, result.name));
      const assertions = result.assertionResults;
      observed.set(file, { cases: assertions.length, passed: assertions.filter(x => x.status === 'passed').length,
        failed: assertions.filter(x => x.status === 'failed').length, skipped: assertions.filter(x => ['skipped', 'pending'].includes(x.status)).length,
        todo: assertions.filter(x => x.status === 'todo').length, elapsedMs: Math.max(0, (result.endTime ?? 0) - (result.startTime ?? 0)) });
    }
  }
  const files = items.map(item => {
    const source = readFileSync(join(root, item.file), 'utf8');
    const lines = source.split(/\r?\n/).length;
    const declarations = [...source.matchAll(/\b(?:it|test)\s*(?:\.\s*(?:skip|todo|only|each|concurrent|sequential))*\s*\(/g)].length;
    const environment = item.excluded ?? environments.get(item.file) ?? (item.suite === 'cloud' || item.suite === 'tools' ? 'node' : 'native');
    const layer = layerOf(item, source);
    const isolated = /\bvi\s*\.\s*(?:mock|doMock|unmock|doUnmock|hoisted|resetModules)\b|\b(?:beforeAll|afterAll)\s*\(/.test(source);
    return { file: item.file, suite: item.suite, domain: domainOf(item.file, item.suite), environment, layer, lines,
      declarations, excluded: item.excluded, mergeHint: !item.excluded && item.suite === 'web' && lines <= 100 && !isolated,
      observed: observed.get(item.file) ?? null };
  });
  const grouped = new Map();
  for (const item of files) {
    const key = `${item.domain}/${item.environment}/${item.layer}`;
    const group = grouped.get(key) ?? { domain: item.domain, environment: item.environment, layer: item.layer, files: 0, declarations: 0, observedCases: 0, observedFiles: 0 };
    group.files++; group.declarations += item.declarations;
    if (item.observed) { group.observedCases += item.observed.cases; group.observedFiles++; }
    grouped.set(key, group);
  }
  const smallGroups = [...grouped].map(([key, group]) => ({ ...group, candidates: files.filter(x => `${x.domain}/${x.environment}/${x.layer}` === key && x.mergeHint).map(x => x.file) }))
    .filter(group => group.candidates.length > 1).sort((a, b) => b.candidates.length - a.candidates.length);
  return { generatedAt: new Date().toISOString(), files, groups: [...grouped.values()].sort((a, b) => a.domain.localeCompare(b.domain) || a.environment.localeCompare(b.environment) || a.layer.localeCompare(b.layer)),
    smallGroups, slow: files.filter(x => x.observed).sort((a, b) => b.observed.elapsedMs - a.observed.elapsedMs).slice(0, 10),
    migrations: [...migrations].map(([from, value]) => ({ from, ...value, current: resolveMigratedFile(from, migrations) })),
    report: report ? { startedAt: Number.isFinite(report.startTime) ? new Date(report.startTime).toISOString() : null,
      success: report.success, observedFiles: observed.size, total: report.numTotalTests } : null };
}

export function displayCatalog(catalog, { json = false, domain } = {}) {
  const selected = domain ? { ...catalog, files: catalog.files.filter(x => x.domain === domain), groups: catalog.groups.filter(x => x.domain === domain),
    smallGroups: catalog.smallGroups.filter(x => x.domain === domain), slow: catalog.slow.filter(x => x.domain === domain) } : catalog;
  if (json) { console.log(JSON.stringify(selected, null, 2)); return; }
  console.log(`测试目录：${selected.files.length} 份当前文件；迁移来源 ${catalog.migrations.length} 份（保留旧路径记录）。`);
  console.log('领域 / 环境 / 层次 · 文件 · 静态声明线索 · 报告中的实际用例');
  for (const group of selected.groups) console.log(`${group.domain} / ${group.environment} / ${group.layer} · ${group.files} · ${group.declarations} · ${group.observedFiles ? `${group.observedCases}（${group.observedFiles} 份文件）` : '未提供运行报告'}`);
  if (catalog.report) console.log(`报告观察：${catalog.report.startedAt} · 总用例 ${catalog.report.total} · success=${catalog.report.success}；外部报告不证明当前输入已验证。`);
  console.log('可复核的合并线索（仍需核对业务、mock、全局设置及生命周期）：');
  for (const group of selected.smallGroups.slice(0, 12)) console.log(`  ${group.domain}/${group.environment}/${group.layer} · ${group.candidates.length} 份小文件`);
  if (selected.slow.length) {
    console.log('耗时较长的文件观察时段（不能相加当作总耗时）：');
    for (const item of selected.slow) console.log(`  ${Math.round(item.observed.elapsedMs)} ms · ${item.file} · ${item.observed.cases} 项`);
  }
  console.log('分层与声明数量为静态线索；参数化用例数量以实际运行报告为准。合并不自动关闭历史问题。');
}
