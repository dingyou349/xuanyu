// Inspect the running reference web build using only an ephemeral synthetic chart.
import { createRequire } from 'node:module';
import { readFile, writeFile } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';

const corePath = process.env.HOROSA_PLAYWRIGHT_CORE || 'C:/AI_Programs/football_match/football_match_server/node_modules/playwright-core';
const chromePath = process.env.HOROSA_CHROMIUM || 'C:/Users/mi/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe';
const { chromium } = createRequire(import.meta.url)(corePath);
const origin = 'http://127.0.0.1:8004';
const technique = process.argv[2] || 'bazi';
if (!['bazi', 'ziwei', 'indiachart'].includes(technique)) throw Error(`Unsupported technique: ${technique}`);
const browser = await chromium.launch({ executablePath: chromePath, headless: true });
try {
  const context = await browser.newContext({ locale: 'zh-CN', timezoneId: 'Asia/Shanghai' });
  await context.route('**/*', route => {
    const url = new URL(route.request().url());
    return url.hostname === '127.0.0.1' || url.hostname === 'localhost' ? route.continue() : route.abort();
  });
  await context.addInitScript(() => localStorage.setItem('horosa.debug.mountAudit', '1'));
  const page = await context.newPage();
  const requests = [];
  page.on('response', response => {
    if (technique !== 'indiachart' || !/\/india|\/chart/.test(response.url())) return;
    requests.push({ url: response.url(), method: response.request().method(), status: response.status() });
  });
  await page.goto(`${origin}/?srv=http://127.0.0.1:9999`, { waitUntil: 'domcontentloaded', timeout: 45000 });
  await page.waitForFunction(() => Boolean(window.__horosaMountAudit), null, { timeout: 45000 });
  const result = await page.evaluate(async (key) => {
    const api = window.__horosaMountAudit;
    const saved = api.upsertChart({ name: '合成复核盘', birth: '1990-05-18 16:30:00', zone: '+08:00',
      lat: '39n54', lon: '116e24', gpsLat: 39.9, gpsLon: 116.4, gender: 1, hsys: 1, zodiacal: 0,
      after23NewDay: 1, lateZiHourUseNextDay: 1 });
    return api.context(saved.cid, [key]);
  }, technique);
  const content = result?.content || '';
  if (!content || !result.available) throw Error(`No reference content for ${technique}: ${JSON.stringify(result)}`);
  let expected = '';
  let firstDifference = -1;
  if (technique !== 'indiachart') {
    const sourceFixture = JSON.parse(await readFile(`web/tests/fixtures/ai-${technique}-samechart-reference.json`, 'utf8'));
    expected = sourceFixture.cases[0].expected;
    firstDifference = 0;
    while (firstDifference < Math.min(content.length, expected.length) && content[firstDifference] === expected[firstDifference]) firstDifference++;
    if (firstDifference === content.length && firstDifference === expected.length) firstDifference = -1;
  }
  await writeFile(`web/tests/fixtures/ai-${technique}-web-v3132-oracle.json.gz`, gzipSync(JSON.stringify({
    source: '8004 reference web mount context in an isolated Chromium context',
    build: await (await fetch(`${origin}/build-info.json`)).json(),
    requests, result,
  })));
  console.log(JSON.stringify({ technique, contentLength: content.length, resultKeys: Object.keys(result || {}),
    requests: requests.map(({ url, method, status }) => ({ url, method, status })),
    relevantLines: content.split('\n').filter(line => /节气修正|爱欲点/.test(line)),
    sourceFixtureLength: expected.length, firstDifference,
    webDifference: firstDifference < 0 ? null : content.slice(Math.max(0, firstDifference - 100), firstDifference + 400),
    sourceDifference: firstDifference < 0 ? null : expected.slice(Math.max(0, firstDifference - 100), firstDifference + 400) }));
  await context.close();
} finally {
  await browser.close();
}
