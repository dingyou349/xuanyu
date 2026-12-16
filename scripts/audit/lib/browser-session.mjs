import { spawn } from 'node:child_process';
import { lstat, mkdir, mkdtemp, readFile, realpath, rm, writeFile } from 'node:fs/promises';
import { setTimeout as delay } from 'node:timers/promises';
import os from 'node:os';
import path from 'node:path';

export const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
const transient = error => /context.*destroyed|Inspected target navigated|Cannot find context|Execution context/i.test(String(error));

/** A separate profile and an OS-assigned CDP port keep simultaneous audits isolated. */
export class BrowserSession {
  pending = new Map();
  events = [];
  nextId = 1;
  #profile;
  #browserClosed;
  #closing;
  get profile() { return this.#profile; }

  async open(options = {}) {
    this.#profile = await mkdtemp(path.join(await realpath(os.tmpdir()), 'xuanyu-release-'));
    try {
      return await this.#start(options);
    } catch (error) {
      try { await this.close(); }
      catch (cleanupError) { throw new AggregateError([error, cleanupError], 'Browser startup and cleanup failed'); }
      throw error;
    }
  }

  async #start({ width = 1440, height = 1000 }) {
    this.process = spawn(process.env.XUANYU_CHROME || 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', [
      '--headless=new', '--no-first-run', '--no-default-browser-check', '--disable-background-networking',
      '--disable-extensions', '--disable-sync', '--mute-audio', '--remote-debugging-port=0',
      `--user-data-dir=${this.profile}`, `--window-size=${width},${height}`, 'about:blank',
    ], { stdio: 'ignore', windowsHide: true });
    let launchError;
    this.process.on('error', error => { launchError = error; });
    this.#browserClosed = new Promise(resolve => this.process.once('close', () => resolve(true)));
    const deadline = Date.now() + 20000;
    while (Date.now() < deadline) {
      if (launchError) throw launchError;
      try {
        const port = (await readFile(path.join(this.profile, 'DevToolsActivePort'), 'utf8')).split('\n')[0].trim();
        const targets = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
        const target = targets.find(item => item.type === 'page');
        if (target) {
          this.ws = new WebSocket(target.webSocketDebuggerUrl);
          break;
        }
      } catch { /* Chromium has not written its endpoint yet. */ }
      await pause(100);
    }
    if (!this.ws) throw Error('Browser startup timed out');
    await new Promise((resolve, reject) => {
      this.ws.addEventListener('open', resolve, { once: true });
      this.ws.addEventListener('error', reject, { once: true });
    });
    this.ws.addEventListener('message', event => {
      const message = JSON.parse(event.data);
      const pending = this.pending.get(message.id);
      if (pending) {
        clearTimeout(pending.timer);
        this.pending.delete(message.id);
        message.error ? pending.reject(Error(message.error.message)) : pending.resolve(message.result);
      } else if (message.method) this.events.push(message);
    });
    this.ws.addEventListener('close', () => {
      for (const pending of this.pending.values()) {
        clearTimeout(pending.timer);
        pending.reject(Error('Browser connection closed'));
      }
      this.pending.clear();
    });
    for (const domain of ['Page', 'Runtime', 'Network', 'Log']) await this.send(`${domain}.enable`);
    await this.send('Network.setBypassServiceWorker', { bypass: true });
    await this.resize(width, height);
    return this;
  }
  send(method, params = {}, timeout = 30000) {
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => { this.pending.delete(id); reject(Error(`${method} timed out`)); }, timeout);
      this.pending.set(id, { resolve, reject, timer });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
  async evaluate(expression) {
    const result = await this.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true, userGesture: true });
    if (result.exceptionDetails) throw Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text);
    return result.result.value;
  }
  async waitFor(expression, { timeout = 45000, label = 'page condition' } = {}) {
    const deadline = Date.now() + timeout;
    while (Date.now() < deadline) {
      try {
        const result = await this.evaluate(expression);
        if (result) return result;
      } catch (error) { if (!transient(error)) throw error; }
      await pause(200);
    }
    throw Error(`Timed out waiting for ${label}`);
  }
  async navigate(url, ready = 'document.body && document.body.innerText.trim().length > 40') {
    const response = await this.send('Page.navigate', { url });
    if (response.errorText) throw Error(response.errorText);
    await this.waitFor(`document.readyState !== 'loading' && (${ready})`, { label: url });
  }
  async resize(width, height = 900) {
    await this.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: width < 768, screenWidth: width, screenHeight: height });
    await this.send('Emulation.setTouchEmulationEnabled', { enabled: width < 768, maxTouchPoints: 5 });
    await pause(150);
  }
  async settleNetwork(timeout = 15000) {
    const deadline = Date.now() + timeout;
    let previous = -1, quietSince = Date.now();
    while (Date.now() < deadline) {
      const requests = this.events.filter(event => event.method === 'Network.requestWillBeSent' && ['Fetch', 'XHR'].includes(event.params.type));
      if (requests.length !== previous) { previous = requests.length; quietSince = Date.now(); }
      const completed = new Set(this.events.filter(event => ['Network.loadingFinished', 'Network.loadingFailed'].includes(event.method)).map(event => event.params.requestId));
      if (requests.every(event => completed.has(event.params.requestId)) && Date.now() - quietSince >= 700) return;
      await pause(150);
    }
  }
  async screenshot(filename) {
    await mkdir(path.dirname(filename), { recursive: true });
    const shot = await this.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
    await writeFile(filename, Buffer.from(shot.data, 'base64'));
  }
  close() {
    this.#closing ??= this.#close().finally(() => { this.#closing = undefined; });
    return this.#closing;
  }
  async #close() {
    if (this.ws?.readyState === WebSocket.OPEN) await this.send('Browser.close', {}, 2500).catch(() => {});
    this.ws?.close();

    if (this.#browserClosed && !await Promise.race([this.#browserClosed, delay(5000, false, { ref: false })])) {
      this.process.kill();
      if (!await Promise.race([this.#browserClosed, delay(15000, false, { ref: false })])) {
        throw Error(`Browser did not exit. Temporary profile: ${this.#profile}`);
      }
    }

    if (!this.#profile) return;
    try {
      const actual = await realpath(this.#profile);
      if (actual !== this.#profile || !(await lstat(this.#profile)).isDirectory()) {
        throw Error(`Unexpected browser profile path: ${actual}`);
      }
      await rm(actual, { recursive: true, force: true, maxRetries: 8, retryDelay: 100 });
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
    }
    this.#profile = undefined;
    this.#browserClosed = undefined;
    this.ws = undefined;
  }
}
