const commerceReads = new Set([
  "/api/v2/products",
  "/api/v2/orders",
  "/api/v2/me/ai-benefits",
  "/api/v2/cosmetics/catalog",
  "/api/v2/me/cosmetics/loadout",
]);
const serviceReads = new Set([
  "/api/v2/ai/mode",
  "/api/v2/ai/models",
  "/api/v2/ai/model-capabilities",
  "/api/v2/me/ai-usage",
  "/api/v2/me/e2ee-vault",
  "/api/v2/system/notices",
  "/api/v2/storefront/16688",
  "/api/v2/cloud-drive/quota",
  "/api/v2/cloud-drive/search",
  "/api/v2/cloud-drive/files",
]);

/** Classify the v2 public operations shared by the development proxy and Cloud API. */
export function publicCloudV2Route(method, pathname) {
  if (method === "GET") {
    if (serviceReads.has(pathname)) return "service";
    if (
      /^\/api\/v2\/cloud-drive\/files\/[A-Za-z0-9_-]{8,64}\/(?:book|content)$/.test(pathname) ||
      /^\/api\/v2\/cloud-drive\/files\/[A-Za-z0-9_-]{8,64}\/chapters\/\d{1,5}$/.test(pathname) ||
      /^\/api\/v2\/me\/e2ee-vault\/slots\/[a-z0-9_-]{1,64}$/.test(pathname)
    ) {
      return "service";
    }
    if (commerceReads.has(pathname) || /^\/api\/v2\/orders\/[A-Za-z0-9_-]{1,128}$/.test(pathname)) return "commerce";
  }
  if (method === "POST") {
    if (
      pathname === "/api/v2/ai/consent" ||
      pathname === "/api/v2/ai/agent/plan" ||
      pathname === "/api/v2/ai/agent/turn" ||
      pathname === "/api/v2/cloud-drive/files"
    ) {
      return "service";
    }
    if (
      pathname === "/api/v2/orders" ||
      pathname === "/api/v2/ai/redeem" ||
      /^\/api\/v2\/orders\/[A-Za-z0-9_-]{1,128}\/(?:pay|sync|close)$/.test(pathname)
    ) {
      return "commerce";
    }
  }
  if (method === "PUT") {
    if (pathname === "/api/v2/me/cosmetics/loadout") return "commerce";
    if (
      pathname === "/api/v2/me/e2ee-vault/setup" ||
      pathname === "/api/v2/me/e2ee-vault/passphrase" ||
      /^\/api\/v2\/me\/e2ee-vault\/slots\/[a-z0-9_-]{1,64}$/.test(pathname)
    ) {
      return "service";
    }
  }
  if (method === "PATCH") {
    if (/^\/api\/v2\/cloud-drive\/files\/[A-Za-z0-9_-]{8,64}$/.test(pathname)) return "service";
  }
  if (method === "DELETE") {
    if (
      /^\/api\/v2\/cloud-drive\/files\/[A-Za-z0-9_-]{8,64}$/.test(pathname) ||
      pathname === "/api/v2/me/e2ee-vault" ||
      /^\/api\/v2\/me\/e2ee-vault\/slots\/[a-z0-9_-]{1,64}$/.test(pathname)
    ) {
      return "service";
    }
  }
  return undefined;
}
