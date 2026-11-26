import { fileURLToPath } from "node:url";
import path from "node:path";

const WEB = "https://xuanyu.app";
const API = "https://api.xuanyu.app";
const ACCOUNT_CLIENT_ORIGINS = [
  ["网页", WEB],
  ["桌面自定义协议", "tauri://localhost"],
  ["Windows", "http://tauri.localhost"],
  ["Windows HTTPS", "https://tauri.localhost"],
  ["Android", "https://appassets.androidplatform.net"],
  ["鸿蒙", "https://horosa.local"],
];
const LOGIN = "/api/v1/auth/login";
const GITHUB_OAUTH = "/api/v1/auth/oauth/github";
const CONCURRENT_CHECKS = 4;

export async function verifyPublicApi(read = fetch) {
  const scopes = [
    { name: "公开健康接口", route: "/api/v1/health", status: 200, origin: WEB },
    { name: "公开授权配置", route: "/api/v1/auth/oauth/providers", status: 200, origin: WEB },
    { name: "匿名账号接口", route: "/api/v1/me", status: 401, origin: WEB },
    { name: "匿名云档案列表", route: "/api/v1/charts/summaries", status: 401, origin: WEB },
    { name: "匿名对话列表", route: "/api/v1/ai/conversations", status: 401, origin: WEB },
    ...ACCOUNT_CLIENT_ORIGINS.map(([name, origin]) => ({ name: name + " 登录预检", route: LOGIN, status: 204, origin, preflight: true })),
    { name: "未知来源预检", route: LOGIN, origin: "https://untrusted.example", preflight: true, deny: true },
    { name: "不透明来源预检", route: LOGIN, origin: "null", preflight: true, deny: true },
    ...["start", "finish"].map(action => ({
      name: "网页 OAuth " + action + " 预检", route: GITHUB_OAUTH + "/" + action,
      status: 204, origin: WEB, preflight: true, credentials: true,
    })),
    { name: "安装版 OAuth 预检", route: GITHUB_OAUTH + "/start", status: 204, origin: "http://tauri.localhost", preflight: true },
    { name: "管理入口隔离", route: "/api/v1/admin/users", status: 404 },
    { name: "V2 管理入口隔离", route: "/api/v2/admin/console/users", status: 404 },
    { name: "内部探针隔离", route: "/healthz", status: 404 },
  ];
  const failed = [];
  for (let start = 0; start < scopes.length; start += CONCURRENT_CHECKS) {
    const results = await Promise.allSettled(scopes.slice(start, start + CONCURRENT_CHECKS)
      .map(scope => checkScope(read, scope)));
    for (const [offset, result] of results.entries()) {
      if (result.status === "rejected") {
        const error = result.reason;
        const code = error.cause?.code;
        failed.push(scopes[start + offset].name + " " + error.message + (code ? " (" + code + ")" : ""));
      }
    }
  }
  if (failed.length > 0) throw new Error(failed.join("\n"));
  return scopes.length;
}

async function checkScope(read, scope) {
  const response = await read(new URL(scope.route, API), {
    method: scope.preflight ? "OPTIONS" : "GET",
    headers: {
      ...(scope.origin ? { Origin: scope.origin } : {}),
      ...(scope.preflight ? {
        "Access-Control-Request-Method": "POST",
        "Access-Control-Request-Headers": "content-type,authorization",
      } : {}),
    },
    redirect: "manual",
    cache: "no-store",
    signal: AbortSignal.timeout(12000),
  });
  try {
    const { headers, status } = response;
    const issues = [];
    const requirePolicy = (condition, description) => {
      if (!condition) issues.push(description);
    };
    requirePolicy(scope.deny ? [200, 204, 403].includes(status) : status === scope.status, "HTTP " + status);
    requirePolicy(/\bno-store\b/i.test(headers.get("cache-control") ?? ""), "响应未禁止缓存");
    requirePolicy(headers.get("x-content-type-options") === "nosniff" &&
      headers.get("referrer-policy") === "no-referrer", "缺少隐私响应头");
    requirePolicy(headers.get("access-control-allow-credentials") === (scope.credentials ? "true" : null), "跨域凭据许可与策略不一致");
    requirePolicy(headers.get("access-control-allow-origin") === (scope.deny ? null : scope.origin ?? null), "来源响应头与策略不一致");
    if (scope.preflight && !scope.deny) {
      const methods = (headers.get("access-control-allow-methods") ?? "").split(",").map(method => method.trim());
      requirePolicy(methods.includes("POST"), "POST 方法未获允许");
      const allowed = (headers.get("access-control-allow-headers") ?? "").toLowerCase().split(",").map(header => header.trim());
      requirePolicy(allowed.includes("authorization") && allowed.includes("content-type"), "客户端请求头未获允许");
    }
    if (issues.length > 0) throw new Error(issues.join("，"));
  } finally {
    await response.body?.cancel();
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    console.log("公网 API 只读边界检查通过 " + await verifyPublicApi() + " 项");
  } catch (error) {
    console.error("公网 API 边界检查未通过\n" + error.message);
    process.exitCode = 1;
  }
}
