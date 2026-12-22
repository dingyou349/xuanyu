import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const siteRoot = path.resolve(here, "..");
const distDir = path.join(siteRoot, "dist");
const ssrEntry = path.join(siteRoot, ".ssr", "entry-server.js");

test("TanStack Router SSR renders all 14 indexable pages and localized 404 routes", async () => {
  const { render, INDEXABLE_PAGES, PAGE_PATHS } = await import(pathToFileURL(ssrEntry).href);

  for (const page of INDEXABLE_PAGES) {
    for (const locale of ["zh", "en"]) {
      const pagePath = PAGE_PATHS[page][locale];
      const result = await render(pagePath);
      assert.equal(result.route.page, page);
      assert.equal(result.route.locale, locale);
      assert.match(result.html, /id="main-content"/);
      assert.match(result.html, new RegExp(`site--${locale}\\s+site--page-${page}`));
      // Ensure internal navigation links preserve trailing slashes for static hosting parity
      assert.match(result.html, new RegExp(`href="${locale === "en" ? "/en/features/" : "/features/"}"`));
    }
  }

  const zhNotFound = await render("/404.html");
  assert.equal(zhNotFound.route.page, "not-found");
  assert.equal(zhNotFound.route.locale, "zh");
  assert.match(zhNotFound.html, /page--not-found/);

  const enNotFound = await render("/en/non-existent-route/");
  assert.equal(enNotFound.route.page, "not-found");
  assert.equal(enNotFound.route.locale, "en");
  assert.match(enNotFound.html, /site--en\s+site--page-not-found/);
});

test("prerendered dist HTML files contain hydrated root markup and valid manifest", async () => {
  const manifest = JSON.parse(await readFile(path.join(distDir, "prerender-manifest.json"), "utf8"));
  assert.equal(manifest.routes.length, 14);

  for (const item of manifest.routes) {
    const relative = item.path === "/" ? "index.html" : path.join(item.path.slice(1), "index.html");
    const html = await readFile(path.join(distDir, relative), "utf8");
    const expectedLang = item.locale === "zh" ? "zh-CN" : "en";
    assert.ok(html.includes(`<html lang="${expectedLang}"`), `missing html lang on ${item.path}`);
    assert.ok(!html.includes('<div id="root"></div>'), `empty #root on ${item.path}`);
    assert.ok(html.includes(`site--page-${item.page}`), `missing page class on ${item.path}`);
  }

  const notFoundHtml = await readFile(path.join(distDir, "404.html"), "utf8");
  assert.ok(notFoundHtml.includes("page--not-found"));
});
