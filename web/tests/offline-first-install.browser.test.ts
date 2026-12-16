import { execFile } from "node:child_process";
import { existsSync, mkdtempSync, realpathSync, rmSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join, resolve, sep } from "node:path";
import { promisify } from "node:util";
import { expect, it } from "vitest";
import { shellWorkerSource } from "../src/offline";

const browser = [process.env.CHROME_HEADLESS_SHELL, "C:/Program Files/Google/Chrome/Application/chrome.exe", "/usr/bin/chromium-headless-shell"]
  .find((path): path is string => !!path && existsSync(path));
const execFileAsync = promisify(execFile);

function page(version: string) {
  return `<!doctype html><meta charset="utf-8"><link rel="stylesheet" href="./assets/${version}.css"><script type="module" src="./assets/current-entry.js"></script>`;
}

function entry() {
  return `const version = location.pathname.endsWith('/stale.html') ? 'stale' : 'current';
    const resources = [...document.querySelectorAll('script[type="module"][src]')].map(node => node.src)
      .concat([...document.querySelectorAll('link[rel~="stylesheet"][href], link[rel~="modulepreload"][href]')].map(node => node.href));
    let registration;
    function identify(target = registration?.active) {
      target?.postMessage({type: 'xuanyu-shell-client', resources});
    }
    navigator.serviceWorker.addEventListener('message', event => {
      if (event.data?.type === 'xuanyu-shell-identify') identify(event.source);
    });
    navigator.serviceWorker.addEventListener('controllerchange', () => parent.postMessage({type:'controlled', version}, '*'));
    window.addEventListener('message', async event => {
      if (event.data === 'identify') identify();
      if (event.data === 'load') {
        try { const chunk = await import('./current-lazy.js'); parent.postMessage({type:'loaded', value:chunk.default}, '*'); }
        catch (error) { parent.postMessage({type:'loaded', error:String(error)}, '*'); }
      }
    });
    if (version === 'current') {
      await navigator.serviceWorker.register('./sw.js', {scope:'/app/'});
      registration = await navigator.serviceWorker.ready;
      identify();
    }
    parent.postMessage({type:'ready', version, controlled:!!navigator.serviceWorker.controller}, '*');`;
}

const driver = `<!doctype html><output id="result"></output><script>
  const output = document.querySelector('#result');
  const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
  function finish(value) { output.textContent = JSON.stringify(value); fetch('/test/done'); }
  function wait(frame, type) {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => { window.removeEventListener('message', receive); reject(Error('Timed out: ' + type)); }, 10000);
      function receive(event) { if (event.source !== frame.contentWindow || event.data?.type !== type) return;
        clearTimeout(timer); window.removeEventListener('message', receive); resolve(event.data); }
      window.addEventListener('message', receive);
    });
  }
  async function open(path) {
    const frame = document.createElement('iframe'), ready = wait(frame, 'ready');
    frame.src = path; document.body.appendChild(frame);
    return {frame, ready: await ready};
  }
  (async () => {
    const stale = await open('/app/stale.html').catch(error => { throw Error('stale: ' + error); });
    const current = await open('/app/index.html').catch(error => { throw Error('current: ' + error); });
    await sleep(400);
    const reg = await navigator.serviceWorker.getRegistration('/app/');
    const report = {staleInitiallyControlled:stale.ready.controlled, currentInitiallyControlled:current.ready.controlled,
      staleAfterInstall:!!stale.frame.contentWindow.navigator.serviceWorker.controller,
      currentAfterInstall:!!current.frame.contentWindow.navigator.serviceWorker.controller};
    if (report.staleAfterInstall || report.currentAfterInstall) { finish(report); return; }
    stale.frame.remove();
    const controlled = wait(current.frame, 'controlled');
    current.frame.contentWindow.postMessage('identify', '*');
    await controlled;
    report.currentControlled = !!current.frame.contentWindow.navigator.serviceWorker.controller;
    await fetch('/test/offline');
    const loaded = wait(current.frame, 'loaded');
    current.frame.contentWindow.postMessage('load', '*');
    report.offline = await loaded;
    current.frame.remove(); finish(report);
  })().catch(error => finish({error:String(error), stack:error.stack}));
</script>`;

it.skipIf(!browser)("claims a matching first-install page only after an older uncontrolled page leaves", async () => {
  let offline = false;
  const requests: string[] = [];
  let driverResponse: import("node:http").ServerResponse | undefined;
  const server = createServer((req, res) => {
    const path = new URL(req.url || "/", "http://127.0.0.1").pathname;
    requests.push(path);
    res.setHeader("Cache-Control", "no-store");
    if (path === "/test/done") { driverResponse?.end(); res.end("ok"); return; }
    if (path === "/test/offline") { offline = true; res.end("ok"); return; }
    if (path === "/driver") { res.setHeader("Content-Type", "text/html"); driverResponse = res; res.write(driver); return; }
    if (path === "/app/index.html" || path === "/app/stale.html") {
      res.setHeader("Content-Type", "text/html"); res.end(page(path.includes("stale") ? "stale" : "current")); return;
    }
    if (path === "/app/sw.js") {
      res.setHeader("Content-Type", "application/javascript");
      res.end(shellWorkerSource("current", ["index.html", "assets/current-entry.js", "assets/current.css", "assets/current-lazy.js"])); return;
    }
    if (path.endsWith("-entry.js")) {
      res.setHeader("Content-Type", "application/javascript"); res.end(entry()); return;
    }
    if (path.endsWith(".css")) {
      res.setHeader("Content-Type", "text/css"); res.end("body { color: black; }"); return;
    }
    if (path.endsWith("-lazy.js")) {
      if (offline) { res.statusCode = 503; res.end("unavailable"); return; }
      res.setHeader("Content-Type", "application/javascript"); res.end("export default 'current';"); return;
    }
    res.statusCode = 404; res.end();
  });
  await new Promise<void>(resolveListen => server.listen(0, "127.0.0.1", resolveListen));
  const address = server.address();
  if (!address || typeof address === "string") throw Error("No test port");
  const profile = mkdtempSync(join(tmpdir(), "xuanyu-first-install-"));
  try {
    const {stdout} = await execFileAsync(browser!, ["--headless", "--no-first-run", "--no-default-browser-check", "--disable-background-networking", `--user-data-dir=${profile}`, "--dump-dom", `http://127.0.0.1:${address.port}/driver`], {timeout:60000, maxBuffer:2_000_000});
    const encoded = stdout.match(/<output id="result">([^<]+)<\/output>/)?.[1];
    if (!encoded) throw Error("Browser fixture did not finish: " + stdout.slice(-1000));
    const report = JSON.parse(encoded.replaceAll("&quot;", '"').replaceAll("&amp;", "&"));
    expect(report.error, `${report.stack}\nrequests: ${requests.join(", ")}`).toBeUndefined();
    expect(report.staleInitiallyControlled).toBe(false);
    expect(report.currentInitiallyControlled).toBe(false);
    expect(report.staleAfterInstall).toBe(false);
    expect(report.currentAfterInstall).toBe(false);
    expect(report.currentControlled).toBe(true);
    expect(report.offline.value).toBe("current");
  } finally {
    await new Promise<void>((done, reject) => server.close(error => error ? reject(error) : done()));
    const base = resolve(realpathSync(tmpdir())), actual = resolve(realpathSync(profile));
    if (actual.startsWith(base + sep) && actual.slice(base.length + 1).startsWith("xuanyu-first-install-")) rmSync(actual, {recursive:true, force:true});
  }
}, 90000);
