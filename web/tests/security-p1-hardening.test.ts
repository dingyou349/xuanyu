// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fetchCloudDianjiBlobUrl } from "../src/dianji/cloudDianjiClient";
import {
  enrichModelsFromServerCapabilities,
  isLocalOrPrivateEndpoint,
} from "../src/ai/telemetry/upstreamModelMeta";
import {
  consumeOpenRouterOAuthCallback,
  prepareOpenRouterOAuthRedirect,
} from "../src/ai/openRouterAuth";
import { collectBackupKeys, classifyStorageKey } from "../src/platform/storage/storageKeyRegistry.js";

describe("P1 Web Security Hardening (F-M3, F-M4, F-M7, F-M8, F-M9, F-M10)", () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("F-M3: rejects non-PDF Content-Type or non-%PDF- bytes in preview, and forces octet-stream on download", async () => {
    const createUrl = vi.fn(() => "blob:https://xuanyu.app/mock-id");
    vi.stubGlobal("URL", { ...URL, createObjectURL: createUrl });

    // 1. HTML payload masquerading on preview endpoint must be rejected before creating a same-origin blob URL
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("<script>alert(1)</script>", {
        status: 200,
        headers: { "Content-Type": "text/html" },
      })),
    );
    await expect(fetchCloudDianjiBlobUrl("file_html", false)).rejects.toThrow(/有效的 PDF/);
    expect(createUrl).not.toHaveBeenCalled();

    // 2. Spoofed application/pdf header without %PDF- magic bytes must also be rejected
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("<html>not a pdf</html>", {
        status: 200,
        headers: { "Content-Type": "application/pdf" },
      })),
    );
    await expect(fetchCloudDianjiBlobUrl("file_fake_pdf", false)).rejects.toThrow(/有效的 PDF/);
    expect(createUrl).not.toHaveBeenCalled();

    // 3. Valid %PDF- payload creates an explicit application/pdf blob
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("%PDF-1.7\n%mock", {
        status: 200,
        headers: { "Content-Type": "application/pdf; charset=binary" },
      })),
    );
    const preview = await fetchCloudDianjiBlobUrl("file_real_pdf", false);
    expect(preview.blob.type).toBe("application/pdf");
    expect(preview.url).toBe("blob:https://xuanyu.app/mock-id");

    // 4. Download mode always forces application/octet-stream regardless of server Content-Type
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("<svg onload=alert(1)>", {
        status: 200,
        headers: { "Content-Type": "image/svg+xml" },
      })),
    );
    const dl = await fetchCloudDianjiBlobUrl("file_dl", true);
    expect(dl.blob.type).toBe("application/octet-stream");
  });

  it("F-M4: blocks model-capabilities telemetry in OSS/local/Ollama mode and omits Authorization online", async () => {
    expect(isLocalOrPrivateEndpoint("http://127.0.0.1:11434/v1")).toBe(true);
    expect(isLocalOrPrivateEndpoint("http://localhost:8000/v1")).toBe(true);
    expect(isLocalOrPrivateEndpoint("http://192.168.1.50:11434/v1")).toBe(true);
    expect(isLocalOrPrivateEndpoint("https://api.openai.com/v1")).toBe(false);

    const fetchSpy = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) => Response.json({ items: {} }));
    vi.stubGlobal("fetch", fetchSpy);

    // Local Ollama endpoint -> zero outbound requests
    await enrichModelsFromServerCapabilities(["private-ollama-qwen"], {
      endpoint: "http://127.0.0.1:11434/v1",
      allowInTest: true,
    });
    expect(fetchSpy).not.toHaveBeenCalled();

    // OSS edition -> zero outbound requests even for remote endpoint
    vi.stubEnv("VITE_XUANYU_EDITION", "oss");
    await enrichModelsFromServerCapabilities(["oss-private-model"], {
      endpoint: "https://api.openai.com/v1",
      allowInTest: true,
    });
    expect(fetchSpy).not.toHaveBeenCalled();

    // Hosted cloud enabled + remote endpoint -> anonymous request (no Authorization header)
    vi.stubEnv("VITE_XUANYU_EDITION", "cloud");
    vi.stubEnv("VITE_HOSTED_CLOUD_AI_ENABLED", "true");
    localStorage.setItem(
      "xuanyu.session",
      JSON.stringify({
        accessToken: "secret-bearer-token",
        refreshToken: "r",
        expiresIn: 900,
        user: { id: "u1", email: "a@b.c", displayName: "A", role: "USER", status: "ACTIVE" },
      }),
    );
    await enrichModelsFromServerCapabilities(["remote-unlisted-model-p1"], {
      endpoint: "https://api.openai.com/v1",
      allowInTest: true,
    });
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    const [, init] = fetchSpy.mock.calls[0]!;
    const headers = new Headers(init?.headers);
    expect(headers.get("Authorization")).toBeNull();
  });

  it("F-M7: Astrodata HTML and CSP configs enforce exact same-origin postMessage and matching SHA-256 hashes", () => {
    const htmlPath = path.resolve(__dirname, "../public/astrodata/index.html");
    const html = readFileSync(htmlPath, "utf-8");
    expect(html).not.toContain(",'*')");
    expect(html).toContain("e.origin!==window.location.origin");
    expect(html).toContain("event.origin !== SAME_ORIGIN");

    const tauriConf = readFileSync(path.resolve(__dirname, "../src-tauri/tauri.conf.json"), "utf-8");
    expect(tauriConf).toContain("sha256-ZUZwSOj0eS5yFsh+XkAYtxpegRyhAJ9BMRMSso7TzDc=");
    expect(tauriConf).toContain("sha256-jcM+uvy9VC2gRa9DFEQ7kCVzjj+CeP86ZuaWobUdDLA=");
  });

  it("F-M8: OpenRouter PKCE callback strips ?code= immediately from history and clears verifier", async () => {
    await prepareOpenRouterOAuthRedirect({
      origin: window.location.origin,
      pathname: "/ai",
      returnPath: "/ai",
    });
    window.history.replaceState(null, "", "/ai?openrouter_oauth=1&code=or_one_time_code_123&keep=1");
    const payload = consumeOpenRouterOAuthCallback();
    expect(payload).not.toBeNull();
    expect(payload?.code).toBe("or_one_time_code_123");
    expect(window.location.search).not.toContain("code=");
    expect(window.location.search).not.toContain("openrouter_oauth");
    expect(window.location.search).toContain("keep=1");
    expect(sessionStorage.getItem("xuanyu.ai.openrouter.pkce.v1")).toBeNull();
  });

  it("F-M9 & F-M10: voice hooks use apiV2RawResponse (no /api/v1/api/v2) and secrets are excluded from general backup", () => {
    const playerSrc = readFileSync(path.resolve(__dirname, "../src/ai/voice/useVoicePlayer.ts"), "utf-8");
    const recorderSrc = readFileSync(path.resolve(__dirname, "../src/ai/voice/useVoiceRecorder.ts"), "utf-8");
    expect(playerSrc).not.toContain("applicationApiBase}/api/v2");
    expect(recorderSrc).not.toContain("applicationApiBase}/api/v2");
    expect(playerSrc).toContain("apiV2RawResponse");
    expect(recorderSrc).toContain("apiV2RawResponse");

    const secretKeys = [
      "xuanyu.session",
      "xuanyu.session.meta",
      "xuanyu.ai.custom_config",
      "xuanyu.ai.custom_profiles.v1",
      "xuanyu.ai.external-tools.v1",
      "xuanyu.ai.openrouter.pkce.v1",
    ];
    for (const k of secretKeys) {
      localStorage.setItem(k, "secret-value");
      expect(classifyStorageKey(k)?.backup).toBe(false);
    }
    const { rawKeys, unknownKeys } = collectBackupKeys();
    for (const k of secretKeys) {
      expect(rawKeys).not.toContain(k);
      expect(unknownKeys).not.toContain(k);
    }
  });
});
