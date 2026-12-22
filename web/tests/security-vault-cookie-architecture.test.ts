import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  clearAiExternalToolSecrets,
  EMPTY_EXTERNAL_TOOLS,
  hydrateAiExternalToolsFromNativeVault,
  readAiExternalTools,
  resetAiExternalToolsMemorySecrets,
  saveAiExternalTools,
} from "../src/ai/aiExternalTools";
import {
  getSession,
  hasPersistedCookieSessionMarker,
  hydrateSessionBackup,
  restoreCookieSessionOnBoot,
  setSession,
} from "../src/api/sessionState";
import { resetSessionBackupHydrationForTest } from "../src/auth/sessionStore";
import {
  hydrateCustomApiProfilesFromDurableStore,
  loadCustomApiProfiles,
  resetCustomProviderMemorySecrets,
  saveCustomApiProfiles,
} from "../src/model-service/profileStorage";
import { CUSTOM_PROFILES_STORAGE_KEY } from "../src/model-service/types";
import {
  getE2eeLockSnapshot,
  lockE2eeVault,
  setupE2eeVault,
} from "../src/security/e2eeVaultClient";
import {
  createE2eeVaultBundle,
  decryptVaultSlotPayload,
  DEFAULT_E2EE_KDF_ITERATIONS,
  encryptVaultSlotPayload,
  rewrapVaultPassphrase,
  unlockVaultWithPassphrase,
  unlockVaultWithRecoveryKey,
} from "../src/security/e2eeVaultCrypto";
import {
  NATIVE_VAULT_SLOTS,
  setNativeVaultTestAdapter,
} from "../src/security/nativeVaultBridge";
import type { Session } from "../src/types";

const DEMO_USER = {
  id: "u-e2ee-1",
  email: "vault@xuanyu.app",
  displayName: "玄语测试",
  role: "USER" as const,
  status: "ACTIVE" as const,
};

function createMemoryNativeVault() {
  const slots = new Map<string, string>();
  return {
    slots,
    adapter: {
      status: async () => ({ available: true, provider: "windows-dpapi", slotCount: slots.size }),
      putSecret: async (slotKey: string, plaintext: string) => {
        slots.set(slotKey, plaintext);
      },
      getSecret: async (slotKey: string) => slots.get(slotKey) ?? null,
      deleteSecret: async (slotKey: string) => slots.delete(slotKey),
    },
  };
}

describe("WebCrypto E2EE vault, HttpOnly Cookie zero-token session, and native OS vault offload", () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    setNativeVaultTestAdapter(null);
    resetCustomProviderMemorySecrets();
    resetAiExternalToolsMemorySecrets();
    resetSessionBackupHydrationForTest();
    lockE2eeVault();
    setSession(null);
  });

  afterEach(() => {
    setNativeVaultTestAdapter(null);
    resetCustomProviderMemorySecrets();
    resetAiExternalToolsMemorySecrets();
    resetSessionBackupHydrationForTest();
    lockE2eeVault();
    setSession(null);
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("enforces PBKDF2-SHA256 600k default, AES-256-GCM AAD integrity, passphrase rotation, and recovery key unlock", async () => {
    expect(DEFAULT_E2EE_KDF_ITERATIONS).toBe(600_000);

    // Use a fast iteration count inside unit test while asserting default constant stays 600,000.
    const created = await createE2eeVaultBundle(DEMO_USER.id, "MyStrongVaultPass#2026", {
      iterations: 10_000,
    });
    expect(created.bundle.kdfAlgorithm).toBe("PBKDF2-SHA256");
    expect(created.recoveryKeyFormatted).toMatch(/^[A-Z2-9]{4}(-[A-Z2-9]{4})+$/);

    // Wrong passphrase must fail.
    await expect(
      unlockVaultWithPassphrase(DEMO_USER.id, "WrongPassphrase999", created.bundle),
    ).rejects.toThrow(/口令不正确/);

    // Correct passphrase unwraps identical 256-bit DEK.
    const unwrapped = await unlockVaultWithPassphrase(DEMO_USER.id, "MyStrongVaultPass#2026", created.bundle);
    expect(Array.from(unwrapped)).toEqual(Array.from(created.dekBytes));

    // Encrypt sensitive AI key payload into slot envelope.
    const secretPayload = { apiKey: "sk-live-secret-99887766", provider: "deepseek" };
    const encrypted = await encryptVaultSlotPayload(
      unwrapped,
      DEMO_USER.id,
      "ai_custom_secrets",
      1,
      secretPayload,
    );
    expect(encrypted.ciphertextB64).not.toContain("sk-live-secret-99887766");

    const decrypted = await decryptVaultSlotPayload<typeof secretPayload>(
      unwrapped,
      DEMO_USER.id,
      "ai_custom_secrets",
      { keyVersion: 1, ...encrypted },
    );
    expect(decrypted).toEqual(secretPayload);

    // Cross-slot AAD replay must fail authentication.
    await expect(
      decryptVaultSlotPayload(unwrapped, DEMO_USER.id, "ai_external_tools", {
        keyVersion: 1,
        ...encrypted,
      }),
    ).rejects.toThrow();

    // Passphrase rotation re-wraps DEK; existing slot remains readable without re-encryption.
    const rotated = await rewrapVaultPassphrase(DEMO_USER.id, unwrapped, "BrandNewPassphrase!99", {
      iterations: 10_000,
    });
    await expect(
      unlockVaultWithPassphrase(DEMO_USER.id, "MyStrongVaultPass#2026", rotated),
    ).rejects.toThrow();
    const dekAfterRotate = await unlockVaultWithPassphrase(DEMO_USER.id, "BrandNewPassphrase!99", rotated);
    expect(
      await decryptVaultSlotPayload<typeof secretPayload>(dekAfterRotate, DEMO_USER.id, "ai_custom_secrets", {
        keyVersion: 1,
        ...encrypted,
      }),
    ).toEqual(secretPayload);

    // Recovery key independently unwraps the same DEK.
    const dekFromRecovery = await unlockVaultWithRecoveryKey(
      DEMO_USER.id,
      created.recoveryKeyFormatted,
      created.bundle.recoveryWrappedDek,
    );
    expect(Array.from(dekFromRecovery)).toEqual(Array.from(created.dekBytes));
  });

  it("stores zero tokens in Web Storage in cookie mode, restores via CSRF-guarded cookie refresh, and auto-locks E2EE on logout", async () => {
    const cookieSession: Session = {
      user: DEMO_USER,
      accessToken: "mem-only-access-token-abc",
      refreshToken: "",
      refreshTokenTransport: "cookie",
      expiresIn: 900,
    };
    setSession(cookieSession);

    // Zero accessToken / refreshToken persisted in localStorage or sessionStorage.
    const storedRaw = localStorage.getItem("xuanyu.session") ?? "";
    expect(storedRaw).toContain('"refreshTokenTransport":"cookie"');
    expect(storedRaw).not.toContain("mem-only-access-token-abc");
    expect(storedRaw).not.toContain("accessToken");
    expect(storedRaw).not.toContain('"refreshToken"');
    expect(getSession()?.accessToken).toBe("mem-only-access-token-abc");

    // Unlock E2EE vault via setup, then verify logout automatically locks & wipes DEK from memory.
    let refreshTransportHeader: string | null = null;
    let refreshCredentials: RequestCredentials | undefined;
    vi.stubGlobal("fetch", async (input: string | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.endsWith("/me/e2ee-vault/setup")) {
        const body = JSON.parse(String(init?.body ?? "{}")) as Record<string, unknown>;
        return Response.json({
          enabled: true,
          meta: {
            ...body,
            keyVersion: 1,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          },
        });
      }
      if (url.endsWith("/auth/refresh")) {
        refreshTransportHeader = new Headers(init?.headers).get("X-Xuanyu-Auth-Transport");
        refreshCredentials = init?.credentials;
        return Response.json({
          user: DEMO_USER,
          accessToken: "restored-cookie-access-token-xyz",
          refreshToken: "",
          refreshTokenTransport: "cookie",
          expiresIn: 900,
        });
      }
      return Response.json({ ok: true });
    });

    await setupE2eeVault("VaultPassphrase!2026", { iterations: 10_000 });
    expect(getE2eeLockSnapshot().unlocked).toBe(true);

    // Simulate cold page reload (in-memory session wiped, only zero-token marker stays in localStorage).
    resetSessionBackupHydrationForTest();
    expect(getSession()).toBeNull();
    expect(hasPersistedCookieSessionMarker()).toBe(true);

    const restored = await restoreCookieSessionOnBoot("/api/v1");
    expect(restored?.accessToken).toBe("restored-cookie-access-token-xyz");
    expect(restored?.refreshTokenTransport).toBe("cookie");
    expect(refreshCredentials).toBe("include");
    expect(refreshTransportHeader).toBe("cookie");
    expect(localStorage.getItem("xuanyu.session")).not.toContain("restored-cookie-access-token-xyz");

    // Logging out must auto-lock the unlocked E2EE vault key in memory.
    setSession(null);
    expect(getE2eeLockSnapshot().unlocked).toBe(false);
    expect(hasPersistedCookieSessionMarker()).toBe(false);
  });

  it("offloads desktop refreshToken, custom AI API keys, and external tool tokens into native OS vault with zero plaintext in localStorage", async () => {
    const vault = createMemoryNativeVault();
    setNativeVaultTestAdapter(vault.adapter);

    // 1. Desktop session refreshToken offloaded to native vault.
    setSession({
      user: DEMO_USER,
      accessToken: "desktop-acc-1",
      refreshToken: "desktop-super-secret-refresh-token",
      expiresIn: 900,
    });
    expect(localStorage.getItem("xuanyu.session")).not.toContain("desktop-super-secret-refresh-token");
    expect(vault.slots.get(NATIVE_VAULT_SLOTS.AUTH_REFRESH)).toBe("desktop-super-secret-refresh-token");

    // Simulate desktop cold restart -> hydrates refreshToken back into memory.
    resetSessionBackupHydrationForTest();
    expect(getSession()).toBeNull();
    const hydratedSession = await hydrateSessionBackup();
    expect(hydratedSession?.refreshToken).toBe("desktop-super-secret-refresh-token");

    // 2. Custom AI provider API keys & extra headers offloaded to native vault.
    const initial = loadCustomApiProfiles();
    saveCustomApiProfiles(
      {
        version: 2,
        selection: { providerId: "p-1", modelId: "deepseek-chat" },
        profiles: [
          {
            id: "p-1",
            name: "DeepSeek",
            models: ["deepseek-chat"],
            config: {
              providerPreset: "deepseek",
              endpoint: "https://api.deepseek.com/v1",
              apiKey: "sk-desktop-vault-key-999",
              extraHeadersJson: '{"X-Secret":"hdr-secret-777"}',
              model: "deepseek-chat",
              temperature: 0.7,
              maxTokens: 0,
            },
          },
        ],
      },
      initial.snapshot,
    );
    const storedProfilesRaw = localStorage.getItem(CUSTOM_PROFILES_STORAGE_KEY);
    expect(storedProfilesRaw).toBeTruthy();
    expect(storedProfilesRaw).toContain("DeepSeek");
    expect(storedProfilesRaw).not.toContain("sk-desktop-vault-key-999");
    expect(storedProfilesRaw).not.toContain("hdr-secret-777");
    expect(vault.slots.get(NATIVE_VAULT_SLOTS.AI_CUSTOM_SECRETS)).toContain("sk-desktop-vault-key-999");

    // Cold restart hydration restores provider secrets to memory seamlessly.
    resetCustomProviderMemorySecrets();
    expect(loadCustomApiProfiles().state.profiles[0]?.config.apiKey).toBe("");
    await hydrateCustomApiProfilesFromDurableStore();
    expect(loadCustomApiProfiles().state.profiles[0]?.config.apiKey).toBe("sk-desktop-vault-key-999");
    expect(loadCustomApiProfiles().state.profiles[0]?.config.extraHeadersJson).toContain("hdr-secret-777");

    // 3. External MCP / web-search tokens offloaded to native vault and wiped by clearAiExternalToolSecrets.
    saveAiExternalTools({
      ...EMPTY_EXTERNAL_TOOLS,
      mcpEnabled: true,
      mcpUrl: "https://mcp.example.com/rpc",
      mcpToken: "mcp-bearer-secret-555",
      webSearchEnabled: true,
      webUrl: "https://api.tavily.com",
      webToken: "tvly-secret-888",
      searchProvider: "tavily",
    });
    expect(localStorage.getItem("xuanyu.ai.external-tools.v1")).not.toContain("mcp-bearer-secret-555");
    expect(localStorage.getItem("xuanyu.ai.external-tools.v1")).not.toContain("tvly-secret-888");
    expect(vault.slots.get(NATIVE_VAULT_SLOTS.AI_EXTERNAL_TOOLS_SECRETS)).toContain("mcp-bearer-secret-555");

    resetAiExternalToolsMemorySecrets();
    expect(readAiExternalTools().mcpToken).toBe("");
    await hydrateAiExternalToolsFromNativeVault();
    expect(readAiExternalTools().mcpToken).toBe("mcp-bearer-secret-555");
    expect(readAiExternalTools().webToken).toBe("tvly-secret-888");

    clearAiExternalToolSecrets();
    expect(readAiExternalTools().mcpToken).toBe("");
    expect(vault.slots.has(NATIVE_VAULT_SLOTS.AI_EXTERNAL_TOOLS_SECRETS)).toBe(false);
  });
});
