import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';

export const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const json = file => JSON.parse(readFileSync(file, 'utf8'));
const ui = 'astrostudyui/src/';
const menus = 'pages/index.js';
const registry = 'constants/SubTabRegistry.js';
const registryFamilies = { auxchart: 'AUX_SUBTABS', cnyibu: 'CNYIBU_SUBTABS', zeri: 'ZERI_SUBTABS',
  cntradition: 'CNTRADITION_SUBTABS', relativechart: 'RELATIVE_SUBTABS' };
const nestedFamilies = [
  ['mingother/dongya', 'utils/eastAsiaSnapshot.js', 'EAST_ASIA_TABS'],
  ['mingother/zhufang', 'utils/zhufangArts.js', 'ZHUFANG_TABS'],
];
// The reference tab keys are preserved in saved workspaces. Xuanyu uses named
// tabs in AstroInfoDeck for the same result sections.
const natalTabs = { info: '1', aspects: '2', planets: '3', classical: '4', possibilities: '5', patterns: '6',
  egypt: 'egypt', details: 'details', interpret: 'interpret' };
const quantifiedTabs = { midpoints: 'Midpoint', dial90: 'Dial', ephemeris: 'GraphicEphem', sixhouses: 'HouseFrames' };

function tsFor(root) {
  return createRequire(path.join(root, 'web/package.json'))('typescript');
}

// The navigation module loads React and starts browser services. Read the actual declarations,
// including JSX tabs, without mounting it or importing unrelated account and network code.
function sourceTable(ts, read, filename) {
  const source = ts.createSourceFile(filename, read(filename), ts.ScriptTarget.Latest, true,
    filename.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.JSX);
  if (source.parseDiagnostics.length) throw Error(`Cannot parse ${filename}`);
  const declarations = new Map();
  const tabs = [];
  function visit(node) {
    if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name)) declarations.set(node.name.text, node.initializer);
    if ((ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) && ['TabPane', 'InfoDeckPanel'].includes(node.tagName.getText(source))) {
      const attr = Object.fromEntries(node.attributes.properties.filter(ts.isJsxAttribute)
        .map(prop => [prop.name.getText(source), prop.initializer?.text]));
      tabs.push({ key: attr.key ?? attr.value, label: attr.tab ?? attr.value });
    }
    ts.forEachChild(node, visit);
  }
  visit(source);
  function array(name, keys) {
    let value = declarations.get(name);
    if (value && ts.isConditionalExpression(value)) value = value.whenTrue;
    if (!value || !ts.isArrayLiteralExpression(value) || !value.elements.length) throw Error(`Expected array ${filename}#${name}`);
    return value.elements.map(node => {
      if (!keys && ts.isStringLiteral(node)) return node.text;
      if (!ts.isObjectLiteralExpression(node)) throw Error(`Unsupported member of ${name}`);
      return Object.fromEntries(keys.map(key => {
        const prop = node.properties.find(p => p.name?.text === key);
        if (prop?.initializer?.kind === ts.SyntaxKind.NullKeyword) return [key, null];
        if (!prop || !ts.isStringLiteral(prop.initializer)) throw Error(`Expected literal ${filename}#${name}.${key}`);
        return [key, prop.initializer.text];
      }));
    });
  }
  const prop = (obj, key) => obj && ts.isObjectLiteralExpression(obj) && obj.properties.find(p => p.name?.text === key)?.initializer;
  function literal(node) {
    if (!node) return undefined;
    if (ts.isStringLiteral(node)) return node.text;
    if (ts.isNumericLiteral(node)) return Number(node.text);
    if (node.kind === ts.SyntaxKind.TrueKeyword || node.kind === ts.SyntaxKind.FalseKeyword) return node.kind === ts.SyntaxKind.TrueKeyword;
    return undefined;
  }
  function choices(node) {
    if (node && ts.isIdentifier(node)) node = declarations.get(node.text);
    if (node && ts.isArrayLiteralExpression(node)) return node.elements.map(literal);
    if (!node || !ts.isCallExpression(node) || !ts.isPropertyAccessExpression(node.expression)) return;
    if (node.expression.name.text === 'concat') {
      const parts = [node.expression.expression, ...node.arguments].map(choices);
      if (parts.every(Array.isArray)) return parts.flat();
    }
    if (node.expression.name.text !== 'map') return;
    const list = declarations.get(node.expression.expression.text);
    const body = node.arguments[0]?.body;
    if (list && ts.isArrayLiteralExpression(list) && body && ts.isPropertyAccessExpression(body)) {
      return list.elements.map(item => literal(prop(item, body.name.text)));
    }
  }
  function settings(name) {
    const schema = declarations.get(name)?.arguments?.[1];
    if (!schema || !ts.isObjectLiteralExpression(schema)) return {};
    const result = {};
    for (const field of schema.properties) {
      const node = prop(field.initializer, 'oneOf');
      const values = choices(node) ?? (!node && typeof literal(prop(field.initializer, 'def')) === 'boolean' ? [false, true] : []);
      if (values.length && values.every(v => v !== undefined)) result[field.name.text] = [...new Set(values)];
    }
    return result;
  }
  return { array, settings, get tabs() {
    if (tabs.some(tab => !tab.key || !tab.label)) throw Error(`Dynamic tab needs source review: ${filename}`);
    return tabs;
  } };
}

export function loadReferenceCheckout(root, revision) {
  // Reuse the backend authority check for the designated checkout and calculation sources.
  const probe = 'import importlib,json; a=importlib.import_module("reference-backend-inventory"); '
    + 'p=a.reference_project(); import sys; print(json.dumps(dict(a.check_reference_revision(p,sys.argv[1]),checkout=str(a.REFERENCE_CHECKOUT.resolve()))))';
  return JSON.parse(execFileSync('python', ['-B', '-X', 'utf8', '-c', probe, revision],
    { cwd: path.join(root, 'scripts/audit'), encoding: 'utf8', windowsHide: true, timeout: 90000 }));
}

export async function loadReference(root) {
  const revision = json(path.join(root, 'scripts/audit/manifests/backend-active-release.json')).referenceRevision;
  const source = { status: 'blocked', referenceRevision: revision, routes: [], settings: [], archives: [], files: {} };
  try {
    const identity = loadReferenceCheckout(root, revision);
    Object.assign(source, identity, { path: identity.sourceRoot });
    const tags = execFileSync('git', ['-C', identity.checkout, 'tag', '--points-at', revision],
      { encoding: 'utf8', windowsHide: true }).trim().split(/\r?\n/).filter(tag => /^v\d+\.\d+\.\d+$/.test(tag));
    if (tags.length !== 1) throw Error('Active reference must identify one version tag');
    source.version = tags[0];
    const ts = tsFor(root);
    function read(file) {
      const bytes = readFileSync(path.join(source.path, ui, file));
      source.files[ui + file] = sha256(bytes);
      return bytes.toString('utf8');
    }
    const table = file => sourceTable(ts, read, file);
    const navigation = table(menus).array('navigationPages', ['key', 'label', 'group']);
    const groups = table(registry);
    const children = new Map();
    for (const [id, field] of Object.entries(registryFamilies)) {
      children.set(id, groups.array(field).map(key => ({ key, file: registry })));
    }
    for (const [parent, file, name] of [
      ['direction', 'components/direction/AstroDirectMain.js'],
      ['auxchart/germanytech', 'components/germany/AstroGermany.js'],
      ['calendar', 'components/calendar/CalendarMain.js'],
      ['mingother', 'components/mingother/MingOtherMain.js', 'MING_OTHER_TECHNIQUE_TABS'],
      ['shusuan', 'components/kinastro/main/rightPanel.js', 'techniques'], ...nestedFamilies,
    ]) {
      const result = table(file);
      const rows = name ? result.array(name, ['key', 'label']) : result.tabs;
      if (!rows.length) throw Error(`No reference techniques in ${file}`);
      children.set(parent, rows.map(row => ({ ...row, file })));
    }
    const fengshuiFile = 'components/fengshui/FengShuiMain.js';
    const fengshui = table(fengshuiFile);
    children.set('fengshui', [
      ...fengshui.array('MODE_OPTIONS', ['value', 'label']).map(item => ({ key: item.value, label: item.label })),
      ...fengshui.array('LIQI_SCHOOLS').map(key => ({ key })),
    ].map(row => ({ ...row, file: fengshuiFile })));
    const natalFile = 'components/astro/AstroChartMain.js';
    children.set('astrochart', table(natalFile).tabs.filter(row => !['memo', 'note'].includes(row.key))
      .map(row => ({ ...row, file: natalFile })));
    function addRoute(id, label, file, group) {
      source.routes.push({ id, label, file: ui + file, group, groupOnly: children.has(id) && id !== 'astrochart' });
      for (const child of children.get(id) ?? []) addRoute(id + '/' + child.key, child.label, child.file, group);
    }
    for (const row of navigation) addRoute(row.key, row.label, menus, row.group);
    const settingsFile = 'utils/pageSettingsRegistry.js';
    const settingsCode = read(settingsFile);
    // This versioned, dependency-free registry expands grouped fields with sameReason().
    const { PAGE_SETTINGS_REGISTRY } = await import('data:text/javascript;base64,' + Buffer.from(settingsCode).toString('base64'));
    source.settings = PAGE_SETTINGS_REGISTRY.map(({ page, file, exportName, fields, exempt = {}, noPageControl = {} }) =>
      ({ page, file: ui + file, fields: fields.filter(key => !Object.hasOwn(noPageControl, key)),
        choices: table(file).settings(exportName), exempt, noPageControl }));
    const casesFile = 'utils/localcases.js';
    source.archives = table(casesFile).array('CASE_TYPE_OPTIONS', ['value', 'tab', 'subTab', 'label'])
      .map(row => ({ ...row, file: ui + casesFile }));
    source.fingerprint = sha256(JSON.stringify([source.referenceRevision, source.files]));
    source.status = 'current';
  } catch (error) {
    source.problem = error.message;
  }
  return source;
}

export function loadCandidate(root) {
  const web = path.join(root, 'web');
  const require = createRequire(path.join(web, 'package.json'));
  const { buildSync } = createRequire(require.resolve('vite/package.json'))('esbuild');
  const bundle = buildSync({ platform: 'node', format: 'cjs', write: false, bundle: true, packages: 'external',
    metafile: true, absWorkingDir: root, stdin: { resolveDir: web, loader: 'ts', contents: [
      "export { MODULE_REGISTRY, REGISTRY_DIAGNOSTICS } from './src/components/module-form/moduleRegistry'",
      "export { TECHNIQUE_MENU, QUANTIFIED_VIEWS } from './src/design/techniqueMenu'",
      "export { resolveWorkbench } from './src/design/workbench'",
      "export { KIND_CAPABILITIES } from './src/platform/nativeCapabilities'",
      "export { DIRECTION_TECHNIQUES } from './src/direction/directionConstants'",
      "export { EAST_ASIA_TABS } from './src/platform/eastasia/eastAsiaSnapshot.js'",
      "export { ZHUFANG_TABS } from './src/platform/zhufang/zhufangArts.js'",
    ].join('\n') } });
  const assembled = { exports: {} };
  new Function('module', 'exports', 'require', bundle.outputFiles[0].text)(assembled, assembled.exports, require);
  const { MODULE_REGISTRY: modules, KIND_CAPABILITIES: capabilities, DIRECTION_TECHNIQUES,
    TECHNIQUE_MENU, QUANTIFIED_VIEWS, resolveWorkbench, REGISTRY_DIAGNOSTICS: diagnostics, EAST_ASIA_TABS, ZHUFANG_TABS } = assembled.exports;
  const nested = { direction: DIRECTION_TECHNIQUES.map(item => ({ key: item.key, label: item.name })),
    'auxchart/germanytech': QUANTIFIED_VIEWS.map(tab => ({ key: quantifiedTabs[tab.id] ?? tab.id, label: tab.label })),
    'mingother/dongya': EAST_ASIA_TABS, 'mingother/zhufang': ZHUFANG_TABS };
  const fengshuiFile = 'web/src/renderers/FengshuiEngineWorkspacePanel.tsx';
  const fengshui = sourceTable(tsFor(root), file => readFileSync(path.join(root, file), 'utf8'), fengshuiFile);
  nested.fengshui = [...fengshui.array('MODE_OPTIONS', ['value', 'label']).map(item => ({ key: item.value, label: item.label })),
    ...fengshui.array('LIQI_SCHOOLS').map(key => ({ key, label: key }))];
  const astro = sourceTable(tsFor(root), file => readFileSync(path.join(root, file), 'utf8'), 'web/src/renderers/astro/AstroInfoDeck.tsx');
  nested.astrochart = astro.tabs.filter(t => !['memo', 'note'].includes(t.key)).map(t => ({ key: natalTabs[t.key] ?? t.key, label: t.label }));
  const routes = [];
  for (const page of TECHNIQUE_MENU) {
    routes.push({ id: page.id, label: page.label, group: page.group, kind: page.kind ?? page.page,
      groupOnly: Boolean(page.subtabs?.length || nested[page.id]) && page.id !== 'astrochart' });
    for (const child of page.subtabs ?? []) {
      const selected = resolveWorkbench(page.id, child.id);
      if (selected?.subtab?.id !== child.id) throw Error(`Unresolved workbench tab ${page.id}/${child.id}`);
      const id = page.id + '/' + child.id;
      routes.push({ id, label: selected.label, kind: selected.kind, variant: selected.variant, groupOnly: Boolean(nested[id]) });
    }
  }
  for (const [id, entries] of Object.entries(nested)) {
    const host = routes.find(route => route.id === id);
    if (!host) throw Error(`Missing host route ${id}`);
    for (const item of entries) routes.push({ id: id + '/' + item.key, label: item.label, kind: host.kind, variant: item.key });
  }
  const rust = readFileSync(path.join(root, 'rust/xuanyu-contract/src/lib.rs'), 'utf8');
  const dispatch = rust.match(/fn compute_legacy_at_uncached\b[\s\S]+?\n\}/)?.[0];
  const serviceKinds = [...(dispatch ?? '').matchAll(/^\s*((?:"[^"]+"\s*\|\s*)*"[^"]+")\s*=>/gm)]
    .flatMap(match => [...match[1].matchAll(/"([^"]+)"/g)].map(m => m[1]));
  const native = readFileSync(path.join(web, 'src-tauri/src/lib.rs'), 'utf8');
  const nativeTable = native.match(/const KIND_CAPABILITIES:[^=]+=(?:\s*)&\[([\s\S]+?)\];/)?.[1];
  const desktopKinds = [...(nativeTable ?? '').matchAll(/\("([^"]+)",\s*(true|false),\s*"([^"]*)",\s*(true|false)\)/g)]
    .map(([,kind, build, endpoint, offline]) => ({ kind, build: build === 'true', endpoint, offline: offline === 'true' }));
  if (!serviceKinds.length || !desktopKinds.length) throw Error('Could not read Rust calculation dispatch or desktop capabilities');
  const pilots = json(path.join(root, 'shared/techniques/pilot.v1.json')).techniques;
  return { routes, modules, capabilities, diagnostics, serviceKinds, desktopKinds, pilots };
}
