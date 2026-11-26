// Exercise the built client against server-rendered markup without a listening server.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { JSDOM } from "../../web/node_modules/jsdom/lib/api.js";

const site = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const { render } = await import(pathToFileURL(path.join(site, ".ssr/entry-server.js")));
const features = JSON.parse(await readFile(path.join(site, "src/content/features.json"), "utf8"));
const rendered = render("/features/");
assert.equal(rendered.route.page, "features");
assert.ok(rendered.html.includes(`${features.counts.menus} / ${features.counts.subtabs}`), "feature index follows generated menu counts");
assert.ok(rendered.html.includes(`部分功能说明校核于`), "feature date describes the partial manual availability review");
assert.ok(rendered.html.includes(features.reviewedOn), "feature page shows the review date");
const jinKou = features.items.find((item) => item.id === "cnyibu")?.subtabs.find((subtab) => subtab.id === "jinkou");
assert.equal(jinKou?.status, "partial", "bundled calculation is not described as unported");
assert.ok(rendered.html.includes(jinKou.note), "generated native capability note is included in the rendered page");
for (const removedId of ["astroreader", "liveplayer", "admintools"]) {
  assert.ok(!features.items.some((item) => item.id === removedId), `${removedId} is not a current client menu`);
}
const template = await readFile(path.join(site, "dist/index.html"), "utf8");
assert.ok(template.includes(`${features.counts.menus} 个主菜单`), "prerendered metadata follows generated menu count");
const clientPath = /src="(\/assets\/[^\"]+\.js)"/.exec(template)?.[1];
assert.ok(clientPath, "client bundle must be present");
const bundle = await readFile(path.join(site, "dist", clientPath.slice(1)), "utf8");
const dom = new JSDOM(`<!doctype html><html><body><div id="root">${rendered.html}</div></body></html>`, {
  url: "https://example.test/features/", runScripts: "outside-only", pretendToBeVisual: true,
});
const win = dom.window;
const doc = win.document;
const errors = [];
win.console.error = (...args) => errors.push(args.map(String).join(" "));
win.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} });
win.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
win.PointerEvent = win.MouseEvent;
win.HTMLElement.prototype.scrollIntoView = function () {};
win.HTMLElement.prototype.getClientRects = function () { return [{ x: 0, y: 0, width: 100, height: 30, top: 0, left: 0, bottom: 30, right: 100 }]; };
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
async function waitFor(predicate, description, timeout = 5000) {
  const until = Date.now() + timeout;
  while (Date.now() < until) { if (predicate()) return; await sleep(20); }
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

try {
  win.eval(bundle);
  await sleep(100);
  assert.equal(errors.filter((message) => /hydration|Invalid hook call/i.test(message)).length, 0, errors.join("\n"));
  const menu = doc.querySelector(".menu-button");
  menu.focus();
  click(menu, "menu trigger");
  await waitFor(() => doc.querySelector('[role="dialog"][data-open]'), "mobile dialog");
  assert.ok(doc.querySelector('[role="dialog"] .mobile-nav__links a'));
  doc.activeElement.dispatchEvent(new win.KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
  await waitFor(() => !doc.querySelector('[role="dialog"][data-open]'), "Escape closes menu");
  await waitFor(() => doc.activeElement === menu, "menu focus restoration");

  const themes = doc.querySelectorAll(".header-actions__prefs .theme-toggle button");
  click(themes[1], "ink theme");
  await waitFor(() => doc.documentElement.dataset.theme === "ink", "theme selection");
  assert.equal(themes[1].getAttribute("aria-checked"), "true");
  const filters = doc.querySelectorAll(".filter-pills button");
  click(filters[1], "feature group");
  await waitFor(() => filters[1].getAttribute("aria-checked") === "true", "feature group selected");
  const search = doc.getElementById("feature-search-input");
  Object.getOwnPropertyDescriptor(win.HTMLInputElement.prototype, "value").set.call(search, "no-such-feature-123456");
  search.dispatchEvent(new win.Event("input", { bubbles: true }));
  await waitFor(() => doc.querySelector(".empty-state button"), "empty search");
  click(doc.querySelector(".empty-state button"), "clear filters");
  await waitFor(() => search.value === "" && !doc.querySelector(".empty-state"), "clear search");
  click(doc.querySelector(".site-select-trigger"), "status select");
  await waitFor(() => doc.querySelectorAll('[role="option"]').length > 1, "status options");
  const option = doc.querySelectorAll('[role="option"]')[1];
  const label = option.textContent.trim();
  selectOption(option, "status option");
  await waitFor(() => doc.querySelector(".site-select-trigger").textContent.includes(label), "status selection");
  console.log("Site: SSR hydration, mobile menu focus and Escape, theme, search, group and status filters passed");
} finally {
  win.close();
}
