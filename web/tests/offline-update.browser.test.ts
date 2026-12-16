import { execFile } from "node:child_process";
import { existsSync, mkdtempSync, realpathSync, rmSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join, resolve, sep } from "node:path";
import { promisify } from "node:util";
import { expect, it } from "vitest";
import { shellWorkerSource } from "../src/offline";
import { WEB_RELEASE_QUERY, webReleaseStamp } from "../src/platform/webRelease";

const browser = [process.env.CHROME_HEADLESS_SHELL, "C:/Program Files/Google/Chrome/Application/chrome.exe", "/usr/bin/chromium-headless-shell"]
  .find((path): path is string => !!path && existsSync(path));
const execFileAsync = promisify(execFile);

function appPage(version: string) {
  return `<!doctype html><meta charset="utf-8">${webReleaseStamp(version)}<script type="module">
    const version = ${JSON.stringify(version)};
    window.addEventListener('message', async event => {
      if (event.data?.type !== 'load') return;
      try {
        const module = await import('/app/assets/' + version + '-' + event.data.slot + '.js');
        parent.postMessage({type: 'loaded', slot: event.data.slot, value: module.default}, '*');
      } catch (error) {
        parent.postMessage({type: 'loaded', slot: event.data.slot, error: String(error)}, '*');
      }
    });
    await navigator.serviceWorker.register('./sw.js', {scope: '/app/'});
    await navigator.serviceWorker.ready;
    if (!navigator.serviceWorker.controller) location.reload();
    else parent.postMessage({type: 'ready', version}, '*');
  </script>`;
}
const driver = `<!doctype html><meta charset="utf-8"><output id="result"></output><script>
  const result = document.querySelector('#result');
  function finish(report) { result.textContent = JSON.stringify(report); fetch('/test/done'); }
  const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
  async function until(predicate, label) {
    for (let i = 0; i < 200; i++) { if (predicate()) return; await sleep(50); }
    throw Error('Timed out: ' + label);
  }
  function message(frame, type, slot) {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => { window.removeEventListener('message', receive); reject(Error('Timed out: ' + type)); }, 10000);
      function receive(event) {
        if (event.source !== frame.contentWindow || event.data?.type !== type || (slot && event.data.slot !== slot)) return;
        clearTimeout(timer); window.removeEventListener('message', receive); resolve(event.data);
      }
      window.addEventListener('message', receive);
    });
  }
  async function openPage(path = '/app/index.html') {
    const frame = document.createElement('iframe');
    const ready = message(frame, 'ready');
    frame.src = path; document.body.appendChild(frame);
    return {frame, ready: await ready};
  }
  async function load(page, slot) {
    const response = message(page.frame, 'loaded', slot);
    page.frame.contentWindow.postMessage({type: 'load', slot}, '*');
    return await response;
  }
  (async () => {
    const report = {};
    await caches.open('xuanyu-shell-%2Fother%2F-keep');
    const first = await openPage();
    const reg = await navigator.serviceWorker.getRegistration('/app/');
    if (!reg?.active) throw Error('First installation was not active');
    const oldWorker = reg.active;
    report.first = first.ready.version;
    await fetch('/test/offline');
    report.firstOffline = await load(first, 'ready');
    await fetch('/test/deploy');
    await reg.update();
    await until(() => reg.waiting || reg.active !== oldWorker, 'update installed');
    await sleep(100);
    report.waiting = !!reg.waiting;
    report.oldStillActive = reg.active === oldWorker;
    if (!report.waiting || !report.oldStillActive) {
      report.oldAfterUpdate = await load(first, 'lazy');
      finish(report); return;
    }
    const explicit = await openPage('/app/index.html?${WEB_RELEASE_QUERY}=new#history');
    report.explicitVersion = explicit.ready.version;
    report.explicitChunks = await load(explicit, 'lazy');
    explicit.frame.remove();
    await fetch('/test/offline');
    report.oldAfterUpdate = await load(first, 'lazy');
    const second = await openPage();
    report.second = second.ready.version;
    report.secondOffline = await load(second, 'lazy');
    first.frame.remove();
    await sleep(100);
    report.waitingForSecondPage = !!reg.waiting && reg.active === oldWorker;
    second.frame.remove();
    await until(() => reg.active !== oldWorker && reg.active?.state === 'activated', 'new activation');
    const third = await openPage();
    report.third = third.ready.version;
    report.newOffline = await load(third, 'lazy');
    const explicitOffline = await openPage('/app/index.html?${WEB_RELEASE_QUERY}=new#history');
    report.explicitOffline = explicitOffline.ready.version;
    explicitOffline.frame.remove();
    report.cacheNames = await caches.keys();
    third.frame.remove();
    finish(report);
  })().catch(error => { finish({error: String(error), stack: error.stack}); });
</script>`;

it.skipIf(!browser)("keeps old lazy chunks until all old pages leave, then serves the new offline shell", async () => {
  let version = "old", offline = false;
  let driverResponse: import("node:http").ServerResponse | undefined;
  const server = createServer((req, res) => {
    const url = new URL(req.url || "/", "http://127.0.0.1");
    const path = url.pathname;
    res.setHeader("Cache-Control", "no-store");
    if (path === "/test/done") { driverResponse?.end(); res.end("ok"); return; }
    if (path === "/test/offline") { offline = true; res.end("ok"); return; }
    if (path === "/test/deploy") { version = "new"; offline = false; res.end("ok"); return; }
    if (path === "/driver") {
      res.setHeader("Content-Type", "text/html; charset=utf-8");
      driverResponse = res; res.write(driver); return;
    }
    if (path === "/app/" || path === "/app/index.html") {
      if (offline && url.searchParams.has(WEB_RELEASE_QUERY)) { res.statusCode = 503; res.end("offline"); return; }
      res.setHeader("Content-Type", "text/html; charset=utf-8"); res.end(appPage(version)); return;
    }
    if (path === "/app/sw.js") {
      res.setHeader("Content-Type", "application/javascript");
      res.end(shellWorkerSource(version, ["index.html", `assets/${version}-ready.js`, `assets/${version}-lazy.js`], [], true)); return;
    }
    if (path.startsWith("/app/assets/")) {
      if (offline || !path.includes(`/${version}-`)) { res.statusCode = 503; res.end("unavailable"); return; }
      res.setHeader("Content-Type", "application/javascript"); res.end(`export default ${JSON.stringify(version)};`); return;
    }
    res.statusCode = 404; res.end();
  });
  await new Promise<void>((resolveListen) => server.listen(0, "127.0.0.1", resolveListen));
  const address = server.address();
  if (!address || typeof address === "string") throw Error("No test port");
  const profile = mkdtempSync(join(tmpdir(), "xuanyu-offline-update-"));
  try {
    const { stdout } = await execFileAsync(browser!, ["--headless", "--no-first-run", "--no-default-browser-check", "--disable-background-networking", `--user-data-dir=${profile}`, "--dump-dom", `http://127.0.0.1:${address.port}/driver`], { timeout: 60000, maxBuffer: 2_000_000 });
    const encoded = stdout.match(/<output id="result">([^<]+)<\/output>/)?.[1];
    if (!encoded) throw Error("Browser fixture did not finish: " + stdout.slice(-1000));
    const report = JSON.parse(encoded.replaceAll("&quot;", '"').replaceAll("&amp;", "&"));
    expect(report.error, report.stack).toBeUndefined();
    expect(report.first).toBe("old");
    expect(report.firstOffline.value).toBe("old");
    expect(report.waiting).toBe(true);
    expect(report.oldStillActive).toBe(true);
    expect(report.explicitVersion).toBe("new");
    expect(report.explicitChunks.value).toBe("new");
    expect(report.oldAfterUpdate.value).toBe("old");
    expect(report.second).toBe("old");
    expect(report.secondOffline.value).toBe("old");
    expect(report.waitingForSecondPage).toBe(true);
    expect(report.third).toBe("new");
    expect(report.newOffline.value).toBe("new");
    expect(report.explicitOffline).toBe("new");
    expect(report.cacheNames).toContain("xuanyu-shell-%2Fapp%2F-new");
    expect(report.cacheNames).not.toContain("xuanyu-shell-%2Fapp%2F-old");
    expect(report.cacheNames).toContain("xuanyu-shell-%2Fother%2F-keep");
  } finally {
    await new Promise<void>((resolveClose, reject) => server.close(error => error ? reject(error) : resolveClose()));
    const base = resolve(realpathSync(tmpdir())), actual = resolve(realpathSync(profile));
    if (actual.startsWith(base + sep) && actual.slice(base.length + 1).startsWith("xuanyu-offline-update-")) rmSync(actual, {recursive: true, force: true});
  }
}, 90000);
