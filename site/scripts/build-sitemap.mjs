import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const siteRoot = path.resolve(here, "..");
const distDir = path.join(siteRoot, "dist");
const manifest = JSON.parse(await readFile(path.join(distDir, "prerender-manifest.json"), "utf8"));
const origin = manifest.origin.replace(/\/+$/, "");

const escapeXml = (value) =>
  String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");

const zhByPage = new Map(manifest.routes.filter((route) => route.locale === "zh").map((route) => [route.page, route]));
const enByPage = new Map(manifest.routes.filter((route) => route.locale === "en").map((route) => [route.page, route]));
const priorities = {
  home: "1.0",
  features: "0.8",
  guide: "0.7",
  download: "0.9",
  changelog: "0.5",
  about: "0.5",
  legal: "0.3",
};

const entries = [];
for (const route of manifest.routes) {
  const zh = zhByPage.get(route.page);
  const en = enByPage.get(route.page);
  entries.push(
    [
      "  <url>",
      `    <loc>${escapeXml(route.canonical)}</loc>`,
      `    <lastmod>${escapeXml(manifest.lastmod)}</lastmod>`,
      `    <changefreq>${route.page === "home" || route.page === "download" ? "weekly" : "monthly"}</changefreq>`,
      `    <priority>${priorities[route.page] || "0.5"}</priority>`,
      zh ? `    <xhtml:link rel="alternate" hreflang="zh-CN" href="${escapeXml(zh.canonical)}" />` : "",
      en ? `    <xhtml:link rel="alternate" hreflang="en" href="${escapeXml(en.canonical)}" />` : "",
      zh ? `    <xhtml:link rel="alternate" hreflang="x-default" href="${escapeXml(zh.canonical)}" />` : "",
      "  </url>",
    ]
      .filter(Boolean)
      .join("\n"),
  );
}

const sitemap = [
  '<?xml version="1.0" encoding="UTF-8"?>',
  '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">',
  ...entries,
  "</urlset>",
  "",
].join("\n");

const robots = [
  "User-agent: *",
  "Allow: /",
  "Disallow: /app/",
  "Disallow: /downloads/",
  "Disallow: /api/",
  "",
  `Sitemap: ${origin}/sitemap.xml`,
  "",
].join("\n");

await Promise.all([
  writeFile(path.join(distDir, "sitemap.xml"), sitemap, "utf8"),
  writeFile(path.join(distDir, "robots.txt"), robots, "utf8"),
]);

console.log(`sitemap.xml: ${manifest.routes.length} URLs; robots.txt disallows /app, /downloads and /api`);
