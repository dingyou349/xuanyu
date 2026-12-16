import { createRequire } from 'node:module';
import path from 'node:path';
import { existsSync, readFileSync, realpathSync, statSync } from 'node:fs';
import { root, sha } from './technique-consumer-cases.mjs';

const schools = {
  bazhai: '八宅 · 大游年', xuankong: '玄空飞星', sanhe: '三合 · 十二长生水法', jinsuo: '金锁玉关', qiankun: '乾坤国宝',
  zibai: '紫白飞星', fuxing: '辅星水法 · 翻卦九星', jingyin: '净阴净阳 · 纳甲水法', dagua: '玄空大卦 · 六十四卦',
  xingshi: '形势 · 龙穴砂水向', zeri: '择日 · 年神/造命', liufa: '玄空六法 · 谈养吾', mingli: '命理派 · 以命配宅',
  luopan: '综合罗经 · 三针分层', daxuankong: '大玄空 · 单盘挨星', shuilong: '水龙 · 平洋水法',
  huasha: '改造化煞 · 形煞/气煞', zhaiduan: '阳宅判断 · 三方合参',
};
const instant = '2026-11-27T04:00:00.000Z';
export const workbenchCases = Object.keys(schools).flatMap(school => (school === 'mingli' ? ['default', 'birth-year'] : ['default']).map(variant => ({
  id: 'workbench/fengshui/' + school + '/' + variant, obligationId: 'case:fengshui/' + school + '/' + variant,
  entry: 'fengshui/' + school, scope: 'complete chart object used by the mounted Fengshui workbench',
  sourceId: 'ui:src/components/fengshui/LiqiWorkspace.js:computeLiqi', scenarios: [variant], school, variant,
})));

export async function referenceWorkbench(project) {
  const ui = path.join(project, 'astrostudyui'), dir = path.join(ui, 'src/components/fengshui/liqiWorkspace');
  const web = createRequire(path.join(root, 'web/package.json'));
  const { build } = createRequire(web.resolve('vite/package.json'))('esbuild');
  const output = await build({ absWorkingDir: ui, stdin: { contents: "export {liqiDefaultState} from './options'; export {computeLiqi} from './compute';", resolveDir: dir },
    bundle: true, write: false, metafile: true, platform: 'node', packages: 'external', format: 'cjs', loader: { '.js': 'jsx' } });
  const sources = Object.keys(output.metafile.inputs).filter(file => file !== '<stdin>').map(file => path.resolve(ui, file));
  sources.push(path.join(ui, 'src/components/fengshui/LiqiWorkspace.js'));
  const inputs = Object.fromEntries(sources.map(file => [file, sha(readFileSync(file))]));
  const clock = class extends Date { constructor(...args) { super(...(args.length ? args : [Date.parse(instant)])); } static now() { return Date.parse(instant); } };
  const result = { exports: {} };
  new Function('module', 'require', 'Date', output.outputFiles[0].text)(result, createRequire(path.join(ui, 'package.json')), clock);
  return { inputs, get(item) {
    const state = result.exports.liqiDefaultState();
    if (item.variant === 'birth-year') state.ml.mingYear = 1990;
    const pan = result.exports.computeLiqi(item.school, state, { geo: null });
    if (!pan || typeof pan.available !== 'boolean') throw Error('Original workbench returned no chart state for ' + item.id);
    return { input: { clock: instant, school: item.school, state, geo: null }, pan };
  } };
}

const contentTypes = new Map([
  ['.html', 'text/html; charset=utf-8'], ['.js', 'text/javascript; charset=utf-8'], ['.css', 'text/css; charset=utf-8'],
  ['.json', 'application/json'], ['.woff2', 'font/woff2'], ['.woff', 'font/woff'], ['.svg', 'image/svg+xml'],
  ['.png', 'image/png'], ['.webp', 'image/webp'], ['.wasm', 'application/wasm'],
]);

/** Load the project's verified build in the same Chromium session and origin as the transport replay. */
export async function loadBuiltWorkbench(browser, origin) {
  const directory = realpathSync(path.join(root, 'web/dist'));
  const index = path.join(directory, 'index.html');
  if (!statSync(index).isFile()) throw Error('The Web build is missing index.html');
  const inputs = {}, pending = new Set();
  let assetError;
  let closing = false;
  const builtAsset = async ({ requestId, request }) => {
    const url = new URL(request.url);
    const file = path.resolve(directory, url.pathname === '/' ? 'index.html' : decodeURIComponent(url.pathname.slice(1)));
    if (request.method !== 'GET' || url.origin !== origin || !file.startsWith(directory + path.sep) ||
        !existsSync(file) || !statSync(file).isFile()) {
      await browser.send('Fetch.continueRequest', { requestId });
      return;
    }
    if (!realpathSync(file).startsWith(directory + path.sep)) throw Error('Built asset points outside web/dist');
    const bytes = readFileSync(file);
    const key = path.relative(root, file).replaceAll(path.sep, '/');
    const digest = sha(bytes);
    if (inputs[key] && inputs[key] !== digest) throw Error('Built asset changed during replay: ' + key);
    inputs[key] = digest;
    await browser.send('Fetch.fulfillRequest', { requestId, responseCode: 200,
      responseHeaders: [{ name: 'Content-Type', value: contentTypes.get(path.extname(file)) ?? 'application/octet-stream' }],
      body: bytes.toString('base64') }, 120000);
  };
  const receive = event => {
    const { method, params } = JSON.parse(event.data);
    if (method !== 'Fetch.requestPaused') return;
    if (closing) return;
    const operation = builtAsset(params).catch(async error => {
      assetError ??= error;
      await browser.send('Fetch.failRequest', { requestId: params.requestId, errorReason: 'Failed' }).catch(() => {});
    });
    pending.add(operation);
    void operation.finally(() => pending.delete(operation));
  };
  // Limit interception to static resources. In particular, navigation away
  // and normal API traffic must retain the browser's own network behavior.
  await browser.send('Fetch.enable', { patterns: [
    { urlPattern: origin + '/', requestStage: 'Request' },
    ...['assets', 'vendor', 'fonts', 'data', 'fengshui', 'planetarium', 'tarot-art', 'astrodata'].map(dir =>
      ({ urlPattern: `${origin}/${dir}/*`, requestStage: 'Request' })),
  ] });
  browser.ws.addEventListener('message', receive);
  return { inputs, async close() {
    try {
      closing = true;
      await Promise.all(pending);
      await browser.send('Fetch.disable');
    } finally { browser.ws.removeEventListener('message', receive); }
    if (assetError) throw assetError;
    if (!inputs['web/dist/index.html']) throw Error('Chromium did not load the built workbench');
    for (const [file, digest] of Object.entries(inputs)) {
      if (sha(readFileSync(path.join(root, file))) !== digest) throw Error('Built asset changed during replay: ' + file);
    }
  } };
}

// Read the complete object the mounted workbench passes to its chart and interpretation.
// Only the committed React tree is traversed. Hidden workbenches and old alternate fibers are excluded.
function renderedPan(school, requireAvailable) {
  const board = [...document.querySelectorAll('.horosa-fengshui-liqi-chart')].find(node => node.getClientRects().length);
  if (!board) return null;
  const key = Object.keys(board).find(name => name.startsWith('__reactFiber$'));
  let fiber = board[key];
  while (fiber?.return) fiber = fiber.return;
  const stack = [fiber?.stateNode?.current];
  const candidates = [];
  while (stack.length) {
    const node = stack.pop();
    if (!node) continue;
    if (node.memoizedProps?.active === true && node.memoizedProps.school === school) {
      for (let hook = node.memoizedState; hook; hook = hook.next) {
        const memo = hook.memoizedState;
        if (Array.isArray(memo) && memo[1]?.[0] === school && typeof memo[0]?.available === 'boolean') candidates.push(memo[0]);
      }
    }
    stack.push(node.child, node.sibling);
  }
  if (candidates.length > 1) throw Error('Expected exactly one committed Liqi chart result, got ' + candidates.length);
  const pan = candidates[0];
  return pan && (!requireAvailable || pan.available) ? JSON.stringify(pan) : null;
}

export async function openWorkbench(browser, origin) {
  await browser.send('Emulation.setTimezoneOverride', { timezoneId: 'Asia/Shanghai' });
  await browser.send('Page.addScriptToEvaluateOnNewDocument', { source: `{
    const OriginalDate = Date, ms = OriginalDate.parse(${JSON.stringify(instant)});
    window.Date = new Proxy(OriginalDate, { construct: (target, args, other) => Reflect.construct(target, args.length ? args : [ms], other),
      get: (target, key) => key === 'now' ? () => ms : Reflect.get(target, key), apply: () => new OriginalDate(ms).toString() });
  }` });
  const button = `document.querySelector('[data-catalog-entry="fengshui"] button[aria-labelledby]')`;
  await browser.navigate(origin + '/#techniques', '!!(' + button + ')');
  await browser.evaluate('(' + button + ').click()');
  const selector = `[...document.querySelectorAll('[aria-label="风水画布与理气流派"]')].find(e=>e.getClientRects().length)`;
  await browser.waitFor('!!(' + selector + ')', { label: 'Fengshui workbench' });
  let selected;
  return async item => {
    if (selected !== item.school) {
      await browser.evaluate('(' + selector + ').click()');
      const option = `[...document.querySelectorAll('[role="option"]')].find(e=>e.getClientRects().length&&e.textContent.trim()===${JSON.stringify(schools[item.school])})`;
      await browser.waitFor('!!(' + option + ')', { timeout: 5000, label: schools[item.school] });
      await browser.evaluate('(' + option + ').click()');
      selected = item.school;
    }
    if (item.variant === 'birth-year') {
      const field = `[...document.querySelectorAll('.horosa-fengshui-liqi-params input[type="number"]')].find(e=>e.getClientRects().length && +e.min===1900 && +e.max===2100)`;
      await browser.waitFor('!!(' + field + ')', { label: 'Fengshui birth year', timeout: 5000 });
      await browser.evaluate(`{const f=${field};Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(f,'1990');
        f.dispatchEvent(new Event('input',{bubbles:true})); f.dispatchEvent(new Event('change',{bubbles:true}));}`);
    }
    return await browser.waitFor('(' + renderedPan.toString() + ')(' + JSON.stringify(item.school) + ',' + (item.variant === 'birth-year') + ')',
      { label: 'committed workbench chart ' + item.school, timeout: 8000 });
  };
}
