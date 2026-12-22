import { createMemoryHistory, RouterProvider } from "@tanstack/react-router";
import { renderToString } from "react-dom/server";
import { createSiteRouter } from "./router";
import { resolveRoute } from "./routes";

export async function render(pathname: string) {
  const route = resolveRoute(pathname);
  const history = createMemoryHistory({ initialEntries: [pathname] });
  const router = createSiteRouter(history);
  await router.load();
  const html = renderToString(<RouterProvider router={router} />);
  return { html, route };
}

export { PAGE_SEO, canonicalUrl, softwareApplicationJsonLd } from "./seo";
export { PAGE_PATHS, INDEXABLE_PAGES } from "./routes";
