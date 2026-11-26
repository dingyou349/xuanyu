// Capture a synthetic chart's actual reference web mount texts in an ephemeral
// headless browser. This never attaches to the user's browser/profile.
import { createRequire } from 'node:module';
import { writeFile } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';

const require = createRequire(import.meta.url);
const corePath = process.env.HOROSA_PLAYWRIGHT_CORE || 'C:/AI_Programs/football_match/football_match_server/node_modules/playwright-core';
const chromePath = process.env.HOROSA_CHROMIUM || 'C:/Users/mi/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe';
const { chromium } = require(corePath);
const origin = 'http://127.0.0.1:8004';
const frozenNow = '2026-11-10T04:00:00.000Z';
const build = await (await fetch(`${origin}/build-info.json`)).json();
const requests = [];
const browser = await chromium.launch({ executablePath: chromePath, headless: true });
try {
  const context = await browser.newContext({ locale: 'zh-CN', timezoneId: 'Asia/Shanghai' });
  await context.route('**/*', route => {
    const host = new URL(route.request().url()).hostname;
    return host === '127.0.0.1' || host === 'localhost' ? route.continue() : route.abort();
  });
  await context.addInitScript(({ frozenNow }) => {
    localStorage.setItem('horosa.debug.mountAudit', '1');
    const OriginalDate = Date, fixed = OriginalDate.parse(frozenNow);
    class FrozenDate extends OriginalDate {
      constructor(...args) { super(...(args.length ? args : [fixed])); }
      static now() { return fixed; }
    }
    window.Date = FrozenDate;
  }, { frozenNow });
  const page = await context.newPage();
  let active = '';
  page.on('response', response => {
    const url = response.url();
    if (/\/(?:chart|predict\/[^/?]+|astroextra\/[^/?]+)(?:\?|$)/.test(url)) {
      const request = response.request();
      let params = null;
      try { params = request.postDataJSON(); } catch { /* GET or non-JSON */ }
      requests.push({ key: active, url, status: response.status(), params });
    }
  });
  await page.goto(`${origin}/?srv=http://127.0.0.1:9999`, { waitUntil: 'domcontentloaded', timeout: 45000 });
  await page.waitForFunction(() => Boolean(window.__horosaMountAudit), null, { timeout: 45000 });
  const source = await page.evaluate(() => {
    const api = window.__horosaMountAudit;
    const saved = api.upsertChart({ name: '合成复核盘', birth: '1990-05-18 16:30:00', zone: '+08:00',
      lat: '39.9', lon: '116.4', gpsLat: 39.9, gpsLon: 116.4, gender: 1, hsys: 1, zodiacal: 0,
      after23NewDay: 1, lateZiHourUseNextDay: 1 });
    const record = api.sources().find(item => item.id === saved.cid);
    if (!record) throw Error('Synthetic source not available');
    return { id: record.id, record: record.record };
  });
  const expected = {};
  for (const key of ['primarydirchart', 'extrareturns', 'yearsystem129', 'jaynesprog']) {
    active = key;
    const result = await page.evaluate(async ({ id, key }) => window.__horosaMountAudit.context(id, [key]), { id: source.id, key });
    expected[key] = result;
    console.log(JSON.stringify({ key, available: result?.available, status: result?.status,
      length: result?.content?.length || 0, title: result?.title }));
  }
  await writeFile('web/tests/fixtures/ai-four-timing-web-v3132-oracle.json.gz', gzipSync(JSON.stringify({
    source: '8004 reference web mount context, isolated synthetic browser', build, frozenNow,
    chart: source.record, requests, expected,
  })), { flag: 'wx' });
  await context.close();
} finally { await browser.close(); }
