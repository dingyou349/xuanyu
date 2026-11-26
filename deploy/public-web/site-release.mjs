import { INDEXABLE_PAGES, PAGE_PATHS } from "../../site/src/routes.ts";

export const PUBLIC_SITE_ORIGIN = "https://xuanyu.app";
export const SITE_RELEASE_MANIFEST = "site-release-manifest.json";

const routes = INDEXABLE_PAGES.flatMap(page => Object.values(PAGE_PATHS[page]));
const homeRoutes = new Set(Object.values(PAGE_PATHS.home));
const htmlFiles = [...routes.map(route => route.slice(1) + "index.html"), "404.html"];
const siteFiles = [...htmlFiles, "theme-init.js", "favicon.svg", "favicon-light.svg",
  "og-image.png", "sitemap.xml", "robots.txt", "prerender-manifest.json"];
const builtAsset = /^assets\/[-_A-Za-z0-9]{8,}\.(?:js|css|png|jpe?g|svg|webp|avif|woff2?)$/;

export async function checkSiteOutputs({ names, read }) {
  const assets = new Set(names.filter(name => builtAsset.test(name)));
  const expected = new Set([...siteFiles, ...assets, SITE_RELEASE_MANIFEST]);
  for (const name of names) {
    if (!expected.has(name)) throw new Error("官网发布目录含非预期文件 " + name);
  }
  const readText = async name => (await read(name)).toString("utf8");
  const prerender = JSON.parse(await readText("prerender-manifest.json"));
  const pageList = Array.isArray(prerender?.routes) ? prerender.routes : [];
  const canonicalByPath = new Map(pageList.map(route => [route?.path, route?.canonical]));
  if (prerender?.origin !== PUBLIC_SITE_ORIGIN || pageList.length !== routes.length || canonicalByPath.size !== routes.length ||
      routes.some(route => canonicalByPath.get(route) !== PUBLIC_SITE_ORIGIN + route)) {
    throw new Error("官网预渲染清单与正式域名或路由不一致");
  }

  const sitemap = await readText("sitemap.xml");
  const pageUrls = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(match => match[1]);
  if (pageUrls.length !== routes.length ||
      routes.some(route => !pageUrls.includes(canonicalByPath.get(route)))) {
    throw new Error("官网站点地图与预渲染路由不一致");
  }

  for (const name of htmlFiles) {
    const html = await readText(name);
    const route = "/" + name.replace(/index\.html$/, "");
    const canonical = canonicalByPath.get(route);
    if (canonical && !html.includes('<link rel="canonical" href="' + canonical + '"')) {
      throw new Error("官网预渲染页面的规范地址不一致 " + name);
    }
    const references = [...html.matchAll(/\b(?:src|href)="\/(assets\/[^"]+)"/g)].map(match => match[1]);
    if (!references.some(asset => asset.endsWith(".js")) || !references.some(asset => asset.endsWith(".css")) ||
        references.some(asset => !assets.has(asset))) {
      throw new Error("官网页面缺少对应 JS 或 CSS 构建资源 " + name);
    }
    if (homeRoutes.has(route) && !html.includes('href="/app/"')) {
      throw new Error("官网首页缺少网页版入口 " + name);
    }
  }
  return { names: [...siteFiles, ...assets].sort(), routes: routes.length };
}
