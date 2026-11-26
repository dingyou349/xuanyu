import fs from "node:fs/promises";
import path from "node:path";

// 数据文件 fetch shim：纯逻辑与 UI 测试共用，不依赖 DOM。
const originalFetch = globalThis.fetch;

const fileTextCache = new Map<string, string>();
const fileJsonCache = new Map<string, any>();

globalThis.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
  const urlStr = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
  let pathname = urlStr;
  try {
    pathname = new URL(urlStr, "http://localhost").pathname;
  } catch {}
  if (pathname.startsWith("/data/") || pathname.startsWith("data/") || pathname.startsWith("/astrodata/") || pathname.startsWith("astrodata/")) {
    const clean = pathname.replace(/^\/+/, "");
    const filePath = path.resolve(process.cwd(), "public", clean);
    try {
      let text = fileTextCache.get(filePath);
      if (!text) {
        text = await fs.readFile(filePath, "utf-8");
        fileTextCache.set(filePath, text);
      }
      return {
        ok: true,
        status: 200,
        text: async () => text!,
        json: async () => {
          if (!fileJsonCache.has(filePath)) {
            fileJsonCache.set(filePath, JSON.parse(text!));
          }
          return fileJsonCache.get(filePath);
        },
      } as unknown as Response;
    } catch {
      return {
        ok: false,
        status: 404,
        json: async () => ({}),
      } as unknown as Response;
    }
  }
  if (originalFetch) {
    return originalFetch(input, init);
  }
  return {
    ok: false,
    status: 404,
    json: async () => ({}),
  } as unknown as Response;
};
