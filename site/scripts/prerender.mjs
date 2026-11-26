import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { parseThemes } from "../../scripts/audit/gen-tokens.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const siteRoot = path.resolve(here, "..");
const distDir = path.join(siteRoot, "dist");
const templatePath = path.join(distDir, "index.html");
const ssrEntry = path.join(siteRoot, ".ssr", "entry-server.js");
const themeColors = Object.fromEntries(parseThemes().map(({ id, colors }) => [id, colors]));

const origin = (process.env.SITE_ORIGIN || "https://horosa.example").replace(/\/+$/, "");
try {
  const parsed = new URL(origin);
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") throw new Error("unsupported protocol");
} catch {
  throw new Error(`SITE_ORIGIN is not a valid absolute URL: ${origin}`);
}
if (!process.env.SITE_ORIGIN) {
  console.warn("SITE_ORIGIN is not set; using reserved fallback https://horosa.example for canonical URLs.");
}

const {
  render,
  PAGE_SEO,
  PAGE_PATHS,
  INDEXABLE_PAGES,
  canonicalUrl,
  softwareApplicationJsonLd,
} = await import(pathToFileURL(ssrEntry).href);

const template = await readFile(templatePath, "utf8");
if (!template.includes("<!-- seo-head -->")) throw new Error("Built index.html lost the <!-- seo-head --> placeholder");
if (!template.includes('<div id="root"></div>')) throw new Error("Built index.html lost the empty #root container");

const escapeHtml = (value) =>
  String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");

const escapeJsonLd = (value) => JSON.stringify(value).replaceAll("<", "\\u003c");

function headFor(page, locale) {
  const seo = PAGE_SEO[page][locale];
  const canonical = canonicalUrl(origin, page, locale);
  const alternateLocale = locale === "zh" ? "en" : "zh";
  const alternates = INDEXABLE_PAGES.includes(page)
    ? [
        `<link rel="alternate" hreflang="zh-CN" href="${escapeHtml(canonicalUrl(origin, page, "zh"))}" />`,
        `<link rel="alternate" hreflang="en" href="${escapeHtml(canonicalUrl(origin, page, "en"))}" />`,
        `<link rel="alternate" hreflang="x-default" href="${escapeHtml(canonicalUrl(origin, page, "zh"))}" />`,
      ].join("\n    ")
    : "";
  const ogImage = `${origin}/og-image.png`;
  const jsonLd = softwareApplicationJsonLd(origin, locale);
  const localeCode = locale === "zh" ? "zh_CN" : "en_US";
  const alternateLocaleCode = locale === "zh" ? "en_US" : "zh_CN";
  const lines = [
    `<title>${escapeHtml(seo.title)}</title>`,
    `<meta name="description" content="${escapeHtml(seo.description)}" />`,
    `<meta name="robots" content="${seo.noindex ? "noindex,nofollow" : "index,follow,max-image-preview:large"}" />`,
    `<link rel="canonical" href="${escapeHtml(canonical)}" />`,
    alternates,
    `<meta property="og:type" content="website" />`,
    `<meta property="og:site_name" content="${escapeHtml(locale === "zh" ? "玄语 Horosa" : "Xuanyu Horosa")}" />`,
    `<meta property="og:title" content="${escapeHtml(seo.title)}" />`,
    `<meta property="og:description" content="${escapeHtml(seo.description)}" />`,
    `<meta property="og:url" content="${escapeHtml(canonical)}" />`,
    `<meta property="og:locale" content="${localeCode}" />`,
    `<meta property="og:locale:alternate" content="${alternateLocaleCode}" />`,
    `<meta property="og:image" content="${escapeHtml(ogImage)}" />`,
    `<meta property="og:image:type" content="image/png" />`,
    `<meta property="og:image:width" content="1200" />`,
    `<meta property="og:image:height" content="630" />`,
    `<meta property="og:image:alt" content="${escapeHtml(seo.title)}" />`,
    `<meta name="twitter:card" content="summary_large_image" />`,
    `<meta name="twitter:title" content="${escapeHtml(seo.title)}" />`,
    `<meta name="twitter:description" content="${escapeHtml(seo.description)}" />`,
    `<meta name="twitter:image" content="${escapeHtml(ogImage)}" />`,
    `<meta name="twitter:image:alt" content="${escapeHtml(seo.title)}" />`,
    `<meta name="theme-color" content="${escapeHtml(themeColors.ink.bg)}" media="(prefers-color-scheme: dark)" />`,
    `<meta name="theme-color" content="${escapeHtml(themeColors.paper.bg)}" media="(prefers-color-scheme: light)" />`,
    `<script type="application/ld+json">${escapeJsonLd(jsonLd)}</script>`,
  ];
  return { head: lines.filter(Boolean).join("\n    "), seo, canonical };
}

async function writeRoute(page, locale, pagePath) {
  const result = render(pagePath);
  if (result.route.page !== page || result.route.locale !== locale) {
    throw new Error(`Route mismatch for ${pagePath}: ${result.route.page}/${result.route.locale}`);
  }
  const { head } = headFor(page, locale);
  const lang = locale === "zh" ? "zh-CN" : "en";
  let html = template
    .replace('<html lang="zh-CN">', `<html lang="${lang}">`)
    .replace("<!-- seo-head -->", head)
    .replace('<div id="root"></div>', `<div id="root">${result.html}</div>`);
  if (!html.includes(`<html lang="${lang}">`)) throw new Error(`Could not set html lang for ${pagePath}`);

  const relative = pagePath === "/" ? "index.html" : path.join(pagePath.slice(1), "index.html");
  const target = path.join(distDir, relative);
  await mkdir(path.dirname(target), { recursive: true });
  await writeFile(target, html, "utf8");
  return pagePath;
}

const written = [];
for (const page of INDEXABLE_PAGES) {
  for (const locale of ["zh", "en"]) {
    written.push(await writeRoute(page, locale, PAGE_PATHS[page][locale]));
  }
}

const notFound = render("/404.html");
const notFoundHead = PAGE_SEO["not-found"].zh;
const notFoundHtml = template
  .replace('<html lang="zh-CN">', '<html lang="zh-CN">')
  .replace(
    "<!-- seo-head -->",
    [
      `<title>${escapeHtml(notFoundHead.title)}</title>`,
      `<meta name="description" content="${escapeHtml(notFoundHead.description)}" />`,
      `<meta name="robots" content="noindex,nofollow" />`,
    ].join("\n    "),
  )
  .replace('<div id="root"></div>', `<div id="root">${notFound.html}</div>`);
await writeFile(path.join(distDir, "404.html"), notFoundHtml, "utf8");

const today = "2026-10-21";
const manifest = {
  origin,
  generatedAt: new Date().toISOString(),
  lastmod: today,
  routes: INDEXABLE_PAGES.flatMap((page) =>
    ["zh", "en"].map((locale) => {
      const { seo, canonical } = headFor(page, locale);
      return {
        page,
        locale,
        path: PAGE_PATHS[page][locale],
        canonical,
        title: seo.title,
        description: seo.description,
      };
    }),
  ),
};
await writeFile(path.join(distDir, "prerender-manifest.json"), `${JSON.stringify(manifest, null, 2)}\n`, "utf8");

console.log(
  `prerendered ${written.length} indexable pages + 404 using ${origin}`,
);
