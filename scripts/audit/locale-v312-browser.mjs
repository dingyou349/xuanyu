import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { BrowserSession, pause } from './lib/browser-session.mjs';

const directory = new URL('../../docs/verification/artifacts/locale-v312/', import.meta.url);
const browser = await new BrowserSession().open();
const checks = [];
const hash = value => createHash('sha256').update(value).digest('hex');
const clickRadio = label => browser.evaluate(`(() => {
  const radio = [...document.querySelectorAll('[role="radio"]')].find(node => node.textContent.trim() === ${JSON.stringify(label)});
  if (!radio) throw Error('Language choice missing');
  radio.click();
  return true;
})()`);
try {
  await browser.navigate(process.env.HOROSA_AUDIT_URL || 'http://127.0.0.1:5173');
  await browser.evaluate(`(() => { [...document.querySelectorAll('button')].find(node => node.textContent.trim() === '新命盘').click(); return true; })()`);
  await browser.waitFor(`!!document.querySelector('#xy-technique-form input[name="date"]')`);
  await browser.evaluate(`(() => {
    const form = document.querySelector('#xy-technique-form');
    for (const [name, value] of Object.entries({date:'1990-01-01',time:'12:00:00',latitude:'30',longitude:'120',zone:'+08:00'})) {
      const input = form.elements.namedItem(name);
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, value);
      input.dispatchEvent(new Event('input', {bubbles:true}));
      input.dispatchEvent(new Event('change', {bubbles:true}));
    }
    form.requestSubmit();
    return true;
  })()`);
  await browser.waitFor(`!!document.querySelector('.pc-astro-container') && !document.body.innerText.includes('研算中')`, { timeout: 60000, label: 'real natal calculation' });
  await pause(800);
  await browser.evaluate(`window.__localeChart = () => {
    const node = document.querySelector('.pc-astro-container');
    const key = Object.keys(node).find(key => key.startsWith('__reactFiber'));
    for (let fiber = node[key]; fiber; fiber = fiber.return) {
      const chart = fiber.memoizedProps?.chart;
      if (chart?.result && chart?.kind === 'astrology') return JSON.stringify(chart);
    }
    throw Error('Calculated chart model missing');
  }; true`);
  const original = await browser.evaluate(`({
    chart: window.__localeChart(),
    text: document.querySelector('.pc-astro-container').textContent,
    inputs: [...document.querySelectorAll('#xy-technique-form input')].map(node => [node.name,node.value]),
    profiles: localStorage.getItem('horosa.user_profiles')
  })`);
  const model = JSON.parse(original.chart);
  assert.equal(model.params.date, '1990-01-01');
  assert.equal(model.params.time, '12:00:00');
  assert(original.text.includes('太阳'));
  checks.push({ name: 'real birth calculation', kind: model.kind, date: model.params.date, time: model.params.time, resultKeys: Object.keys(model.result), chartSha256: hash(original.chart) });

  await clickRadio('繁體');
  await browser.waitFor(`document.documentElement.dataset.horosaScript === 'hant' && !!document.querySelector('.pc-astro-container') && document.querySelector('.pc-astro-container').textContent.includes('太陽')`);
  assert.equal(await browser.evaluate(`window.__localeChart()`), original.chart);
  assert.deepEqual(await browser.evaluate(`[...document.querySelectorAll('#xy-technique-form input')].map(node => [node.name,node.value])`), original.inputs);
  assert.equal(await browser.evaluate(`localStorage.getItem('horosa.user_profiles')`), original.profiles);
  assert.equal(await browser.evaluate(`localStorage.getItem('horosa.ui.script')`), 'hant');
  checks.push({ name: 'desktop traditional', chartUnchanged: true, inputsUnchanged: true, profilesUnchanged: true, persisted: true });
  await browser.screenshot(new URL('desktop-hant.png', directory).pathname.replace(/^\/(\w:)/, '$1'));

  await clickRadio('简体');
  await browser.waitFor(`document.documentElement.dataset.horosaScript === 'hans' && document.querySelector('.pc-astro-container').textContent.includes('太阳')`);
  assert.equal(await browser.evaluate(`document.querySelector('.pc-astro-container').textContent`), original.text);
  assert.equal(await browser.evaluate(`window.__localeChart()`), original.chart);
  checks.push({ name: 'desktop source restore', exactTextRestored: true, chartSha256: hash(original.chart) });

  await browser.resize(390, 844);
  await browser.evaluate(`(() => { const button = [...document.querySelectorAll('button')].find(node => node.getAttribute('aria-label') === '更多' || node.textContent.trim() === '更多'); if(!button) throw Error('Mobile more entry missing'); button.click(); return true; })()`);
  await browser.waitFor(`!!document.querySelector('[role="radiogroup"] [role="radio"]')`);
  await clickRadio('繁體');
  await browser.waitFor(`document.documentElement.dataset.horosaScript === 'hant'`);
  assert.equal(await browser.evaluate(`window.__localeChart()`), original.chart);
  await browser.screenshot(new URL('mobile-hant.png', directory).pathname.replace(/^\/(\w:)/, '$1'));
  await clickRadio('简体');
  await browser.waitFor(`document.documentElement.dataset.horosaScript === 'hans'`);
  assert.equal(await browser.evaluate(`window.__localeChart()`), original.chart);
  assert.equal(await browser.evaluate(`document.querySelector('.pc-astro-container').textContent`), original.text);
  checks.push({ name: 'mobile more-sheet round trip', width: 390, exactTextRestored: true, chartUnchanged: true });

  const errors = browser.events.filter(event => event.method === 'Runtime.exceptionThrown').map(event => event.params.exceptionDetails.exception?.description || event.params.exceptionDetails.text);
  assert.deepEqual(errors, []);
  const report = { checkedAt: new Date().toISOString(), passed: true, checks, runtimeExceptions: errors };
  await mkdir(directory, { recursive: true });
  await writeFile(new URL('browser-report.json', directory), JSON.stringify(report, null, 2) + '\n');
  console.log(JSON.stringify(report, null, 2));
} catch (error) {
  console.error(await browser.evaluate(`({text:document.body.innerText.slice(0,2000),mode:document.documentElement.dataset.horosaScript})`).catch(String));
  console.error(browser.events.filter(event => event.method === 'Runtime.exceptionThrown').map(event => event.params.exceptionDetails.exception?.description || event.params.exceptionDetails.text));
  throw error;
} finally { await browser.close(); }
