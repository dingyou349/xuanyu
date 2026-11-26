import { renderToString } from "react-dom/server";
import { SiteApp } from "./App";
import { resolveRoute } from "./routes";
import { PAGE_SEO } from "./seo";

export function render(pathname: string) {
  const route = resolveRoute(pathname);
  const html = renderToString(<SiteApp pathname={pathname} />);
  return { html, route };
}

export { PAGE_SEO } from "./seo";
export { canonicalUrl, softwareApplicationJsonLd } from "./seo";
export { PAGE_PATHS, INDEXABLE_PAGES } from "./routes";
