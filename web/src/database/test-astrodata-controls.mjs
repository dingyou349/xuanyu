// Exercise the actual offline HTML and bundled controls against the shipped SQLite database.
// No listener or network service is created.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { gunzipSync } from "node:zlib";
import { JSDOM } from "jsdom";

const here = path.dirname(fileURLToPath(import.meta.url));
const asset = path.resolve(here, "../../public/astrodata");
const database = gunzipSync(await readFile(path.join(asset, "astrodata-aa.sqlite.gz")));
const vocabulary = JSON.parse(await readFile(path.join(asset, "astrodata-zh-vocab.json"), "utf8"));
const html = await readFile(path.join(asset, "index.html"), "utf8");
const bundle = await readFile(path.join(asset, "controls.js"), "utf8");
const [themeBootstrap, inline] = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(match => match[1]);
assert.ok(themeBootstrap && inline, "database and theme scripts must be present");
const dom = new JSDOM(html, { url: "https://example.test/astrodata/index.html?theme=moonlit", runScripts: "outside-only", pretendToBeVisual: true });
const win = dom.window;
const doc = win.document;
win.eval(await readFile(path.join(asset, "vendor/sql-wasm.js"), "utf8"));
const sql = await win.initSqlJs({ wasmBinary: await readFile(path.join(asset, "vendor/sql-wasm.wasm")) });
const messages = [];
const parent = { postMessage: (message) => messages.push(message) };
Object.defineProperty(win, "parent", { value: parent });
win.initSqlJs = async () => sql;
win.fetch = async (name) => name === "astrodata-zh-vocab.json"
  ? { ok: true, json: async () => vocabulary }
  : { ok: true, arrayBuffer: async () => database.buffer.slice(database.byteOffset, database.byteOffset + database.byteLength) };
win.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} });
win.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
win.PointerEvent = win.MouseEvent;
win.HTMLElement.prototype.scrollIntoView = function () {};
win.HTMLElement.prototype.getClientRects = function () { return [{ x: 0, y: 0, width: 100, height: 30, top: 0, left: 0, bottom: 30, right: 100 }]; };

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
async function waitFor(predicate, description, timeout = 15000) {
  const until = Date.now() + timeout;
  while (Date.now() < until) { if (predicate()) return; await sleep(30); }
  throw new Error(`Timed out waiting for ${description}`);
}
function click(element, description) { assert.ok(element, description); element.click(); }
function selectOption(element, description) {
  assert.ok(element, description);
  element.dispatchEvent(new win.MouseEvent("pointerdown", { bubbles: true, button: 0, buttons: 1 }));
  element.dispatchEvent(new win.MouseEvent("mousedown", { bubbles: true, button: 0, buttons: 1 }));
  element.dispatchEvent(new win.MouseEvent("pointerup", { bubbles: true, button: 0 }));
  element.dispatchEvent(new win.MouseEvent("mouseup", { bubbles: true, button: 0 }));
  element.dispatchEvent(new win.MouseEvent("click", { bubbles: true, button: 0, detail: 1 }));
}
function textInput(element, value) {
  Object.getOwnPropertyDescriptor(win.HTMLInputElement.prototype, "value").set.call(element, value);
  element.dispatchEvent(new win.Event("input", { bubbles: true }));
}

try {
  win.eval(themeBootstrap);
  win.eval(bundle);
  win.eval(inline);
  await waitFor(() => doc.querySelector("#results .card__open"), "offline records");
  assert.equal(doc.getElementById("q").dataset.solidGlass, "field", "search uses the shared field material");
  assert.equal(doc.getElementById("reset").dataset.solidGlass, "button", "reset uses the shared button skin");
  assert.ok(doc.querySelector('#results [data-slot="card"][data-solid-glass="card"]'), "results render the shared card");
  assert.ok(doc.querySelector('#pagerTop [data-slot="button"][data-solid-glass="button"]'), "pager uses the shared buttons");
  assert.match(doc.getElementById("meta").textContent, /59,199/);
  assert.equal(doc.documentElement.dataset.theme, "paper");
  assert.equal(doc.getElementById("theme-control").hidden, true);
  const setTheme = (theme, paperTone) => win.dispatchEvent(new win.MessageEvent("message", {
    source: parent, data: { type: "astrodata:setTheme", theme, paperTone },
  }));
  setTheme("moonlit", "snow");
  assert.equal(doc.documentElement.dataset.horosaTone, "snow");
  setTheme("obsidian");
  assert.equal(doc.documentElement.dataset.theme, "ink");
  assert.equal(doc.documentElement.dataset.horosaTone, undefined);
  setTheme("moonlit", "xuan");

  click(doc.querySelector("#pagerTop button:last-child"), "next page");
  await waitFor(() => doc.querySelector("#pagerTop .pgind")?.textContent.includes("2 /"), "page change");
  click(doc.querySelector("#pagerTop button:first-child"), "previous page");
  await waitFor(() => doc.querySelector("#pagerTop .pgind")?.textContent.includes("1 /"), "page reset");

  const advanced = doc.getElementById("advanced-filters");
  assert.ok(advanced?.open, "desktop starts with the full filter panel available");
  textInput(doc.getElementById("q"), "Einstein");
  await waitFor(() => !doc.getElementById("meta").textContent.includes("59,199"), "keyword filter");
  assert.ok(doc.querySelector("#results .card__open"));
  click(doc.getElementById("mode"), "search mode");
  await waitFor(() => doc.querySelector('[role="option"]'), "select popup");
  selectOption([...doc.querySelectorAll('[role="option"]')].find((item) => item.textContent.includes("前缀")), "prefix option");
  await waitFor(() => doc.getElementById("mode").textContent.includes("前缀"), "selected search mode");
  advanced.open = false;
  assert.equal(doc.getElementById("q").value, "Einstein", "closing advanced filters keeps keyword search accessible");
  advanced.open = true;
  assert.match(doc.getElementById("mode").textContent, /前缀/, "reopening filters preserves the selected mode");

  const sign = doc.querySelector("#sunpick button");
  click(sign, "sun sign");
  await waitFor(() => sign.getAttribute("aria-pressed") === "true", "sign selected");
  click(sign, "clear sun sign");
  await waitFor(() => sign.getAttribute("aria-pressed") === "false", "sign cleared");
  const facet = doc.querySelector("#facet .cat");
  click(facet, "category");
  await waitFor(() => doc.querySelector("#selcats .chip"), "selected category");
  click(doc.querySelector("#selcats .chip"), "remove category");
  await waitFor(() => !doc.querySelector("#selcats .chip"), "category removed");

  click([...doc.querySelectorAll("#langseg button")].find((button) => button.textContent === "EN"), "English");
  await waitFor(() => doc.documentElement.lang === "en" && doc.getElementById("l-mode").textContent === "Mode", "language change");
  assert.equal(doc.getElementById("advanced-label").textContent, "More filters");
  click(doc.getElementById("reset"), "clear filters");
  await waitFor(() => doc.getElementById("q").value === "" && doc.getElementById("meta").textContent.includes("59,199"), "filter reset");

  const card = doc.querySelector("#results .card__open");
  card.focus();
  click(card, "open record");
  await waitFor(() => doc.querySelector('[role="dialog"] #impbtn'), "detail dialog");
  assert.ok(doc.querySelector('[role="dialog"] #d-name').textContent);
  assert.equal(doc.querySelector('[role="dialog"]').dataset.solidGlass, "pane");
  assert.equal(doc.getElementById("impbtn").dataset.solidGlass, "button");
  click(doc.getElementById("impbtn"), "import chart");
  assert.equal(messages.length, 1);
  assert.equal(messages[0].type, "astrodata:importChart");
  assert.equal(doc.getElementById("impbtn").disabled, true);
  win.dispatchEvent(new win.MessageEvent("message", { source: parent, data: { type: "astrodata:importResult", status: "imported", requestId: messages[0].requestId } }));
  await waitFor(() => !doc.getElementById("impbtn").disabled, "host import reply");
  await waitFor(() => doc.querySelector('[data-slot="toast-title"]')?.textContent.includes("Added"), "shared import notification");
  doc.activeElement.dispatchEvent(new win.KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
  await waitFor(() => !doc.querySelector('[role="dialog"][data-open]'), "Escape closes detail");
  await waitFor(() => doc.activeElement === card, "focus returns to record");
  console.log("Astrodata: real SQLite search, selectors, pagination, categories, language, reset, import reply and dialog focus passed");
} finally {
  win.close();
}
