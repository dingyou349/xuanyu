#!/usr/bin/env node
/** Real-browser release audit. Every empty page, failed calculation and viewport is recorded. */
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import { BrowserSession, pause } from './lib/browser-session.mjs';
import { captureReleaseSnapshot, assessReleaseSnapshot } from './lib/release-snapshot.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const argv = process.argv.slice(2);
const option = (name, fallback) => { const index = argv.indexOf(`--${name}`); return index < 0 ? fallback : argv[index + 1]; };
const base = option('url', 'http://127.0.0.1:5173').replace(/\/$/, '');
const referenceUrl = option('reference', '');
const out = path.resolve(option('out', path.join(root, '.artifacts/v312-browser')));
const widths = option('widths', '1440,360,390,430').split(',').map(Number);
const only = option('only', '').split(',').filter(Boolean);
const timeout = Number(option('timeout', '60000'));
const screenshot = !argv.includes('--no-screenshots');
const require = createRequire(path.join(root, 'web/package.json'));
const ts = require('typescript');
const code = ts.transpileModule(await readFile(path.join(root, 'web/src/design/techniqueMenu.ts'), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText;
const menuModule = { exports: {} };
vm.runInNewContext(code, { exports: menuModule.exports });
const selectedMenus = menuModule.exports.TECHNIQUE_MENU.filter(item => !only.length || only.includes(item.id));
const menu = argv.includes('--subtabs') ? selectedMenus.flatMap(item => (item.subtabs || []).map(tab => ({
  ...item, id: `${item.id}/${tab.id}`, menuId: item.id, subtabId: tab.id, label: `${item.label} · ${tab.label}`,
  kind: tab.kind || item.kind, page: tab.page, subtabs: undefined,
}))) : selectedMenus;
if (!menu.length) throw Error('No matching techniques');
const report = { schema: 'horosa.release-browser/1', generatedAt: new Date().toISOString(), referenceUrl, base, widths, scope: argv.includes('--subtabs') ? 'all selected subtab input routes and calculated result panels; option combinations are reported separately' : 'main menu default panels; option combinations and subtab coverage are reported separately', rows: [] };
const browser = new BrowserSession();
const capture = async () => browser.evaluate(`(${captureReleaseSnapshot.toString()})()`);
const chartMenuIds = new Set(menu.filter(item => !item.page).map(item => item.id));

// The original public navigation event runs the same route handler as its menu.
// The connected props are read only to inspect completion, except for loading the fixed test record.
const referenceProps = `(() => {
  const element=document.querySelector('#root')?.firstElementChild;
  const key=Object.keys(element||{}).find(k=>k.startsWith('__reactFiber'));
  for(let fiber=element?.[key];fiber;fiber=fiber.return){const props=fiber.memoizedProps;if(props?.astro?.fields&&props.dispatch)return props;}
  return null;
})()`;

async function prepareReference() {
  await browser.resize(1440, 1000);
  await browser.navigate(referenceUrl);
  await browser.waitFor(`!!(${referenceProps})?.astro?.chartObj`, { timeout, label: 'reference natal result' });
  await browser.evaluate(`(() => {
    const props=${referenceProps};
    props.dispatch({type:'astro/fetchByChartData',payload:{birth:'1990-01-01 12:00:00',ad:1,zone:'+08:00',lat:'30n00',lon:'120e00',gpsLat:30,gpsLon:120,gender:1,hsys:1,zodiacal:0,name:'版本对照',pos:'杭州'}});
    return true;
  })()`);
  await browser.waitFor(`(${referenceProps})?.astro?.fields?.date?.value?.format('YYYY-MM-DD HH:mm:ss') === '1990-01-01 12:00:00'`, { timeout, label: 'fixed reference birth' });
  await pause(500);
}

async function inspectRefactor(item) {
  await browser.resize(widths[0], widths[0] < 768 ? 844 : 1000);
  const url = `${base}/#${item.page || `chart/input/${item.id}`}`;
  await browser.navigate(url, `document.querySelector('.xy-main')?.innerText.trim().length > 40`);
  await browser.waitFor(`document.querySelector('.xy-main')?.innerText.trim().length > 80`, { timeout, label: `${item.id} content` });
  if ((item.menuId || item.id) === 'relativechart') {
    await browser.evaluate(`(() => {
      const values={secondDate:'1988-05-20',secondTime:'08:00:00',secondZone:'+08:00',secondLatitude:31.2,secondLongitude:121.5,secondGender:'female'};
      for(const [name,value] of Object.entries(values)){
        const field=document.querySelector('[name="option.'+name+'"]');if(!field)throw Error('Missing second-person field: '+name);
        const proto=field instanceof HTMLSelectElement?HTMLSelectElement.prototype:HTMLInputElement.prototype;
        Object.getOwnPropertyDescriptor(proto,'value').set.call(field,String(value));
        field.dispatchEvent(new Event('input',{bubbles:true}));field.dispatchEvent(new Event('change',{bubbles:true}));
      }
      return true;
    })()`);
  }
  const started = await browser.evaluate(`(() => {
    const button=[...document.querySelectorAll('button')].find(e=>e.getClientRects().length && e.textContent.includes('开始排盘'));
    if(!button)return false;
    button.click();return true;
  })()`);
  let calculationError;
  if (item.id === 'direction') {
    try {
      await browser.waitFor(`!!document.querySelector('.horosa-pd-pixel-table tbody tr[aria-selected],.pd-event-stream-card')`, { timeout, label: 'real primary-direction events' });
    } catch(error) { calculationError = error.message; }
  } else if (chartMenuIds.has(item.id)) {
    if (!started) calculationError = 'calculation-trigger-missing';
    else {
      try {
        await browser.waitFor(`!!document.querySelector('[data-step="result"] .xy-panel-frame-body') || [...document.querySelectorAll('[role="alert"]')].some(e=>e.getClientRects().length)`, { timeout, label: `${item.id} result` });
      } catch (error) { calculationError = error.message; }
    }
  }
  await browser.settleNetwork();
  await pause(250);
  const snapshots = [];
  for (const width of widths) {
    await browser.resize(width, width < 768 ? 844 : 1000);
    await browser.evaluate('window.scrollTo(0,0)');
    await pause(200);
    const snapshot = await capture();
    snapshot.assessment = assessReleaseSnapshot(snapshot, { resultRequired: chartMenuIds.has(item.id), mobile: width < 768 });
    if (item.kind && ![item.kind, ...(item.subtabs || []).map(tab => tab.kind)].includes(snapshot.techniqueKind)) {
      snapshot.assessment = { status: 'fail', failures: [...snapshot.assessment.failures, `wrong-technique:${snapshot.techniqueKind}`] };
    }
    if (calculationError) snapshot.assessment = { status: 'fail', failures: [...snapshot.assessment.failures, calculationError] };
    if (screenshot) {
      snapshot.screenshot = path.join(out, 'screenshots', `${item.id.replaceAll('/', '-')}-${width}.png`);
      await browser.screenshot(snapshot.screenshot);
    }
    snapshot.textHash = createHash('sha256').update(snapshot.text).digest('hex');
    snapshots.push(snapshot);
  }
  return { url, started, snapshots };
}

async function inspectReference(item) {
  await browser.resize(1440, 1000);
  await browser.evaluate(`window.dispatchEvent(new CustomEvent('horosa:navigate',{detail:{key:${JSON.stringify(item.menuId || item.id)},subkey:${JSON.stringify(item.subtabId || '')}}}));true`);
  await browser.waitFor(`(${referenceProps})?.astro?.currentTab === ${JSON.stringify(item.menuId || item.id)}`, { timeout, label: `reference ${item.id} navigation` });
  await pause(1800);
  await browser.waitFor(`(document.querySelector('#mainContent')||document.body).innerText.trim().length > 40`, { timeout, label: `reference ${item.id} content` });
  const snapshot = await capture();
  snapshot.referenceState = await browser.evaluate(`(() => {const props=${referenceProps};return {tab:props?.astro?.currentTab,subtab:props?.astro?.currentSubTab,birth:props?.astro?.fields?.date?.value?.format('YYYY-MM-DD HH:mm:ss')}})()`);
  snapshot.assessment = assessReleaseSnapshot(snapshot);
  if (screenshot) {
    snapshot.screenshot = path.join(out, 'screenshots', `reference-${item.id.replaceAll('/', '-')}-1440.png`);
    await browser.screenshot(snapshot.screenshot);
  }
  return snapshot;
}

async function save() {
  await writeFile(path.join(out, 'report.json'), JSON.stringify(report, null, 2) + '\n');
  const lines = ['# 3.12.0 浏览器验收', '', `生成时间：${report.generatedAt}`, '', '默认主菜单面板逐项检查。页面加载不代表功能一致；表中通过只覆盖所列视口的结果呈现与溢出检查。', '', '| 技法 | ' + widths.join(' | ') + (referenceUrl ? ' | 参考端 |' : ' |'), '|---|' + widths.map(() => '---|').join('') + (referenceUrl ? '---|' : '')];
  for(const row of report.rows) {
    const cells = widths.map((width, index) => {
      const assessment = row.refactor?.snapshots?.[index]?.assessment;
      return assessment ? assessment.status === 'pass' ? '通过' : assessment.failures.join(', ') : row.error || '未验证';
    });
    if (referenceUrl) cells.push(row.reference?.assessment?.status === 'pass' ? '已采集' : row.referenceError || '未采集');
    lines.push(`| ${row.label} (${row.id}) | ${cells.join(' | ')} |`);
  }
  await writeFile(path.join(out, 'summary.md'), lines.join('\n') + '\n');
}

await mkdir(out, { recursive: true });
try {
  await browser.open();
  // Profiles and no network credentials belong to this isolated browser only.
  await browser.navigate(base, `!!document.querySelector('.xy-main')`);
  await browser.evaluate(`localStorage.setItem('horosa-theme','ink');localStorage.setItem('horosa.user_profiles',JSON.stringify([{id:'audit-v312',name:'版本对照',gender:'male',date:'1990-01-01',time:'12:00:00',zone:'+08:00',latitude:30,longitude:120,cityName:'杭州',createdAt:1700000000000,updatedAt:1700000000000}]));localStorage.setItem('horosa.active_profile_id','audit-v312');true`);
  for(const item of menu) {
    const row = { id: item.id, label: item.label };
    const start = browser.events.length;
    try { row.refactor = await inspectRefactor(item); } catch (error) { row.error = error.message; }
    row.browserErrors = browser.events.slice(start).filter(event => event.method === 'Runtime.exceptionThrown' || event.method === 'Network.loadingFailed').map(event => ({ method: event.method, description: event.params.exceptionDetails?.exception?.description || event.params.errorText })).slice(0, 15);
    report.rows.push(row);
    await save();
    console.log(`${item.id}: ${row.error || row.refactor.snapshots.map(snapshot => `${snapshot.viewport.width}=${snapshot.assessment.status}`).join(' ')}`);
  }
  if(referenceUrl) {
    await prepareReference();
    for(const item of menu) {
      const row = report.rows.find(row => row.id === item.id);
      try { row.reference = await inspectReference(item); } catch(error) { row.referenceError = error.message; }
      await save();
      console.log(`reference ${item.id}: ${row.referenceError || row.reference.assessment.status}`);
    }
  }
} finally { await save(); await browser.close(); }
console.log(`Report: ${out}`);
if (report.rows.some(row => row.error || row.referenceError || row.refactor?.snapshots.some(snapshot => snapshot.assessment.status !== 'pass'))) process.exitCode = 1;
