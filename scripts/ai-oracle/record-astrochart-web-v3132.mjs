// Read the reference web build's own mount context in an isolated browser.
// Only a synthetic chart is created in the ephemeral browser context.
import { createRequire } from 'node:module';
import { writeFile } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';

const corePath = process.env.HOROSA_PLAYWRIGHT_CORE || 'C:/AI_Programs/football_match/football_match_server/node_modules/playwright-core';
const chromePath = process.env.HOROSA_CHROMIUM || 'C:/Users/mi/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe';
const { chromium } = createRequire(import.meta.url)(corePath);
const origin = 'http://127.0.0.1:8004';
const build = await (await fetch(`${origin}/build-info.json`)).json();
const requests = [];
const browser = await chromium.launch({ executablePath: chromePath, headless: true });
try {
  const context = await browser.newContext({ locale: 'zh-CN', timezoneId: 'Asia/Shanghai' });
  // Do not send unrelated requests while loading the reference UI.
  await context.route('**/*', route => {
    const url = new URL(route.request().url());
    return url.hostname === '127.0.0.1' || url.hostname === 'localhost' ? route.continue() : route.abort();
  });
  await context.addInitScript(() => localStorage.setItem('horosa.debug.mountAudit', '1'));
  const page = await context.newPage();
  page.on('response', response => {
    const url = response.url();
    if (/\/(?:chart|astroextra\/analysis)(?:\?|$)/.test(url)) {
      requests.push({ url, status: response.status() });
    }
  });
  await page.goto(`${origin}/?srv=http://127.0.0.1:9999`, { waitUntil: 'domcontentloaded', timeout: 45000 });
  await page.waitForFunction(() => Boolean(window.__horosaMountAudit), null, { timeout: 45000 });
  const payload = await page.evaluate(async () => {
    const api = window.__horosaMountAudit;
    const saved = api.upsertChart({ name: '合成复核盘', birth: '1990-05-18 16:30:00', zone: '+08:00',
      lat: '39n54', lon: '116e24', gpsLat: 39.9, gpsLon: 116.4, gender: 1, hsys: 1, zodiacal: 0,
      after23NewDay: 1, lateZiHourUseNextDay: 1 });
    const source = api.sources().find(item => item.id === saved.cid);
    if (!source) throw Error(`Synthetic source not available: ${saved.cid}`);
    const result = await api.sourceContext(source.id);
    const techniques = await api.context(source.id, ['astrochart']);
    return { source: source.record, result, techniques };
  });
  if (!payload.result?.content?.includes('[起盘信息]') || !payload.result.content.includes('[古典格局]')) {
    throw Error(`Incomplete reference content: ${JSON.stringify({ meta: payload.result?.meta, requests })}`);
  }
  await writeFile('web/tests/fixtures/ai-astrochart-web-v3132-oracle.json.gz', gzipSync(JSON.stringify({
    source: '8004 reference web mount sourceContext in an isolated Chromium context', build, requests, ...payload,
  })));
  console.log(JSON.stringify({ build, requests, source: payload.source, contentLength: payload.result.content.length,
    techniqueLength: payload.techniques?.content?.length, techniqueMatchesSource: payload.techniques?.content === payload.result.content,
    headings: payload.techniques?.content?.split('\n').filter(line => /^\[.+\]$/.test(line)) }));
  await context.close();
} finally {
  await browser.close();
}
