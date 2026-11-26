const commerceReads = new Set(["/api/v2/products", "/api/v2/orders", "/api/v2/me/ai-benefits"]);
const serviceReads = new Set(["/api/v2/ai/mode", "/api/v2/ai/models", "/api/v2/me/ai-usage"]);

/** Classify the v2 public operations shared by the development proxy and Cloud API. */
export function publicCloudV2Route(method, pathname) {
  if (method === "GET") {
    if (serviceReads.has(pathname)) return "service";
    if (commerceReads.has(pathname) || /^\/api\/v2\/orders\/[A-Za-z0-9_-]{1,128}$/.test(pathname)) return "commerce";
  }
  if (method === "POST") {
    if (pathname === "/api/v2/ai/consent") return "service";
    if (pathname === "/api/v2/orders" || /^\/api\/v2\/orders\/[A-Za-z0-9_-]{1,128}\/(?:pay|sync)$/.test(pathname)) {
      return "commerce";
    }
  }
  return undefined;
}
